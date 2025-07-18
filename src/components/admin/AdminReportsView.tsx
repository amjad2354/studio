

"use client";
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, PackageSearch, ShoppingBag, DollarSign, BarChart, Landmark, Info, Calendar } from 'lucide-react';
import InventoryReportTab from './reports/InventoryReportTab';
import OrderReportTab from './reports/OrderReportTab';
import PaymentReportTab from './reports/PaymentReportTab';
import BillingReportTab from './reports/BillingReportTab';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Label } from '../ui/label';
import { getYear, getMonth, format, startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DateRange } from "react-day-picker";

export default function AdminReportsView() {
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [selectedYear, setSelectedYear] = useState<number>(getYear(new Date()));
  const [selectedMonth, setSelectedMonth] = useState<number>(getMonth(new Date()));
  const [filterType, setFilterType] = useState('month');

  const years = Array.from({ length: 5 }, (_, i) => getYear(new Date()) - i);
  const months = Array.from({ length: 12 }, (_, i) => ({ value: i, name: format(new Date(0, i), 'MMMM') }));
  
  useEffect(() => {
    if (filterType === 'month') {
        const from = startOfMonth(new Date(selectedYear, selectedMonth));
        const to = endOfMonth(new Date(selectedYear, selectedMonth));
        setDateRange({ from, to });
    }
  }, [selectedYear, selectedMonth, filterType]);

  useEffect(() => {
    const fetchStores = async () => {
      setIsLoading(true);
      try {
        const storesSnapshot = await getDocs(collection(db, "stores"));
        setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch stores.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchStores();
  }, [toast]);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <FileText className="mr-2 h-6 w-6 text-primary" /> System Reports
        </CardTitle>
        <CardDescription>Analyze inventory, orders, and financial data for a specific store and period.</CardDescription>
        <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
                <Label htmlFor="store-select">Select a Store</Label>
                <Select onValueChange={setSelectedStoreId} value={selectedStoreId} disabled={isLoading}>
                    <SelectTrigger id="store-select">
                        <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder={isLoading ? "Loading stores..." : "Choose a store"} />
                    </SelectTrigger>
                    <SelectContent>
                        {stores.map(store => (
                            <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
             <div className="space-y-2">
                <Label>Select Date Filter Type</Label>
                <Tabs value={filterType} onValueChange={setFilterType}>
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="month">Month & Year</TabsTrigger>
                        <TabsTrigger value="range">Date Range</TabsTrigger>
                    </TabsList>
                    <TabsContent value="month" className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                        <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
                            <SelectTrigger><Calendar className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                            <SelectContent>
                                {years.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
                            <SelectTrigger><Calendar className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                            <SelectContent>
                                {months.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </TabsContent>
                    <TabsContent value="range" className="pt-2">
                         <Popover>
                            <PopoverTrigger asChild>
                              <Button id="date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !dateRange && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}</> : format(dateRange.from, "LLL dd, y")) : <span>Pick a date range</span>}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} />
                            </PopoverContent>
                          </Popover>
                    </TabsContent>
                </Tabs>
            </div>
        </div>
      </CardHeader>
      <CardContent>
        {!selectedStoreId ? (
          <div className="flex flex-col items-center justify-center h-64 text-center text-muted-foreground bg-muted/50 rounded-lg">
            <Info className="h-12 w-12 mb-4" />
            <p className="text-lg font-semibold">Please select a store from the dropdown above.</p>
            <p>Reports will be generated based on your selection.</p>
          </div>
        ) : (
          <Tabs defaultValue="inventory" className="w-full">
            <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-4 mb-6">
              <TabsTrigger value="inventory" className="flex items-center gap-2">
                <PackageSearch className="h-4 w-4" /> Inventory
              </TabsTrigger>
              <TabsTrigger value="orders" className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" /> Orders
              </TabsTrigger>
              <TabsTrigger value="payments" className="flex items-center gap-2">
                <DollarSign className="h-4 w-4" /> Payments
              </TabsTrigger>
              <TabsTrigger value="billing" className="flex items-center gap-2">
                <BarChart className="h-4 w-4" /> Billing
              </TabsTrigger>
            </TabsList>
            <TabsContent value="inventory">
              <InventoryReportTab storeId={selectedStoreId} />
            </TabsContent>
            <TabsContent value="orders">
              <OrderReportTab storeId={selectedStoreId} dateRange={dateRange} />
            </TabsContent>
            <TabsContent value="payments">
              <PaymentReportTab storeId={selectedStoreId} dateRange={dateRange} />
            </TabsContent>
            <TabsContent value="billing">
              <BillingReportTab storeId={selectedStoreId} dateRange={dateRange} />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
