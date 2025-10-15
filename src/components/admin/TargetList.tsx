
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ListChecks, Target as TargetIcon, Trash2, Download } from 'lucide-react';
import { collection, onSnapshot, deleteDoc, doc, Timestamp, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Target, Order, Region, Zone, Area, Territory, SubDistributor, Product, Town } from '@/types';
import { format, isWithinInterval, startOfDay, endOfDay, max, min } from 'date-fns';
import { Button } from '../ui/button';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from "react-day-picker";
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import jsPDF from 'jspdf-autotable';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';


const toDate = (date: any): Date | null => {
  if (!date) return null;
  if (date instanceof Date) return date;
  if (date instanceof Timestamp) return date.toDate();
  if (typeof date === 'string' || typeof date === 'number') {
    const d = new Date(date);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

interface SalesPerformance {
    name: string;
    value: number;
    cartons: number;
}

interface HierarchicalProgress {
    level: string;
    amount: number;
    cartons: number;
    amountPercentage: number;
    cartonsPercentage: number;
}

interface TargetListProps {
    companyId?: string;
}

const hierarchyOrder = ['KM', 'Region', 'Zone', 'Area', 'Territory', 'Town', 'SD'];
const levelColors: { [key: string]: string } = {
  KM: 'bg-blue-500',
  Region: 'bg-orange-500',
  Zone: 'bg-green-500',
  Area: 'bg-yellow-500',
  Territory: 'bg-teal-500',
  Town: 'bg-red-500',
  SD: 'bg-gray-500',
};


const ProgressPopover = ({ progressData, targetValue, unit }: { progressData: HierarchicalProgress[], targetValue: number, unit: 'Rs.' | 'Cartons' }) => {
    if (!progressData || progressData.length === 0) return null;

    return (
        <Popover>
            <PopoverTrigger asChild>
                <div className="w-full cursor-pointer">
                    <Progress value={progressData.find(p => p.level === 'KM')?.amountPercentage || 0} className="h-4" />
                    <span className="text-xs text-muted-foreground">
                        {`${unit} ${progressData.find(p => p.level === 'KM')?.amount.toLocaleString() || 0} / ${targetValue.toLocaleString()}`}
                    </span>
                </div>
            </PopoverTrigger>
            <PopoverContent className="w-80">
                <div className="space-y-2">
                    <h4 className="font-medium text-sm">Hierarchical Progress</h4>
                    {progressData.map(p => (
                        <div key={p.level} className="text-xs">
                            <div className="flex justify-between mb-1">
                                <span>{p.level}</span>
                                <span>{p.amount.toLocaleString()} / {targetValue.toLocaleString()} {unit}</span>
                            </div>
                            <div className="w-full bg-muted rounded-full h-2.5">
                                <div 
                                  className={cn("h-2.5 rounded-full", levelColors[p.level] || 'bg-primary')} 
                                  style={{ width: `${Math.min(p.amountPercentage, 100)}%` }}>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
};


export default function TargetList({ companyId }: TargetListProps) {
  const [targets, setTargets] = useState<Target[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [entities, setEntities] = useState<{ id: string; name: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('all');
  
  const [allRegions, setAllRegions] = useState<Region[]>([]);
  const [allZones, setAllZones] = useState<Zone[]>([]);
  const [allAreas, setAllAreas] = useState<Area[]>([]);
  const [allTerritories, setAllTerritories] = useState<Territory[]>([]);
  const [allTowns, setAllTowns] = useState<Town[]>([]);
  const [allSds, setAllSds] = useState<SubDistributor[]>([]);

  const fetchTargetsAndData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);

    const collectionsToFetch = [
      { name: "targets", setter: setTargets },
      { name: "orders", setter: setOrders },
      { name: "products", setter: setProducts },
      { name: "regions", setter: setAllRegions },
      { name: "zones", setter: setAllZones },
      { name: "areas", setter: setAllAreas },
      { name: "territories", setter: setAllTerritories },
      { name: "towns", setter: setAllTowns },
      { name: "sds", setter: setAllSds },
    ];

    const unsubscribes = collectionsToFetch.map(({ name, setter }) => {
      const q = query(collection(db, name));
      return onSnapshot(q, 
        (querySnapshot) => {
          const data = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          if (name === 'targets') {
              (data as Target[]).sort((a, b) => {
                const dateA = toDate(a.endDate);
                const dateB = toDate(b.endDate);
                return (dateB?.getTime() || 0) - (dateA?.getTime() || 0);
              });
          }
          setter(data as any);
          setIsLoading(false);
        }, 
        (error) => {
            const permissionError = new FirestorePermissionError({
                path: name,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
            setIsLoading(false);
        }
      );
    });

    return () => unsubscribes.forEach(unsub => unsub());
  }, [currentUser]);

  useEffect(() => {
    const unsubPromise = fetchTargetsAndData();
    return () => {
      unsubPromise.then(unsub => unsub && unsub());
    };
  }, [fetchTargetsAndData]);
  
  useEffect(() => {
    let entityList: { id: string; name: string }[] = [];
    switch (selectedLevel) {
      case 'Region': entityList = allRegions; break;
      case 'Zone': entityList = allZones; break;
      case 'Area': entityList = allAreas; break;
      case 'Territory': entityList = allTerritories; break;
      case 'Town': entityList = allTowns; break;
      case 'SD': entityList = allSds; break;
      case 'KM': entityList = [{ id: 'KM', name: 'KM Company (Overall)' }]; break;
      default: entityList = [];
    }
    setEntities(entityList);
    setSelectedEntityId('all');
  }, [selectedLevel, allRegions, allZones, allAreas, allTerritories, allTowns, allSds]);

  const getSdsForEntity = useCallback((level: string, entityId: string): string[] => {
      if (level === 'SD') return [entityId];
      if (level === 'KM') return allSds.map(s => s.id);
      
      let territoryIds: string[] = [];
      if (level === 'Territory') territoryIds = [entityId];
      if (level === 'Area') {
          territoryIds = allTerritories.filter(t => t.areaId === entityId).map(t => t.id);
      }
      if (level === 'Zone') {
          const areaIds = allAreas.filter(a => a.zoneId === entityId).map(a => a.id);
          territoryIds = allTerritories.filter(t => areaIds.includes(t.areaId)).map(t => t.id);
      }
      if (level === 'Region') {
          const zoneIds = allZones.filter(z => z.regionId === entityId).map(z => z.id);
          const areaIds = allAreas.filter(a => a.zoneId && zoneIds.includes(a.zoneId)).map(a => a.id);
          territoryIds = allTerritories.filter(t => areaIds.includes(t.areaId)).map(t => t.id);
      }
      
      const townIds = allTowns.filter(t => territoryIds.includes(t.territoryId)).map(t => t.id);
      return allSds.filter(sd => sd.townId && townIds.includes(sd.townId)).map(s => s.id);
  }, [allSds, allRegions, allZones, allAreas, allTerritories, allTowns]);
  
  const calculateSalesForSds = useCallback((sdIds: string[], startDate: Date, endDate: Date, targetCompanyId?: string) => {
    const relevantOrders = orders.filter(order => {
        const orderDate = new Date(order.date);
        return sdIds.includes(order.sdId) && isWithinInterval(orderDate, { start: startDate, end: endOfDay(endDate) });
    });

    return relevantOrders.reduce((acc, order) => {
        let orderMatchesCompany = true;
        let companyFilteredItems = order.items;

        if (targetCompanyId) {
            const companyProductIds = products.filter(p => p.companyId === targetCompanyId).map(p => p.id);
            companyFilteredItems = order.items.filter(item => companyProductIds.includes(item.productId));
            orderMatchesCompany = companyFilteredItems.length > 0;
        }

        if (orderMatchesCompany) {
            acc.value += companyFilteredItems.reduce((sum, i) => sum + i.netAmount, 0);
            acc.cartons += companyFilteredItems.reduce((sum, i) => sum + (i.cartonQuantity || 0), 0);
        }
        return acc;
    }, { value: 0, cartons: 0 });

  }, [orders, products]);
  
  const calculateHierarchicalProgress = useCallback((target: Target): HierarchicalProgress[] => {
    const startDate = toDate(target.startDate);
    const endDate = toDate(target.endDate);
    if (!startDate || !endDate) return [];
    
    const hierarchyResult: HierarchicalProgress[] = [];
    const allEntities = { KM: [{ id: 'KM', name: 'KM Company' }], Region: allRegions, Zone: allZones, Area: allAreas, Territory: allTerritories, Town: allTowns, SD: allSds };

    for (const level of hierarchyOrder) {
        const sdIds = getSdsForEntity(level, level === 'KM' ? 'KM' : target.entityId);
        const { value, cartons } = calculateSalesForSds(sdIds, startDate, endDate, target.companyId);
        
        hierarchyResult.push({
            level,
            amount: value,
            cartons: cartons,
            amountPercentage: target.targetAmount ? (value / target.targetAmount) * 100 : 0,
            cartonsPercentage: target.targetCartons ? (cartons / target.targetCartons) * 100 : 0,
        });
    }

    return hierarchyResult;
  }, [getSdsForEntity, calculateSalesForSds, allRegions, allZones, allAreas, allTerritories, allTowns, allSds]);

  const filteredTargets = useMemo(() => {
    let descendantIds: Set<string> = new Set();
    if (selectedEntityId !== 'all' && selectedLevel !== 'all') {
      descendantIds.add(selectedEntityId);
      
      let currentLevelIds = [selectedEntityId];
      let currentLevelIndex = hierarchyOrder.indexOf(selectedLevel);

      while (currentLevelIndex < hierarchyOrder.length - 1) {
        const nextLevel = hierarchyOrder[currentLevelIndex + 1];
        let nextLevelEntities: {id: string}[] = [];
        
        if (selectedLevel === 'Region') nextLevelEntities = allZones.filter(z => currentLevelIds.includes(z.regionId));
        else if (selectedLevel === 'Zone') nextLevelEntities = allAreas.filter(a => a.zoneId && currentLevelIds.includes(a.zoneId));
        else if (selectedLevel === 'Area') nextLevelEntities = allTerritories.filter(t => currentLevelIds.includes(t.areaId));
        else if (selectedLevel === 'Territory') nextLevelEntities = allTowns.filter(t => currentLevelIds.includes(t.territoryId));
        else if (selectedLevel === 'Town') nextLevelEntities = allSds.filter(s => s.townId && currentLevelIds.includes(s.townId));
        
        const nextIds = nextLevelEntities.map(e => e.id);
        nextIds.forEach(id => descendantIds.add(id));
        currentLevelIds = nextIds;
        currentLevelIndex++;
      }
    }

    return targets.filter(target => {
        const matchesCompany = companyId === 'all' || !companyId || !target.companyId || target.companyId === companyId;

        const targetStart = toDate(target.startDate);
        const targetEnd = toDate(target.endDate);
        if (!targetStart || !targetEnd) return false;
        
        let matchesDate = true;
        if (dateRange?.from && dateRange?.to) {
             matchesDate = max([targetStart, dateRange.from]) <= min([targetEnd, dateRange.to]);
        }

        if (selectedEntityId !== 'all') {
          return descendantIds.has(target.entityId) && matchesDate && matchesCompany;
        }

        const matchesLevel = selectedLevel === 'all' || target.level === selectedLevel;
        return matchesLevel && matchesDate && matchesCompany;
    });
  }, [targets, selectedLevel, selectedEntityId, dateRange, companyId, allRegions, allZones, allAreas, allTerritories, allTowns, allSds]);


  const handleDelete = async (targetId: string) => {
    if (!confirm("Are you sure you want to delete this target?")) return;
    try {
        await deleteDoc(doc(db, "targets", targetId));
        toast({ title: "Success", description: "Target has been deleted." });
        // The onSnapshot listener will update the state automatically
    } catch (error: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: `targets/${targetId}`,
            operation: 'delete',
        }));
    }
  }

  const handleDownload = (target: Target) => {
    const doc = new jsPDF();
    const startDate = toDate(target.startDate);
    const endDate = toDate(target.endDate);
    if (!startDate || !endDate) return;

    addReportHeader(doc, `Target Performance Report: ${target.entityName}`);
    let yPos = 40;

    const hierarchyLevels = ['Region', 'Zone', 'Area', 'Territory', 'Town', 'SD'];
    const targetLevelIndex = hierarchyLevels.indexOf(target.level);
    if(targetLevelIndex === -1 && target.level !== 'KM') return;

    const sections: {title: string; data: SalesPerformance[]}[] = [];

    const getSalesDataForLevel = (level: string, parentId?: string): SalesPerformance[] => {
      let entities: {id: string, name: string}[] = [];
      if (level === 'Region') entities = parentId ? allRegions.filter(r => r.id === parentId) : allRegions;
      if (level === 'Zone') entities = parentId ? allZones.filter(z => z.regionId === parentId) : allZones;
      if (level === 'Area') entities = parentId ? allAreas.filter(a => a.zoneId === parentId) : allAreas;
      if (level === 'Territory') entities = parentId ? allTerritories.filter(t => t.areaId === parentId) : allTerritories;
      if (level === 'Town') entities = parentId ? allTowns.filter(t => t.territoryId === parentId) : allTowns;
      if (level === 'SD') entities = parentId ? allSds.filter(s => s.townId === parentId) : allSds;

      return entities.map(entity => {
        const sdIds = getSdsForEntity(level, entity.id);
        const sales = calculateSalesForSds(sdIds, startDate, endDate, target.companyId);
        return { name: entity.name, value: sales.value, cartons: sales.cartons };
      }).filter(d => d.value > 0 || d.cartons > 0);
    };

    if (target.level === 'KM') {
      sections.push({ title: 'Region Sales', data: getSalesDataForLevel('Region') });
    } else {
      const parentEntities = [target.entityId];
      for (let i = targetLevelIndex; i < hierarchyLevels.length - 1; i++) {
        const currentLevel = hierarchyLevels[i];
        const nextLevel = hierarchyLevels[i+1];
        let nextLevelEntities: {id: string, name: string}[] = [];
        
        if (currentLevel === 'Region') nextLevelEntities = allZones.filter(z => parentEntities.includes(z.regionId));
        else if (currentLevel === 'Zone') nextLevelEntities = allAreas.filter(a => a.zoneId && parentEntities.includes(a.zoneId));
        else if (currentLevel === 'Area') nextLevelEntities = allTerritories.filter(t => parentEntities.includes(t.areaId));
        else if (currentLevel === 'Territory') nextLevelEntities = allTowns.filter(t => parentEntities.includes(t.territoryId));
        else if (currentLevel === 'Town') nextLevelEntities = allSds.filter(s => s.townId && parentEntities.includes(s.townId));
        
        const salesData = nextLevelEntities.map(entity => {
            const sdIds = getSdsForEntity(nextLevel, entity.id);
            const sales = calculateSalesForSds(sdIds, startDate, endDate, target.companyId);
            return { name: entity.name, value: sales.value, cartons: sales.cartons };
        }).filter(d => d.value > 0 || d.cartons > 0);
        
        if(salesData.length > 0) {
            sections.push({ title: `${nextLevel} Sales`, data: salesData });
        }
      }
    }
    
    doc.text(`Target Period: ${format(startDate, 'PP')} - ${format(endDate, 'PP')}`, 14, yPos);
    yPos += 10;
    
    sections.forEach(section => {
      if (yPos > 240) { doc.addPage(); yPos = 20; addReportHeader(doc, `Target Performance Report: ${target.entityName}`); }
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(section.title, 14, yPos);
      yPos += 7;
      
      (doc as any).autoTable({
        startY: yPos,
        head: [['Name', 'Sales Value (Rs.)', 'Sales Quantity (Cartons)']],
        body: section.data.map(d => [d.name, d.value.toFixed(2), d.cartons.toFixed(2)]),
        headStyles: getHeadStyles(),
      });
      yPos = (doc as any).lastAutoTable.finalY + 10;
    });

    addReportFooter(doc);
    doc.save(`Target_Report_${target.entityName}.pdf`);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading targets...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center"><ListChecks className="mr-2 h-6 w-6 text-primary" /> Active Targets</CardTitle>
        <CardDescription>A list of all sales targets currently set across the organization.</CardDescription>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
             <Select value={selectedLevel} onValueChange={setSelectedLevel}>
                <SelectTrigger><SelectValue placeholder="Filter by Level..." /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Levels</SelectItem>
                    <SelectItem value="KM">KM</SelectItem>
                    <SelectItem value="Region">Region</SelectItem>
                    <SelectItem value="Zone">Zone</SelectItem>
                    <SelectItem value="Area">Area</SelectItem>
                    <SelectItem value="Territory">Territory</SelectItem>
                    <SelectItem value="Town">Town</SelectItem>
                    <SelectItem value="SD">SD</SelectItem>
                </SelectContent>
            </Select>
            <Select value={selectedEntityId} onValueChange={setSelectedEntityId} disabled={selectedLevel === 'all' || entities.length === 0}>
                <SelectTrigger><SelectValue placeholder="Filter by Entity..." /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Entities</SelectItem>
                    {entities.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                </SelectContent>
            </Select>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Level</TableHead>
                <TableHead>Entity Name</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Company</TableHead>
                <TableHead className="w-48">Amount Progress</TableHead>
                <TableHead className="w-48">Carton Progress</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTargets.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center h-24">No targets match your filters.</TableCell></TableRow>
              ) : (
                filteredTargets.map(target => {
                  const startDate = toDate(target.startDate);
                  const endDate = toDate(target.endDate);
                  const progressData = calculateHierarchicalProgress(target);

                  return (
                    <TableRow key={target.id}>
                      <TableCell className="font-semibold">{target.level}</TableCell>
                      <TableCell>{target.entityName}</TableCell>
                      <TableCell>{startDate && endDate ? `${format(startDate, 'dd MMM yy')} - ${format(endDate, 'dd MMM yy')}` : 'Invalid Date'}</TableCell>
                      <TableCell>{target.companyName || 'All'}</TableCell>
                      <TableCell>
                          {target.targetAmount && target.targetAmount > 0 ? (
                              <ProgressPopover 
                                  progressData={progressData}
                                  targetValue={target.targetAmount}
                                  unit="Rs."
                              />
                          ) : '-'}
                      </TableCell>
                       <TableCell>
                          {target.targetCartons && target.targetCartons > 0 ? (
                             <ProgressPopover 
                                  progressData={progressData.map(p => ({...p, amount: p.cartons, amountPercentage: p.cartonsPercentage}))}
                                  targetValue={target.targetCartons}
                                  unit="Cartons"
                              />
                          ) : '-'}
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                          <Button variant="outline" size="sm" onClick={() => handleDownload(target)}>
                            <Download className="h-4 w-4 mr-2" /> Report
                          </Button>
                          <Button variant="destructive" size="icon" onClick={() => handleDelete(target.id)}>
                              <Trash2 className="h-4 w-4" />
                          </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
