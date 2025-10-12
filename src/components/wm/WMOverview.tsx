
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Archive, ArrowDownToDot, Package, ShoppingCart, TrendingUp, Loader2, Activity } from 'lucide-react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Product, CompanyInvoice, Order } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { ColoredIcon } from '@/components/shared/ColoredIcon';
import { startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { cn } from '@/lib/utils';

interface OverviewStats {
  totalStock: number;
  todayDispatched: number;
  todayReceived: number;
  todayClosing: number;
  cumulativeSales: number;
}

const StatCard = ({ title, value, icon, description, onClick, color }: { title: string; value?: string | number | React.ReactNode; icon: React.ElementType; description?: string; onClick?: () => void; color: string; }) => {
    const colorClasses: Record<string, string> = {
        teal: 'bg-teal-100/40 dark:bg-teal-900/30 border-teal-200 dark:border-teal-800',
        orange: 'bg-orange-100/40 dark:bg-orange-900/30 border-orange-200 dark:border-orange-800',
        blue: 'bg-blue-100/40 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800',
        rose: 'bg-rose-100/40 dark:bg-rose-900/30 border-rose-200 dark:border-rose-800',
        lime: 'bg-lime-100/40 dark:bg-lime-900/30 border-lime-200 dark:border-lime-800',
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

export default function WMOverview({ setActiveView }: { setActiveView: (view: string) => void; }) {
  const [stats, setStats] = useState<OverviewStats>({
    totalStock: 0,
    todayDispatched: 0,
    todayReceived: 0,
    todayClosing: 0,
    cumulativeSales: 0,
  });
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
      const storeId = currentUser.assignedStoreIds[0]; // Assuming one store per WM for now
      
      const productsQuery = query(collection(db, "products"), where("assignedStoreId", "==", storeId));
      const invoicesQuery = query(collection(db, "companyInvoices"), where("storeId", "==", storeId));
      const ordersQuery = query(collection(db, "orders"), where("storeId", "==", storeId));
      
      const [productsSnap, invoicesSnap, ordersSnap] = await Promise.all([
        getDocs(productsQuery),
        getDocs(invoicesQuery),
        getDocs(ordersQuery),
      ]);

      const allProducts = productsSnap.docs.map(p => p.data() as Product);
      const allInvoices = invoicesSnap.docs.map(i => i.data() as CompanyInvoice);
      const allOrders = ordersSnap.docs.map(o => o.data() as Order);

      const todayStart = startOfDay(new Date());
      const todayEnd = endOfDay(new Date());

      const todayInvoices = allInvoices.filter(i => isWithinInterval(new Date(i.date), { start: todayStart, end: todayEnd }));
      const todayOrders = allOrders.filter(o => isWithinInterval(new Date(o.date), { start: todayStart, end: todayEnd }));

      const totalStock = allProducts.reduce((sum, p) => sum + (p.currentStock || 0), 0);
      const todayReceived = todayInvoices.reduce((sum, inv) => sum + inv.items.reduce((itemSum, item) => itemSum + item.totalBoxes, 0), 0);
      const todayDispatched = todayOrders.reduce((sum, ord) => sum + ord.items.reduce((itemSum, item) => itemSum + (item.totalBoxes || 0), 0), 0);
      
      setStats({
        totalStock,
        todayReceived,
        todayDispatched,
        todayClosing: totalStock + todayReceived - todayDispatched,
        cumulativeSales: allOrders.reduce((sum, o) => sum + o.totalAmount, 0),
      });

    } catch (error: any) {
      console.error("Error fetching WM overview stats:", error);
      toast({ title: "Error", description: "Could not fetch dashboard statistics.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser]);


  useEffect(() => {
    fetchStats();
  }, [fetchStats]);


  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ColoredIcon icon={Activity} color="bold-purple" size="lg" />
        <div>
          <h1 className="text-2xl font-bold">Warehouse Dashboard</h1>
          <p className="text-muted-foreground">
            Overview for store: {currentUser?.assignedStoreNames?.[0] || 'N/A'}
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="ml-3 text-lg">Loading statistics...</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard title="Total Stock Received" value={stats.totalStock.toLocaleString()} icon={Archive} color="teal" description="Total units in inventory" />
            <StatCard title="Today Dispatched Stock" value={stats.todayDispatched.toLocaleString()} icon={ShoppingCart} color="orange" description="Units sent out today" />
            <StatCard title="Today Received Stock" value={stats.todayReceived.toLocaleString()} icon={ArrowDownToDot} color="blue" description="Units received today" />
            <StatCard title="Today Closing Stock" value={stats.todayClosing.toLocaleString()} icon={Package} color="rose" description="Estimated stock at day end" />
            <StatCard title="Cumulative Sales" value={`Rs. ${stats.cumulativeSales.toLocaleString()}`} icon={TrendingUp} color="lime" description="Total sales value from this warehouse" />
        </div>
      )}
    </div>
  );
}
