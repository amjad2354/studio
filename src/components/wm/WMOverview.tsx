
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Archive, ArrowDownToDot, Package, ShoppingCart, TrendingUp, Loader2, Activity, Building2 } from 'lucide-react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Product, CompanyInvoice, Order, Company } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { ColoredIcon } from '@/components/shared/ColoredIcon';
import { startOfDay, endOfDay, isWithinInterval, startOfMonth, endOfMonth } from 'date-fns';
import { cn } from '@/lib/utils';
import { Label } from '../ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../ui/select';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from 'react-day-picker';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

interface OverviewStats {
  totalStock: number;
  todayDispatched: number;
  todayReceived: number;
  todayClosing: number;
  cumulativeSales: number;
}

const StatCard = ({ title, value, icon, description, onClick, color }: { title: string; value?: string | number | React.ReactNode; icon: React.ElementType; description?: string; onClick?: () => void; color: string; }) => {
    const colorClasses: Record<string, string> = {
        teal: 'bg-teal-100 dark:bg-teal-900/30 border-teal-200 dark:border-teal-800',
        orange: 'bg-orange-100 dark:bg-orange-900/30 border-orange-200 dark:border-orange-800',
        blue: 'bg-blue-100 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800',
        rose: 'bg-rose-100 dark:bg-rose-900/30 border-rose-200 dark:border-rose-800',
        lime: 'bg-lime-100 dark:bg-lime-900/30 border-lime-200 dark:border-lime-800',
    };
    return (
        <Card className={cn("shadow-neumorphic-out hover:shadow-lg transition-shadow cursor-pointer", colorClasses[color])} onClick={onClick}>
          <CardContent className="flex items-center gap-4 p-6">
            <ColoredIcon icon={icon} color={color as any} />
            <div>
              <p className="text-sm font-medium text-muted-foreground">{title}</p>
              {value !== undefined ? (
                <p className="text-2xl font-bold">{value}</p>
              ) : (
                <div className="h-7" />
              )}
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
          </CardContent>
        </Card>
    );
};

async function getDocsOrEmitError(q: any, collectionPath: string) {
    try {
        return await getDocs(q);
    } catch (error) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: collectionPath,
            operation: 'list',
        }));
        throw error; // Re-throw to be caught by the outer try/catch
    }
}

