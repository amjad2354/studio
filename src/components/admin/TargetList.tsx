
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ListChecks, Target as TargetIcon, Trash2 } from 'lucide-react';
import { collection, getDocs, deleteDoc, doc, Timestamp, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Target, Order, Region, Zone, Area, Territory, SubDistributor } from '@/types';
import { format, isWithinInterval, startOfDay, endOfDay, max, min } from 'date-fns';
import { Button } from '../ui/button';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from "react-day-picker";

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

export default function TargetList() {
  const [targets, setTargets] = useState<Target[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [entities, setEntities] = useState<{ id: string; name: string }[]>([]);
  const [isLoading, setIsLoading] =useState(true);
  const { toast } = useToast();

  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('all');
  
  const [allRegions, setAllRegions] = useState<Region[]>([]);
  const [allZones, setAllZones] = useState<Zone[]>([]);
  const [allAreas, setAllAreas] = useState<Area[]>([]);
  const [allTerritories, setAllTerritories] = useState<Territory[]>([]);
  const [allSds, setAllSds] = useState<SubDistributor[]>([]);

  const fetchTargetsAndData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [targetsSnap, ordersSnap, regionsSnap, zonesSnap, areasSnap, territoriesSnap, sdsSnap] = await Promise.all([
        getDocs(collection(db, "targets")),
        getDocs(collection(db, "orders")),
        getDocs(query(collection(db, "regions"))),
        getDocs(query(collection(db, "zones"))),
        getDocs(query(collection(db, "areas"))),
        getDocs(query(collection(db, "territories"))),
        getDocs(query(collection(db, "sds"))),
      ]);
      
      const targetList = targetsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Target));
      targetList.sort((a, b) => {
        const dateA = toDate(a.endDate);
        const dateB = toDate(b.endDate);
        return (dateB?.getTime() || 0) - (dateA?.getTime() || 0);
      });
      
      setTargets(targetList);
      setOrders(ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      setAllRegions(regionsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Region)));
      setAllZones(zonesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Zone)));
      setAllAreas(areasSnap.docs.map(d => ({ id: d.id, ...d.data() } as Area)));
      setAllTerritories(territoriesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Territory)));
      setAllSds(sdsSnap.docs.map(d => ({ id: d.id, ...d.data() } as SubDistributor)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch targets or sales data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchTargetsAndData();
  }, [fetchTargetsAndData]);
  
  useEffect(() => {
    let entityList: { id: string; name: string }[] = [];
    switch (selectedLevel) {
      case 'Region': entityList = allRegions; break;
      case 'Zone': entityList = allZones; break;
      case 'Area': entityList = allAreas; break;
      case 'Territory': entityList = allTerritories; break;
      case 'Town': entityList = allAreas; break;
      case 'SD': entityList = allSds; break;
      case 'KM': entityList = [{ id: 'KM', name: 'KM Company (Overall)' }]; break;
      default: entityList = [];
    }
    setEntities(entityList);
    setSelectedEntityId('all');
  }, [selectedLevel, allRegions, allZones, allAreas, allTerritories, allSds]);

  const getSdsForEntity = (level: string, entityId: string): string[] => {
      if (level === 'SD') return [entityId];
      if (level === 'KM') return allSds.map(s => s.id);
      if (level === 'Territory') return allSds.filter(s => s.territoryId === entityId).map(s => s.id);

      let areaIds: string[] = [];
      if (level === 'Area' || level === 'Town') areaIds = [entityId];
      if (level === 'Zone') areaIds = allAreas.filter(a => a.zoneId === entityId).map(a => a.id);
      if (level === 'Region') {
          const zoneIds = allZones.filter(z => z.regionId === entityId).map(z => z.id);
          areaIds = allAreas.filter(a => a.zoneId && zoneIds.includes(a.zoneId)).map(a => a.id);
      }
      return allSds.filter(sd => sd.areaId && areaIds.includes(sd.areaId)).map(s => s.id);
  };
  
  const calculateProgress = useCallback((target: Target) => {
      const startDate = toDate(target.startDate);
      const endDate = toDate(target.endDate);
      if (!startDate || !endDate) return { achievedAmount: 0, achievedCartons: 0, amountProgress: 0, cartonsProgress: 0 };
      
      const relevantSdIds = getSdsForEntity(target.level, target.entityId);
      
      const relevantOrders = orders.filter(order => {
        const orderDate = new Date(order.date);
        const isInDateRange = isWithinInterval(orderDate, { start: startDate, end: endOfDay(endDate) });
        return relevantSdIds.includes(order.sdId) && isInDateRange;
      });

      const { achievedAmount, achievedCartons } = relevantOrders.reduce((acc, order) => {
          let orderMatchesCompany = true;
          if (target.companyId) {
              orderMatchesCompany = order.items.some(item => {
                  const product = allProducts.find(p => p.id === item.productId);
                  return product?.companyId === target.companyId;
              });
          }
          if (orderMatchesCompany) {
            acc.achievedAmount += order.totalAmount;
            acc.achievedCartons += order.items.reduce((sum, i) => sum + (i.cartonQuantity || 0), 0);
          }
          return acc;
      }, { achievedAmount: 0, achievedCartons: 0 });

      const amountProgress = target.targetAmount ? (achievedAmount / target.targetAmount) * 100 : 0;
      const cartonsProgress = target.targetCartons ? (achievedCartons / target.targetCartons) * 100 : 0;

      return { achievedAmount, achievedCartons, amountProgress, cartonsProgress };
  }, [orders, allSds, allAreas, allZones]);

  const filteredTargets = useMemo(() => {
    return targets.filter(target => {
        const matchesLevel = selectedLevel === 'all' || target.level === selectedLevel;
        const matchesEntity = selectedEntityId === 'all' || target.entityId === selectedEntityId;
        
        const targetStart = toDate(target.startDate);
        const targetEnd = toDate(target.endDate);
        if (!targetStart || !targetEnd) return false;
        
        if (dateRange?.from && dateRange?.to) {
             const overlap = max(targetStart, dateRange.from) <= min(targetEnd, dateRange.to);
             return matchesLevel && matchesEntity && overlap;
        }

        return matchesLevel && matchesEntity;
    });
  }, [targets, selectedLevel, selectedEntityId, dateRange]);


  const handleDelete = async (targetId: string) => {
    if (!confirm("Are you sure you want to delete this target?")) return;
    try {
        await deleteDoc(doc(db, "targets", targetId));
        toast({ title: "Success", description: "Target has been deleted." });
        fetchTargetsAndData();
    } catch (error) {
        toast({ title: "Error", description: "Failed to delete target.", variant: "destructive" });
    }
  }
  
  // Dummy allProducts for progress calculation, as product info is not available yet.
  const allProducts: any[] = [];

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading targets...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center"><ListChecks className="mr-2 h-6 w-6 text-primary" /> Active Targets</CardTitle>
        <CardDescription>A list of all sales targets currently set across the organization.</CardDescription>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} defaultFilterType="range"/>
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
                  const { achievedAmount, achievedCartons, amountProgress, cartonsProgress } = calculateProgress(target);

                  return (
                    <TableRow key={target.id}>
                      <TableCell className="font-semibold">{target.level}</TableCell>
                      <TableCell>{target.entityName}</TableCell>
                      <TableCell>{startDate && endDate ? `${format(startDate, 'dd MMM yy')} - ${format(endDate, 'dd MMM yy')}` : 'Invalid Date'}</TableCell>
                      <TableCell>{target.companyName || 'All'}</TableCell>
                      <TableCell>
                          {target.targetAmount && target.targetAmount > 0 ? (
                            <div className="flex flex-col">
                               <Progress value={amountProgress} className="h-2 mb-1"/>
                               <span className="text-xs text-muted-foreground">{`Rs. ${achievedAmount.toLocaleString()} / ${target.targetAmount.toLocaleString()}`}</span>
                            </div>
                          ) : '-'}
                      </TableCell>
                       <TableCell>
                          {target.targetCartons && target.targetCartons > 0 ? (
                            <div className="flex flex-col">
                               <Progress value={cartonsProgress} className="h-2 mb-1"/>
                               <span className="text-xs text-muted-foreground">{`${achievedCartons.toLocaleString()} / ${target.targetCartons.toLocaleString()} Cartons`}</span>
                            </div>
                          ) : '-'}
                      </TableCell>
                      <TableCell className="text-right">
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
