
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Users, Package, ShoppingCart, Landmark, Activity, DollarSign, Loader2, Route, MapPin, ShoppingBag, UserSquare, UserCheck } from 'lucide-react';
import { collection, getCountFromServer, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { PendingSignup, Store } from '@/types';
import PendingApprovals from './PendingApprovals';

interface OverviewStats {
  products: number;
  users: number;
  salesmen: number;
  shops: number;
  stores: number;
  areas: number;
  ordersToday: number;
  totalSalesMonth: number; 
  pendingAssignments: number;
  pendingSignupsCount: number;
}

interface AdminOverviewProps {
  setActiveView: (view: string) => void;
}

const StatCard = ({ title, value, icon: Icon, description, onClick }: { title: string; value: string | number; icon: React.ElementType; description?: string; onClick?: () => void; }) => (
  <Card className="shadow-md hover:shadow-lg transition-shadow cursor-pointer" onClick={onClick}>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-bold">{value}</div>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </CardContent>
  </Card>
);

export default function AdminOverview({ setActiveView }: AdminOverviewProps) {
  const [stats, setStats] = useState<OverviewStats>({
    products: 0,
    users: 0,
    salesmen: 0,
    shops: 0,
    stores: 0,
    areas: 0,
    ordersToday: 0,
    totalSalesMonth: 0,
    pendingAssignments: 0,
    pendingSignupsCount: 0,
  });
  const [pendingSignups, setPendingSignups] = useState<PendingSignup[]>([]);
  const [availableStores, setAvailableStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    try {
      const productsSnapPromise = getCountFromServer(collection(db, "products"));
      const usersSnapPromise = getCountFromServer(collection(db, "users"));
      const salesmenSnapPromise = getCountFromServer(collection(db, "salesmen"));
      const shopsSnapPromise = getCountFromServer(collection(db, "shops"));
      const storesSnapPromise = getDocs(collection(db, "stores"));
      const areasSnapPromise = getCountFromServer(collection(db, "areas"));
      const assignmentsSnapPromise = getCountFromServer(collection(db, "assignments"));
      
      const pendingSignupsQuery = query(collection(db, "pendingSignups"), where("status", "==", "pending"));
      const pendingSignupsSnapPromise = getDocs(pendingSignupsQuery);

      const today = new Date();
      today.setHours(0,0,0,0);
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);
      
      const ordersTodayQuery = query(collection(db, "orders"), 
          where("date", ">=", today.toISOString()), 
          where("date", "<", tomorrow.toISOString())
      );
      const ordersTodaySnapPromise = getCountFromServer(ordersTodayQuery);

      const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const firstDayOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);

      const ordersMonthQuery = query(collection(db, "orders"),
          where("date", ">=", firstDayOfMonth.toISOString()),
          where("date", "<", firstDayOfNextMonth.toISOString())
      );
      const ordersMonthSnapPromise = getDocs(ordersMonthQuery);

      const [
        productsCount, usersCount, salesmenCount, shopsCount, storesSnap, areasCount, 
        assignmentsCount, pendingSignupsSnap, ordersTodaySnap, ordersMonthSnap
      ] = await Promise.all([
        productsSnapPromise, usersSnapPromise, salesmenSnapPromise, shopsSnapPromise, storesSnapPromise, areasSnapPromise,
        assignmentsSnapPromise, pendingSignupsSnapPromise, ordersTodaySnapPromise, ordersMonthSnapPromise
      ]);

      let currentMonthSales = 0;
      ordersMonthSnap.forEach(doc => {
          currentMonthSales += doc.data().totalAmount || 0;
      });
      
      setAvailableStores(storesSnap.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
      setPendingSignups(pendingSignupsSnap.docs.map(d => ({ id: d.id, ...d.data() } as PendingSignup)));

      setStats({
        products: productsCount.data().count,
        users: usersCount.data().count,
        salesmen: salesmenCount.data().count,
        shops: shopsCount.data().count,
        stores: storesSnap.size,
        areas: areasCount.data().count,
        ordersToday: ordersTodaySnap.data().count,
        totalSalesMonth: currentMonthSales,
        pendingAssignments: assignmentsCount.data().count, 
        pendingSignupsCount: pendingSignupsSnap.size,
      });

    } catch (error: any) {
      console.error("Error fetching admin overview stats:", error);
      toast({ title: "Error", description: "Could not fetch overview statistics.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast]);


  useEffect(() => {
    fetchStats();
  }, [fetchStats]);


  return (
    <Card className="shadow-xl">
      <CardHeader>
        <CardTitle className="text-3xl font-headline flex items-center">
          <Activity className="mr-3 h-8 w-8 text-primary" /> Admin Dashboard Overview
        </CardTitle>
        <CardDescription>A quick glance at your StockFlow operations.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <div className="flex items-center justify-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="ml-3 text-lg">Loading overview data...</p>
          </div>
        ) : (
          <>
            {pendingSignups.length > 0 && (
              <PendingApprovals 
                pendingSignups={pendingSignups}
                stores={availableStores}
                onAction={fetchStats}
              />
            )}

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <StatCard title="Pending Sign-ups" value={stats.pendingSignupsCount} icon={UserCheck} description="New user requests to review" />
              <StatCard title="Total Products" value={stats.products} icon={Package} description="Number of unique products" onClick={() => setActiveView('products')} />
              <StatCard title="Managed Users" value={stats.users} icon={Users} description="Admin & order booker accounts" onClick={() => setActiveView('users')} />
              <StatCard title="Total Salesmen" value={stats.salesmen} icon={UserSquare} description="Field staff for deliveries" onClick={() => setActiveView('salesmen')} />
              <StatCard title="Managed Shops" value={stats.shops} icon={ShoppingCart} description="Shops receiving orders" onClick={() => setActiveView('shops')} />
              <StatCard title="Available Stores" value={stats.stores} icon={Landmark} description="Warehouses / Storage units" onClick={() => setActiveView('stores')} />
              <StatCard title="Defined Areas" value={stats.areas} icon={MapPin} description="Configured delivery zones" onClick={() => setActiveView('areas')} />
              <StatCard title="Today's Orders" value={stats.ordersToday} icon={ShoppingBag} description="Orders created today" onClick={() => setActiveView('orders')} />
              <StatCard title="Sales This Month" value={`Rs. ${stats.totalSalesMonth.toFixed(2)}`} icon={DollarSign} description="Total sales value this month" onClick={() => setActiveView('reports')} />
              <StatCard title="Total Assignments" value={stats.pendingAssignments} icon={Route} description="Overall route assignments" onClick={() => setActiveView('assignments')} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