export default function WMOverview({ setActiveView }: { setActiveView: (view: string) => void; }) {
  const [stats, setStats] = useState<OverviewStats>({
    totalStock: 0,
    todayDispatched: 0,
    todayReceived: 0,
    todayClosing: 0,
    cumulativeSales: 0,
  });
  const [allCompanies, setAllCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const fetchStats = useCallback(async () => {
    if (!currentUser || !currentUser.assignedStoreIds || currentUser.assignedStoreIds.length === 0) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const storeId = currentUser.assignedStoreIds[0];
      
      const companiesQuery = collection(db, "companies");
      const companiesSnap = await getDocsOrEmitError(companiesQuery, 'companies');
      const fetchedCompanies = companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company));
      setAllCompanies(fetchedCompanies);

      const productsQueryConstraints = [where("assignedStoreId", "==", storeId)];
      if (selectedCompanyId !== 'all') {
        productsQueryConstraints.push(where("companyId", "==", selectedCompanyId));
      }
      const productsQuery = query(collection(db, "products"), ...productsQueryConstraints);

      const invoicesQuery = query(collection(db, "companyInvoices"), where("storeId", "==", storeId));
      const ordersQuery = query(collection(db, "orders"), where("storeId", "==", storeId));
      
      const [productsSnap, invoicesSnap, ordersSnap] = await Promise.all([
        getDocsOrEmitError(productsQuery, 'products'),
        getDocsOrEmitError(invoicesQuery, 'companyInvoices'),
        getDocsOrEmitError(ordersQuery, 'orders'),
      ]);

      const allProducts = productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product));
      const allInvoices = invoicesSnap.docs.map(i => i.data() as CompanyInvoice);
      const allOrders = ordersSnap.docs.map(o => o.data() as Order);

      const filteredStartDate = dateRange?.from ? startOfDay(dateRange.from) : startOfMonth(new Date());
      const filteredEndDate = dateRange?.to ? endOfDay(dateRange.to) : endOfMonth(new Date());
      
      const companyProductIds = selectedCompanyId === 'all' ? null : new Set(allProducts.map(p => p.id));

      const filteredInvoices = allInvoices.filter(i => 
        isWithinInterval(new Date(i.date), { start: filteredStartDate, end: filteredEndDate }) &&
        (!companyProductIds || i.companyId === selectedCompanyId)
      );
      const filteredOrders = allOrders.filter(o => 
        isWithinInterval(new Date(o.date), { start: filteredStartDate, end: filteredEndDate }) &&
        (!companyProductIds || o.items.some(item => companyProductIds.has(item.productId)))
      );

      const totalStock = allProducts.reduce((sum, p) => sum + (p.currentStock || 0), 0);
      const todayReceived = filteredInvoices.reduce((sum, inv) => sum + inv.items.reduce((itemSum, item) => itemSum + item.totalBoxes, 0), 0);
      const todayDispatched = filteredOrders.reduce((sum, ord) => sum + ord.items.reduce((itemSum, item) => itemSum + (item.totalBoxes || 0), 0), 0);
      
      // Calculate cumulative sales based on filtered orders if a company is selected, otherwise all orders
      const cumulativeSalesOrders = selectedCompanyId === 'all' ? allOrders : allOrders.filter(o => !companyProductIds || o.items.some(item => companyProductIds.has(item.productId)));

      setStats({
        totalStock,
        todayReceived,
        todayDispatched,
        todayClosing: totalStock + todayReceived - todayDispatched,
        cumulativeSales: cumulativeSalesOrders.reduce((sum, o) => sum + o.totalAmount, 0),
      });

    } catch (error: any) {
      if (!(error instanceof FirestorePermissionError)) {
          console.error("Error fetching WM overview stats:", error);
          toast({ title: "Error", description: "Could not fetch dashboard statistics.", variant: "destructive" });
      }
    }
    setIsLoading(false);
  }, [toast, currentUser, selectedCompanyId, dateRange]);


  useEffect(() => {
    fetchStats();
  }, [fetchStats]);


  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-3">
            <ColoredIcon icon={Activity} color="bold-purple" size="lg" />
            <div>
              <h1 className="text-2xl font-bold">Warehouse Dashboard</h1>
              <p className="text-muted-foreground">
                Overview for store: {currentUser?.assignedStoreNames?.[0] || 'N/A'}
              </p>
            </div>
        </div>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
                <Label>Filter by Company</Label>
                <Select onValueChange={setSelectedCompanyId} value={selectedCompanyId}>
                    <SelectTrigger>
                        <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder="All Companies" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Companies</SelectItem>
                        {allCompanies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
        </CardContent>
      </Card>


      {isLoading ? (
        <div className="flex items-center justify-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="ml-3 text-lg">Loading statistics...</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard title="Total Stock Received" value={stats.totalStock.toLocaleString()} icon={Archive} color="teal" description="Total units in inventory" onClick={() => setActiveView('total-stock')}/>
            <StatCard title="Today Dispatched Stock" value={stats.todayDispatched.toLocaleString()} icon={ShoppingCart} color="orange" description="Units sent out today" onClick={() => setActiveView('dispatched-stock')}/>
            <StatCard title="Today Received Stock" value={stats.todayReceived.toLocaleString()} icon={ArrowDownToDot} color="blue" description="Units received today" onClick={() => setActiveView('received-stock')}/>
            <StatCard title="Today Closing Stock" value={stats.todayClosing.toLocaleString()} icon={Package} color="rose" description="Estimated stock at day end" onClick={() => setActiveView('closing-stock')}/>
            <StatCard title="Cumulative Sales" value={`Rs. ${stats.cumulativeSales.toLocaleString()}`} icon={TrendingUp} color="lime" description="Total sales value from this warehouse" onClick={() => setActiveView('cumulative-sales')}/>
        </div>
      )}
    </div>
  );
}
