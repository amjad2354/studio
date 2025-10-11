
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Loader2, Download, Target as TargetIcon } from 'lucide-react';
import type { Order, Target, SubDistributor, Region, Zone, Area, Territory, Town, DailyAssignment } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { startOfMonth, endOfMonth, differenceInDays, format, startOfDay, isWithinInterval, endOfDay } from 'date-fns';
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
    topLevelName: string;
    regionName?: string;
    zoneName?: string;
    areaName?: string;
    territoryName?: string;
    townName?: string;
    sdName: string;
    category: string;
    todayDispatches: number;
    totalTargetCartons: number;
    targetAchieved: number;
    achievedPercent: number;
    currentBalance: number;
}

const hierarchyLevels = ['Region', 'Zone', 'Area', 'Territory', 'Town', 'SD'];

export default function TargetHierarchyReport({ companyId, preloadedDateRange }: TargetHierarchyReportProps) {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [reportData, setReportData] = useState<ReportRow[] | null>(null);
    const [topLevel, setTopLevel] = useState<string>('Region');
    const [entityId, setEntityId] = useState<string>('all');
    const [dateRange, setDateRange] = useState<DateRange | undefined>(preloadedDateRange || { from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    const [entities, setEntities] = useState<{ id: string; name: string }[]>([]);
    
    // All data stores
    const [allData, setAllData] = useState<{
        regions: Region[], zones: Zone[], areas: Area[], territories: Territory[], towns: Town[], sds: SubDistributor[], targets: Target[], orders: Order[], dailyAssignments: DailyAssignment[]
    } | null>(null);
    
    const timePassedPercentage = useMemo(() => {
        if (!dateRange?.from || !dateRange?.to) return 0;
        const today = new Date();
        if (today < dateRange.from) return 0;
        const totalDuration = differenceInDays(dateRange.to, dateRange.from) + 1;
        const elapsedDuration = differenceInDays(today, dateRange.from) + 1;
        return Math.min((elapsedDuration / totalDuration) * 100, 100);
    }, [dateRange]);


    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const collections = ['regions', 'zones', 'areas', 'territories', 'towns', 'sds', 'targets', 'orders', 'dailyAssignments'];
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
                dailyAssignments: snapshots[8].docs.map(d => ({id: d.id, ...d.data()}) as DailyAssignment),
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
        }
        setEntities(entityList);
        setEntityId('all');
    }, [topLevel, allData]);

    const handleGenerateReport = () => {
        if (!allData || !dateRange?.from || !dateRange?.to) {
            toast({title: 'Please select filters', variant: 'destructive'});
            return;
        }

        const filteredTopLevelTargets = allData.targets.filter(t => 
            t.level === topLevel &&
            (entityId === 'all' || t.entityId === entityId) &&
            (!companyId || !t.companyId || t.companyId === companyId)
        );

        let reportRows: ReportRow[] = [];
        let srNo = 1;

        filteredTopLevelTargets.forEach(target => {
            const getDescendantSds = (level: string, id: string): SubDistributor[] => {
                if (level === 'SD') return allData.sds.filter(s => s.id === id);
                
                let townIds: string[] = [];
                if (level === 'Town') townIds = [id];
                
                let territoryIds: string[] = [];
                if (level === 'Territory') territoryIds = [id];
                else if (level === 'Town') {
                    const town = allData.towns.find(t => t.id === id);
                    if (town) territoryIds = [town.territoryId];
                }

                let areaIds: string[] = [];
                if (level === 'Area') areaIds = [id];
                else if (territoryIds.length > 0) areaIds = Array.from(new Set(allData.territories.filter(t => territoryIds.includes(t.id)).map(t => t.areaId)));

                let zoneIds: string[] = [];
                if (level === 'Zone') zoneIds = [id];
                else if (areaIds.length > 0) zoneIds = Array.from(new Set(allData.areas.filter(a => a.zoneId && areaIds.includes(a.id)).map(a => a.zoneId || '')));

                let regionIds: string[] = [];
                if (level === 'Region') regionIds = [id];
                else if (zoneIds.length > 0) regionIds = Array.from(new Set(allData.zones.filter(z => z.id && zoneIds.includes(z.id)).map(z => z.regionId)));

                let finalSds = allData.sds;
                if (regionIds.length > 0) finalSds = finalSds.filter(s => s.regionId && regionIds.includes(s.regionId));
                if (zoneIds.length > 0) finalSds = finalSds.filter(s => s.zoneId && zoneIds.includes(s.zoneId));
                if (areaIds.length > 0) finalSds = finalSds.filter(s => s.areaId && areaIds.includes(s.areaId));
                if (territoryIds.length > 0) finalSds = finalSds.filter(s => s.territoryId && territoryIds.includes(s.territoryId));
                if (townIds.length > 0) finalSds = finalSds.filter(s => s.townId && townIds.includes(s.townId));

                return finalSds;
            }

            const descendantSds = getDescendantSds(target.level, target.entityId);
            
            descendantSds.forEach(sd => {
                const sdOrders = allData.orders.filter(o => 
                    o.sdId === sd.id && 
                    isWithinInterval(new Date(o.date), { start: dateRange.from!, end: dateRange.to! })
                );

                const todaysOrders = sdOrders.filter(o => isWithinInterval(new Date(o.date), { start: startOfDay(new Date()), end: endOfDay(new Date()) }));
                const todayDispatches = todaysOrders.reduce((sum, o) => sum + (o.items.reduce((itemSum, i) => itemSum + (i.cartonQuantity || 0), 0)), 0);
                
                const targetAchieved = sdOrders.reduce((sum, o) => sum + (o.items.reduce((itemSum, i) => itemSum + (i.cartonQuantity || 0), 0)), 0);
                
                const sdTarget = allData.targets.find(t => 
                    t.level === 'SD' && 
                    t.entityId === sd.id &&
                    t.startDate === target.startDate &&
                    t.endDate === target.endDate &&
                    t.companyId === target.companyId
                );

                const sdTargetCartons = sdTarget?.targetCartons || 0;

                reportRows.push({
                    srNo: srNo++,
                    topLevelName: target.entityName,
                    regionName: sd.regionName,
                    zoneName: sd.zoneName,
                    areaName: sd.areaName,
                    territoryName: sd.territoryName,
                    townName: sd.townName,
                    sdName: sd.name,
                    category: sd.townType || 'N/A',
                    todayDispatches,
                    totalTargetCartons: sdTargetCartons,
                    targetAchieved,
                    achievedPercent: (sdTargetCartons > 0) ? (targetAchieved / sdTargetCartons) * 100 : 0,
                    currentBalance: sd.walletBalance || 0
                });
            });
        });

        setReportData(reportRows);
    }
    
    const handleDownloadPdf = () => {
        if (!reportData) return;
        const doc = new jsPDF('l', 'mm', 'a4');
        addHeaderWithLogo(doc, 'Target Hierarchy Report', dateRange);

        const dynamicHeaders = hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel) + 1).map(l => l);
        const head = [['Sr.', 'Top Level', ...dynamicHeaders, 'Category', 'Today Dispatch', 'Target (C)', 'Achieved (C)', 'Achieved %', 'Balance (Rs.)']];

        const body = reportData.map(row => [
            row.srNo,
            row.topLevelName,
            ...dynamicHeaders.map(h => row[`${h.toLowerCase()}Name` as keyof ReportRow] || '-'),
            row.category,
            row.todayDispatches,
            row.totalTargetCartons,
            row.targetAchieved.toFixed(2),
            `${row.achievedPercent.toFixed(2)}%`,
            row.currentBalance.toFixed(2)
        ]);

        const totalTarget = reportData.reduce((sum, r) => sum + r.totalTargetCartons, 0);
        const totalAchieved = reportData.reduce((sum, r) => sum + r.targetAchieved, 0);
        const totalBalance = reportData.reduce((sum, r) => sum + r.currentBalance, 0);
        
        const primaryTarget = reportData.filter(r => r.category === 'Primary').reduce((s, r) => s + r.totalTargetCartons, 0);
        const secondaryTarget = reportData.filter(r => r.category === 'Secondary').reduce((s, r) => s + r.totalTargetCartons, 0);
        
        const footer = [
            [{ content: 'Primary Town Target', colSpan: dynamicHeaders.length + 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: primaryTarget, styles: { fontStyle: 'bold' } }],
            [{ content: 'Secondary Town Target', colSpan: dynamicHeaders.length + 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: secondaryTarget, styles: { fontStyle: 'bold' } }],
            [{ content: 'Grand Total', colSpan: dynamicHeaders.length + 2, styles: { halign: 'right', fontStyle: 'bold' } }, '', '', { content: totalTarget, styles: { fontStyle: 'bold' } }, { content: totalAchieved.toFixed(2), styles: { fontStyle: 'bold' } }, '', { content: totalBalance.toFixed(2), styles: { fontStyle: 'bold' } }]
        ];

        (doc as any).autoTable({
            head, body, foot: footer,
            startY: 55,
            headStyles: getHeadStyles(),
            footStyles: { fontStyle: 'bold' }
        });
        
        addReportFooter(doc);
        doc.save(`Target_Hierarchy_Report.pdf`);
    };

    if (isLoading) return <Loader2 className="animate-spin" />;

    return (
        <div className="space-y-4">
            <div className="p-4 border rounded-lg space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Top Level</Label>
                        <Select value={topLevel} onValueChange={setTopLevel}>
                            <SelectTrigger><SelectValue/></SelectTrigger>
                            <SelectContent>
                                {hierarchyLevels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label>Entity</Label>
                        <Select value={entityId} onValueChange={setEntityId} disabled={entities.length === 0}>
                            <SelectTrigger><SelectValue placeholder="Select entity..." /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All</SelectItem>
                                {entities.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <Button onClick={handleGenerateReport}>Generate Report</Button>
            </div>

            {reportData && (
                 <Card>
                    <CardHeader>
                        <div className="flex justify-between">
                            <div>
                                <CardTitle>Report Results</CardTitle>
                                <CardDescription>Time Passed: {timePassedPercentage.toFixed(2)}%</CardDescription>
                            </div>
                            <Button onClick={handleDownloadPdf} variant="outline" size="sm"><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                         <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Sr.</TableHead>
                                    <TableHead>Top Level</TableHead>
                                    {hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel) + 1).map(l => <TableHead key={l}>{l}</TableHead>)}
                                    <TableHead>Category</TableHead>
                                    <TableHead>Today Dispatch</TableHead>
                                    <TableHead>Target</TableHead>
                                    <TableHead>Achieved</TableHead>
                                    <TableHead>%</TableHead>
                                    <TableHead>Balance</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {reportData.map(row => (
                                    <TableRow key={row.srNo}>
                                        <TableCell>{row.srNo}</TableCell>
                                        <TableCell>{row.topLevelName}</TableCell>
                                        {hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel) + 1).map(l => <TableCell key={l}>{row[`${l.toLowerCase()}Name` as keyof ReportRow] || '-'}</TableCell>)}
                                        <TableCell>{row.category}</TableCell>
                                        <TableCell>{row.todayDispatches}</TableCell>
                                        <TableCell>{row.totalTargetCartons}</TableCell>
                                        <TableCell>{row.targetAchieved.toFixed(2)}</TableCell>
                                        <TableCell>{row.achievedPercent.toFixed(2)}%</TableCell>
                                        <TableCell>Rs. {row.currentBalance.toFixed(2)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                            <TableFooter>
                                <TableRow className="font-bold">
                                    <TableCell colSpan={hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel) + 1).length + 5} className="text-right">Total Target:</TableCell>
                                    <TableCell>{reportData.reduce((s, r) => s + r.totalTargetCartons, 0)}</TableCell>
                                    <TableCell colSpan={3}></TableCell>
                                </TableRow>
                                <TableRow className="font-bold">
                                    <TableCell colSpan={hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel) + 1).length + 6} className="text-right">Total Achieved:</TableCell>
                                    <TableCell>{reportData.reduce((s, r) => s + r.targetAchieved, 0).toFixed(2)}</TableCell>
                                     <TableCell colSpan={2}></TableCell>
                                </TableRow>
                                 <TableRow className="font-bold">
                                    <TableCell colSpan={hierarchyLevels.slice(hierarchyLevels.indexOf(topLevel) + 1).length + 7} className="text-right">Total Balance:</TableCell>
                                    <TableCell>Rs. {reportData.reduce((s, r) => s + r.currentBalance, 0).toFixed(2)}</TableCell>
                                </TableRow>
                            </TableFooter>
                         </Table>
                    </CardContent>
                 </Card>
            )}
        </div>
    );
}
