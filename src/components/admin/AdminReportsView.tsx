
"use client";
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, PackageSearch, ShoppingBag, DollarSign, BarChart, Landmark, Info, BookOpen, Wallet, Building2, AreaChart, Target } from 'lucide-react';
import InventoryReportTab from './reports/InventoryReportTab';
import OrderReportTab from './reports/OrderReportTab';
import PaymentReportTab from './reports/PaymentReportTab';
import BillingReportTab from './reports/BillingReportTab';
import AccountLedgerReportTab from './reports/AccountLedgerReportTab';
import GraphicalReportsTab from './reports/GraphicalReportsTab';
import TargetHierarchyReport from './reports/TargetHierarchyReport';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Store, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Label } from '../ui/label';
import { startOfMonth, endOfMonth } from 'date-fns';
import type { DateRange } from "react-day-picker";
import UnifiedDateFilter from '../shared/UnifiedDateFilter';

interface AdminReportsViewProps {
  preselectedAccountId?: string;
}

export default function AdminReportsView({ preselectedAccountId }: AdminReportsViewProps) {
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  
  const [activeTab, setActiveTab] = useState(preselectedAccountId ? "accounts" : "inventory");

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [storesSnapshot, companiesSnapshot] = await Promise.all([
            getDocs(collection(db, "stores")),
            getDocs(collection(db, "companies"))
        ]);
        setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
        setCompanies(companiesSnapshot.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch stores or companies.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  const showStoreSelector = (activeTab: string) => {
    return ['inventory', 'orders', 'payments', 'billing', 'graphical'].includes(activeTab);
  }
  
  const showCompanySelector = (activeTab: string) => {
    return ['inventory', 'orders', 'graphical', 'target-hierarchy'].includes(activeTab);
  }
  
  const showDateFilter = (activeTab: string) => {
    return !['inventory'].includes(activeTab);
  }

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <FileText className="mr-2 h-6 w-6 text-primary" /> System Reports
        </CardTitle>
        <CardDescription>Analyze inventory, orders, and financial data based on your filters.</CardDescription>
        <div className="pt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {showStoreSelector(activeTab) && (
              <div className="space-y-2">
                  <Label htmlFor="store-select">Select a Store</Label>
                  <Select onValueChange={setSelectedStoreId} value={selectedStoreId} disabled={isLoading}>
                      <SelectTrigger id="store-select">
                          <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                          <SelectValue placeholder={isLoading ? "Loading..." : "Choose a store"} />
                      </SelectTrigger>
                      <SelectContent>
                          {stores.map(store => (
                              <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                          ))}
                      </SelectContent>
                  </Select>
              </div>
            )}
            {showCompanySelector(activeTab) && (
                <div className="space-y-2">
                    <Label htmlFor="company-select">Filter by Company</Label>
                    <Select onValueChange={setSelectedCompanyId} value={selectedCompanyId} disabled={isLoading}>
                        <SelectTrigger id="company-select">
                            <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                            <SelectValue placeholder={isLoading ? "Loading..." : "All Companies"} />
                        </SelectTrigger>
                        <SelectContent>
                             <SelectItem value="all">All Companies</SelectItem>
                            {companies.map(company => (
                                <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            {showDateFilter(activeTab) && (
              <div className="space-y-2">
                  <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
              </div>
            )}
        </div>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-7 mb-6">
              <TabsTrigger value="inventory" className="flex items-center gap-2"><PackageSearch className="h-4 w-4" /> Inventory</TabsTrigger>
              <TabsTrigger value="orders" className="flex items-center gap-2"><ShoppingBag className="h-4 w-4" /> Orders</TabsTrigger>
              <TabsTrigger value="payments" className="flex items-center gap-2"><DollarSign className="h-4 w-4" /> Payments</TabsTrigger>
              <TabsTrigger value="billing" className="flex items-center gap-2"><BarChart className="h-4 w-4" /> Billing</TabsTrigger>
              <TabsTrigger value="accounts" className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Accounts</TabsTrigger>
              <TabsTrigger value="graphical" className="flex items-center gap-2"><AreaChart className="h-4 w-4" /> Graphical</TabsTrigger>
              <TabsTrigger value="target-hierarchy" className="flex items-center gap-2"><Target className="h-4 w-4" /> Target Report</TabsTrigger>
            </TabsList>
            
            <TabsContent value="inventory">
              {!selectedStoreId ? <InfoBox /> : <InventoryReportTab storeId={selectedStoreId} companyId={selectedCompanyId === 'all' ? undefined : selectedCompanyId} />}
            </TabsContent>
            <TabsContent value="orders">
              {!selectedStoreId ? <InfoBox /> : <OrderReportTab storeId={selectedStoreId} dateRange={dateRange} companyId={selectedCompanyId === 'all' ? undefined : selectedCompanyId} />}
            </TabsContent>
            <TabsContent value="payments">
              {!selectedStoreId ? <InfoBox /> : <PaymentReportTab storeId={selectedStoreId} dateRange={dateRange} />}
            </TabsContent>
            <TabsContent value="billing">
              {!selectedStoreId ? <InfoBox /> : <BillingReportTab storeId={selectedStoreId} dateRange={dateRange} />}
            </TabsContent>
            <TabsContent value="accounts">
              <AccountLedgerReportTab dateRange={dateRange} preselectedAccountId={preselectedAccountId} />
            </TabsContent>
            <TabsContent value="graphical">
              {!selectedStoreId ? <InfoBox /> : <GraphicalReportsTab storeId={selectedStoreId} dateRange={dateRange} companyId={selectedCompanyId === 'all' ? undefined : selectedCompanyId} />}
            </TabsContent>
            <TabsContent value="target-hierarchy">
              <TargetHierarchyReport companyId={selectedCompanyId === 'all' ? undefined : selectedCompanyId} preloadedDateRange={dateRange} />
            </TabsContent>
          </Tabs>
      </CardContent>
    </Card>
  );
}


const InfoBox = () => (
    <div className="flex flex-col items-center justify-center h-64 text-center text-muted-foreground bg-muted/50 rounded-lg">
        <Info className="h-12 w-12 mb-4" />
        <p className="text-lg font-semibold">Please select a store from the dropdown above.</p>
        <p>Reports will be generated based on your selection.</p>
    </div>
);
