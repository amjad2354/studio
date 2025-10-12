
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Loader2, Download, Target as TargetIcon } from 'lucide-react';
import type { Order, Target, SubDistributor, Region, Zone, Area, Territory, Town, DailyAssignment, Product } from '@/types';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { differenceInDays, format, startOfDay, endOfDay, isWithinInterval, max, min } from 'date-fns';
import type { DateRange } from "react-day-picker";
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import UnifiedDateFilter from '@/components/shared/UnifiedDateFilter';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';

interface TargetHierarchyReportProps {
    companyId?: string;
    preloadedDateRange?: DateRange;
}

interface ReportRow {
    srNo: number;
    entityName: string;
    entityId: string;
    level: string;
    category?: 'Primary' | 'Secondary';
    target: { amount: number; cartons: number };
    achieved: { amount: number; cartons: number };
    children: ReportRow[];
    todayDispatch: number;
    walletBalance?: number;
}

const hierarchyLevels = ['KM', 'Region', 'Zone', 'Area', 'Territory', 'Town', 'SD'];

export default function TargetHierarchyReport({ companyId, preloadedDateRange }: TargetHierarchyReportProps) {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [reportData, setReportData] = useState<ReportRow[]>([]);
    const [topLevel, setTopLevel] = useState<string>('Region');
    const [entityId, setEntityId] = useState<string>('all');
    const [dateRange, setDateRange] = useState<DateRange | undefined>(preloadedDateRange);
    const [entities, setEntities] = useState<{ id: string; name: string }[]>([]);
    
    const [allData, setAllData] = useState<{
        regions: Region[], zones: Zone[], areas: Area[], territories: Territory[], towns: Town[], sds: SubDistributor[], targets: Target[], orders: Order[], products: Product[]
    } | null>(null);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const collections = ['regions', 'zones', 'areas', 'territories', 'towns', 'sds', 'targets', 'orders', 'products'];
            const snapshots = await Promise.all(collections.map(c => getDocs(collection(db, c))));
            setAllData({
                regions: snapshots[0].docs.map(d => ({id: d.id, ...d.data()}) as Region),
                zones: snapshots[1].docs.map(d => ({id: d.id, ...d.data()}) as Zone),
                areas: snapshots[2].docs.map(d => ({id: d.id, ...d.data()}) as Area),
                territories: snapshots[3].docs.map(d => ({id: d.id, ...d.data()}) as Territory),
                towns: snapshots[4].docs.map(d => ({id: d.id, ...d.data()}) as Town),
                sds: snapshots[5].docs.map(d => ({id: d.id, ...d.data()}) as SubDistributor),
                targets: snapshots[6].docs.map(d => ({id: d.id, ...d.data()}) as Target),
                orders: snapshots[7].docs.map(d => ({id: d.id, ...d.data()}) as Order),
                products: snapshots[8].docs.map(d => ({id: d.id, ...d.data()}) as Product),
            });
        } catch (error) {
            toast({ title: 'Error', description: 'Failed to fetch necessary data for report.', variant: 'destructive' });
        }
        setIsLoading(false);
    }, [toast]);
    
    useEffect(() => {
        fetchData();
    }, [fetchData]);
    
    useEffect(() => {
        if (!allData) return;
        let entityList: { id: string, name: string }[] = [];
        switch (topLevel) {
            case 'Region': entityList = allData.regions; break;
            case 'Zone': entityList = allData.zones; break;
            case 'Area': entityList = allData.areas; break;
            case 'Territory': entityList = allData.territories; break;
            case 'Town': entityList = allData.towns; break;
            case 'SD': entityList = allData.sds; break;
            case 'KM': entityList = [{ id: 'KM', name: 'KM Company (Overall)' }]; break;
        }
        setEntities(entityList);
        setEntityId('all');
    }, [topLevel, allData]);

    const handleGenerateReport = useCallback(() => {
        if (!allData || !dateRange?.from || !dateRange?.to) {
            toast({ title: 'Please select filters', variant: 'destructive' });
            return;
        }
        
        const getSdsForEntity = (level: string, entityId: string): SubDistributor[] => {
            if (level === 'SD') return allData.sds.filter(s => s.id === entityId);
            if (level === 'KM') return allData.sds;

            let townIds: string[] = [];
            if(level === 'Town') {
                townIds = [entityId];
            } else {
                let territoryIds: string[] = [];
                if (level === 'Territory') territoryIds = [entityId];
                else if (level === 'Area') territoryIds = allData.territories.filter(t => t.areaId === entityId).map(t => t.id);
                else if (level === 'Zone') {
                    const areaIds = allData.areas.filter(a => a.zoneId === entityId).map(a => a.id);
                    territoryIds = allData.territories.filter(t => areaIds.includes(t.areaId)).map(t => t.id);
                } else if (level === 'Region') {
                    const zoneIds = allData.zones.filter(z => z.regionId === entityId).map(z => z.id);
                    const areaIds = allData.areas.filter(a => a.zoneId && zoneIds.includes(a.zoneId)).map(a => a.id);
                    territoryIds = allData.territories.filter(t => areaIds.includes(t.areaId)).map(t => t.id);
                }
                townIds = allData.towns.filter(t => t.territoryId && territoryIds.includes(t.territoryId)).map(t => t.id);
            }
            return allData.sds.filter(sd => sd.townId && townIds.includes(sd.townId));
        }

        const buildHierarchy = (level: string, parentId?: string): ReportRow[] => {
            const levelIndex = hierarchyLevels.indexOf(level);
            if (levelIndex === -1) return [];

            let currentEntities: { id: string, name: string, townType?: 'Primary' | 'Secondary', walletBalance?: number }[] = [];
            
            if (level === 'KM') { currentEntities = [{id: 'KM', name: 'KM Company'}] }
            else if(level === 'Region') { currentEntities = parentId === 'KM' ? allData.regions : allData.regions.filter(r => r.id === parentId); }
            else if (level === 'Zone') { currentEntities = parentId ? allData.zones.filter(z => z.regionId === parentId) : allData.zones; }
            else if (level === 'Area') { currentEntities = parentId ? allData.areas.filter(a => a.zoneId === parentId) : allData.areas; }
            else if (level === 'Territory') { currentEntities = parentId ? allData.territories.filter(t => t.areaId === parentId) : allData.territories; }
            else if (level === 'Town') { currentEntities = parentId ? allData.towns.filter(t => t.territoryId === parentId) : allData.towns; }
            else if (level === 'SD') { currentEntities = parentId ? allData.sds.filter(sd => sd.townId === parentId) : allData.sds; }
            
            return currentEntities.map((entity, index) => {
                const target = allData.targets.find(t => 
                    t.level === level && 
                    t.entityId === entity.id && 
                    (!companyId || !t.companyId || t.companyId === companyId) &&
                    isWithinInterval(dateRange.from!, {start: new Date(t.startDate as any), end: new Date(t.endDate as any)})
                );

                const descendantSds = getSdsForEntity(level, entity.id);
                const descendantSdIds = descendantSds.map(sd => sd.id);

                const relevantOrders = allData.orders.filter(o => descendantSdIds.includes(o.sdId) && isWithinInterval(new Date(o.date), { start: dateRange.from!, end: dateRange.to! }));
                const todaysOrders = relevantOrders.filter(o => isWithinInterval(new Date(o.date), { start: startOfDay(new Date()), end: endOfDay(new Date()) }));

                const { achievedAmount, achievedCartons } = relevantOrders.reduce((acc, order) => {
                    const items = (!companyId || companyId === 'all') ? order.items : order.items.filter(i => allData.products.find(p=>p.id === i.productId)?.companyId === companyId);
                    acc.achievedAmount += items.reduce((sum, i) => sum + i.netAmount, 0);
                    acc.achievedCartons += items.reduce((sum, i) => sum + (i.cartonQuantity || 0), 0);
                    return acc;
                }, { achievedAmount: 0, achievedCartons: 0 });

                const todayDispatch = todaysOrders.reduce((sum, order) => {
                    const items = (!companyId || companyId === 'all') ? order.items : order.items.filter(i => allData.products.find(p=>p.id === i.productId)?.companyId === companyId);
                    return sum + items.reduce((itemSum, i) => itemSum + (i.cartonQuantity || 0), 0);
                }, 0);
                
                const children = (levelIndex < hierarchyLevels.length - 1) ? buildHierarchy(hierarchyLevels[levelIndex + 1], entity.id) : [];

                return {
                    srNo: index + 1,
                    entityName: entity.name,
                    entityId: entity.id,
                    level: level,
                    category: entity.townType,
                    target: { amount: target?.targetAmount || 0, cartons: target?.targetCartons || 0 },
                    achieved: { amount: achievedAmount, cartons: achievedCartons },
                    children: children,
                    todayDispatch: todayDispatch,
                    walletBalance: entity.walletBalance
                };
            }).filter(row => row.achieved.amount > 0 || row.achieved.cartons > 0 || row.target.amount > 0 || row.target.cartons > 0 || row.children.length > 0);
        };
        
        const initialLevel = topLevel === 'all' ? 'KM' : topLevel;
        const initialParentId = (entityId === 'all' || topLevel === 'KM') ? 'KM' : entityId;
        const results = buildHierarchy(initialLevel, initialParentId);
        
        setReportData(results);
    }, [allData, dateRange, companyId, topLevel, entityId, toast]);
    
    const flattenReportData = (rows: ReportRow[]): any[] => {
        let flatData: any[] = [];
        let srNo = 1;
        
        const processRow = (row: ReportRow, parents: {level: string, name: string}[]) => {
            let rowData: any = { srNo: srNo++, 'Top Level': topLevel, 'Category': row.category || '-', 'Today Dispatch': row.todayDispatch, 'Wallet Balance': row.walletBalance?.toFixed(2) || 'N/A' };
            parents.forEach(p => rowData[p.level] = p.name);
            rowData[row.level] = row.entityName;
            
            rowData[`${row.level}-TGT`] = row.target.cartons;
            rowData[`${row.level}-ACH`] = row.achieved.cartons.toFixed(2);
            rowData[`${row.level}-%`] = row.target.cartons > 0 ? ((row.achieved.cartons / row.target.cartons) * 100).toFixed(2) + '%' : '0.00%';

            flatData.push(rowData);
            
            row.children.forEach(child => processRow(child, [...parents, {level: row.level, name: row.entityName}]));
            
            if(row.children.length > 0) {
                 let subTotalRowData: any = { srNo: '', 'Top Level': 'Total' };
                 parents.forEach(p => subTotalRowData[p.level] = '');
                 subTotalRowData[row.level] = `Total for ${row.entityName}`;

                 const childrenTotalTarget = row.children.reduce((sum, c) => sum + c.target.cartons, 0);
                 const childrenTotalAchieved = row.children.reduce((sum, c) => sum + c.achieved.cartons, 0);

                 subTotalRowData[`${row.level}-TGT`] = childrenTotalTarget;
                 subTotalRowData[`${row.level}-ACH`] = childrenTotalAchieved.toFixed(2);
                 subTotalRowData[`${row.level}-%`] = childrenTotalTarget > 0 ? ((childrenTotalAchieved / childrenTotalTarget) * 100).toFixed(2) + '%' : '0.00%';

                 flatData.push(subTotalRowData);
            }
        };
        
        reportData.forEach(row => processRow(row, []));
        return flatData;
    }


    const handleDownloadPdf = () => {
        if (!reportData) return;
        const doc = new jsPDF('l', 'mm', 'a4');
        addHeaderWithLogo(doc, 'Target Hierarchy Report', dateRange);

        const columns: { header: string | { content: string, colSpan?: number }, dataKey: string }[] = [{header: 'Sr.', dataKey: 'srNo'}];
        const subHeaders: any[] = [''];
        
        let displayLevels = hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel));
        displayLevels.forEach(level => {
            columns.push({ header: level, dataKey: level });
            subHeaders.push('');
            columns.push({ header: { content: level, colSpan: 3 }, dataKey: `${level}-Perf` });
            subHeaders.push('TGT', 'ACH', '%');
        });
        
        columns.splice(columns.findIndex(c => c.dataKey === 'SD'), 1, {header: 'SD', dataKey: 'SD'}, {header: 'Category', dataKey: 'Category'});
        subHeaders.splice(subHeaders.length - 3, 0, '');

        columns.push({header: 'Today Dispatch', dataKey: 'Today Dispatch'}, {header: 'Wallet Balance', dataKey: 'Wallet Balance'});
        subHeaders.push('','');

        const flatData = flattenReportData(reportData);
        
        (doc as any).autoTable({
            head: [columns.map(c => c.header), subHeaders],
            body: flatData.map(row => columns.map(c => row[c.dataKey] || '')),
            startY: 55,
            headStyles: getHeadStyles(),
        });
        
        addReportFooter(doc);
        doc.save(`Target_Hierarchy_Report.pdf`);
    };

    const renderRows = (rows: ReportRow[], levelIndex: number, parentNames: string[] = []): JSX.Element[] => {
        let elements: JSX.Element[] = [];

        rows.forEach(row => {
            elements.push(
                <TableRow key={row.entityId}>
                    <TableCell>{row.srNo}</TableCell>
                    {parentNames.map((name, i) => <TableCell key={`${row.entityId}-parent-${i}`}>{name}</TableCell>)}
                    <TableCell className="font-semibold">{row.entityName}</TableCell>
                    
                    {Array.from({ length: hierarchyLevels.length - levelIndex - (row.level === 'SD' ? 2 : 1) }).map((_, i) => <TableCell key={`empty-${i}`}></TableCell>)}

                    {row.level === 'SD' && <TableCell>{row.category}</TableCell>}
                    
                    <TableCell>{row.todayDispatch}</TableCell>
                    <TableCell>{row.target.cartons}</TableCell>
                    <TableCell>{row.achieved.cartons.toFixed(2)}</TableCell>
                    <TableCell>{row.target.cartons > 0 ? ((row.achieved.cartons / row.target.cartons) * 100).toFixed(2) : '0.00'}%</TableCell>
                    <TableCell>Rs. {row.walletBalance?.toFixed(2) || 'N/A'}</TableCell>
                </TableRow>
            );

            if (row.children && row.children.length > 0) {
                elements = elements.concat(renderRows(row.children, levelIndex + 1, [...parentNames, row.entityName]));
                
                 const childrenTotalTarget = row.children.reduce((sum, c) => sum + c.target.cartons, 0);
                 const childrenTotalAchieved = row.children.reduce((sum, c) => sum + c.achieved.cartons, 0);

                elements.push(
                    <TableRow key={`${row.entityId}-subtotal`} className="font-bold bg-muted/50">
                        <TableCell colSpan={levelIndex + 2} className="text-right">Total for {row.entityName}</TableCell>
                         {Array.from({ length: hierarchyLevels.length - levelIndex - (row.level === 'SD' ? 2 : 1) }).map((_, i) => <TableCell key={`empty-total-${i}`}></TableCell>)}
                        <TableCell></TableCell>
                        <TableCell></TableCell>
                        <TableCell>{childrenTotalTarget}</TableCell>
                        <TableCell>{childrenTotalAchieved.toFixed(2)}</TableCell>
                        <TableCell>{childrenTotalTarget > 0 ? ((childrenTotalAchieved / childrenTotalTarget) * 100).toFixed(2) : '0.00'}%</TableCell>
                        <TableCell></TableCell>
                    </TableRow>
                )
            }
        });
        return elements;
    };


    if (isLoading || !allData) return <Loader2 className="animate-spin" />;

    return (
        <div className="space-y-4">
            <div className="p-4 border rounded-lg space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label>Hierarchy Starts From</Label>
                        <Select value={topLevel} onValueChange={setTopLevel}>
                            <SelectTrigger><SelectValue/></SelectTrigger>
                            <SelectContent>
                                {hierarchyLevels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label>Select Entity</Label>
                        <Select value={entityId} onValueChange={setEntityId} disabled={entities.length === 0}>
                            <SelectTrigger><SelectValue placeholder="Select entity..." /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All</SelectItem>
                                {entities.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-2">
                        <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
                    </div>
                </div>
                <Button onClick={handleGenerateReport}>Generate Report</Button>
            </div>

            {reportData && (
                 <Card>
                    <CardHeader>
                        <div className="flex justify-between">
                            <CardTitle>Report Results</CardTitle>
                            <Button onClick={handleDownloadPdf} variant="outline" size="sm"><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                         <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Sr.</TableHead>
                                    {hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel)).map(l => <TableHead key={l}>{l}</TableHead>)}
                                    <TableHead>Category</TableHead>
                                    <TableHead>Today Dispatch</TableHead>
                                    <TableHead>TGT</TableHead>
                                    <TableHead>ACH</TableHead>
                                    <TableHead>%</TableHead>
                                    <TableHead>Wallet</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                               {renderRows(reportData, hierarchyLevels.indexOf(topLevel))}
                            </TableBody>
                         </Table>
                    </CardContent>
                 </Card>
            )}
        </div>
    );
}
