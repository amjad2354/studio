
"use client";
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, PackageSearch, ShoppingBag, DollarSign, BarChart, Landmark, Info, BookOpen } from 'lucide-react';
import InventoryReportTab from './reports/InventoryReportTab';
import OrderReportTab from './reports/OrderReportTab';
import PaymentReportTab from './reports/PaymentReportTab';
import BillingReportTab from './reports/BillingReportTab';
import SdLedgerTab from './reports/SdLedgerTab';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Label } from '../ui/label';
import { startOfMonth, endOfMonth } from 'date-fns';
import type { DateRange } from "react-day-picker";
import UnifiedDateFilter from '../shared/UnifiedDateFilter';

export default function AdminReportsView() {
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  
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
                <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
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
            <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-5 mb-6">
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
              <TabsTrigger value="sd-ledger" className="flex items-center gap-2">
                <BookOpen className="h-4 w-4" /> SD Ledger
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
            <TabsContent value="sd-ledger">
              <SdLedgerTab />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
