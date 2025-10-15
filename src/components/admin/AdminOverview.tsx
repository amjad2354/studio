
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Users, Package, ShoppingCart, Landmark, Activity, DollarSign, Loader2, Route, MapPin, ShoppingBag, UserSquare, UserCheck, HelpCircle, CreditCard, ArrowLeftRight, TrendingUp, FileText, Building2, BarChart3, Star, Target } from 'lucide-react';
import { collection, getCountFromServer, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { PendingSignup, Store } from '@/types';
import PendingApprovals from './PendingApprovals';
import { useAuth } from '@/hooks/useAuth';
import { ColoredIcon } from '@/components/shared/ColoredIcon';
import { cn } from '@/lib/utils';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, ResponsiveContainer } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { format, subMonths, startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';

interface OverviewStats {
  companies: number;
  products: number;
  deliveryMen: number;
  tsos: number;
  sds: number;
  stores: number;
  areas: number;
  ordersToday: number;
  totalSalesMonth: number; 
  pendingAssignments: number;
}

interface MonthlySales {
  month: string;
  total: number;
}

interface AdminOverviewProps {
  setActiveView: (view: string) => void;
}

const StatCard = ({ title, value, icon, description, onClick, color }: { title: string; value?: string | number | React.ReactNode; icon: React.ElementType; description?: string; onClick?: () => void; color: string; }) => {
    
    const colorClasses: Record<string, string> = {
        amber: 'bg-[#ffc107]/40 border-[#ffc107]/50',
        teal: 'bg-[#20c997]/40 border-[#20c997]/50',
        orange: 'bg-[#fd7e14]/40 border-[#fd7e14]/50',
        rose: 'bg-[#f783ac]/40 border-[#f783ac]/50',
        lime: 'bg-[#a7c74f]/40 border-[#a7c74f]/50',
        mauve: 'bg-[#d0bfff]/40 border-[#d0bfff]/50',
        brown: 'bg-[#a56531]/40 border-[#a56531]/50',
        gold: 'bg-[#ffaa33]/40 border-[#ffaa33]/50',
        'dark-green': 'bg-[#00796b]/40 border-[#00796b]/50',
        magenta: 'bg-[#ff007f]/40 border-[#ff007f]/50',
        'royal-blue': 'bg-[#4169e1]/40 border-[#4169e1]/50',
        cyan: 'bg-[#00bcd4]/40 border-[#00bcd4]/50',
        purple: 'bg-[#9c27b0]/40 border-[#9c27b0]/50',
    };

    return (
        <Card 
            className={cn(
                "shadow-neumorphic-out hover:shadow-lg transition-shadow cursor-pointer",
                colorClasses[color] || 'bg-card'
            )} 
            onClick={onClick}
        >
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

export default function AdminOverview({ setActiveView }: AdminOverviewProps) {
  const [stats, setStats] = useState<OverviewStats>({
    companies: 0,
    products: 0,
    deliveryMen: 0,
    tsos: 0,
    sds: 0,
    stores: 0,
    areas: 0,
    ordersToday: 0,
    totalSalesMonth: 0,
    pendingAssignments: 0,
  });
  const [pendingSignups, setPendingSignups] = useState<PendingSignup[]>([]);
  const [monthlySalesData, setMonthlySalesData] = useState<MonthlySales[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const fetchStats = useCallback(async () => {
    if (!currentUser) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const companiesSnapPromise = getCountFromServer(collection(db, "companies"));
      const productsSnapPromise = getCountFromServer(collection(db, "products"));
      const deliveryMenSnapPromise = getCountFromServer(collection(db, "deliveryMen"));
      const tsosSnapPromise = getCountFromServer(query(collection(db, "users"), where("role", "==", "tso")));
      const sdsSnapPromise = getCountFromServer(collection(db, "sds"));
      const storesSnapPromise = getDocs(collection(db, "stores"));
      const areasSnapPromise = getCountFromServer(collection(db, "areas"));
      const assignmentsSnapPromise = getCountFromServer(collection(db, "deliveryManAssignments"));
      
      const pendingSignupsQuery = query(collection(db, "pendingSignups"), where("status", "==", "pending"));
      const pendingSignupsSnapPromise = getDocs(pendingSignupsQuery);

      const today = new Date();
      const sixMonthsAgo = startOfMonth(subMonths(today, 5));

      const ordersQuery = query(collection(db, "orders"),
          where("date", ">=", sixMonthsAgo.toISOString())
      );
      const ordersSnapPromise = getDocs(ordersQuery);

      const [
        companiesCount, productsCount, deliveryMenCount, tsosCount, sdsCount, storesSnap, areasCount, 
        assignmentsCount, pendingSignupsSnap, ordersSnap
      ] = await Promise.all([
        companiesSnapPromise, productsSnapPromise, deliveryMenSnapPromise, tsosSnapPromise, sdsSnapPromise, storesSnapPromise, areasSnapPromise,
        assignmentsSnapPromise, pendingSignupsSnapPromise, ordersSnapPromise
      ]);

      const salesByMonth: Record<string, number> = {};
      for (let i = 0; i < 6; i++) {
          const month = format(subMonths(today, i), 'MMM yyyy');
          salesByMonth[month] = 0;
      }

      let currentMonthSales = 0;
      let ordersTodayCount = 0;
      const todayStart = startOfMonth(today);
      const todayEnd = endOfMonth(today);

      ordersSnap.forEach(doc => {
          const orderData = doc.data();
          const orderDate = new Date(orderData.date);
          const month = format(orderDate, 'MMM yyyy');
          if (salesByMonth.hasOwnProperty(month)) {
              salesByMonth[month] += orderData.totalAmount || 0;
          }
          if (orderDate >= todayStart && orderDate <= todayEnd) {
             currentMonthSales += orderData.totalAmount || 0;
          }
          if (orderDate >= startOfDay(today) && orderDate <= endOfDay(today)) {
             ordersTodayCount++;
          }
      });
      
      setMonthlySalesData(Object.entries(salesByMonth).map(([month, total]) => ({ month, total })).reverse());
      setPendingSignups(pendingSignupsSnap.docs.map(d => ({ id: d.id, ...d.data() } as PendingSignup)));

      setStats({
        companies: companiesCount.data().count,
        products: productsCount.data().count,
        deliveryMen: deliveryMenCount.data().count,
        tsos: tsosCount.data().count,
        sds: sdsCount.data().count,
        stores: storesSnap.size,
        areas: areasCount.data().count,
        ordersToday: ordersTodayCount,
        totalSalesMonth: currentMonthSales,
        pendingAssignments: assignmentsCount.data().count, 
      });

    } catch (error: any) {
      console.error("Error fetching admin overview stats:", error);
      toast({ title: "Error", description: "Could not fetch overview statistics.", variant: "destructive" });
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
          <h1 className="text-2xl font-bold">Admin Dashboard Overview</h1>
          <p className="text-muted-foreground">A quick glance at your KM Company operations.</p>
        </div>
      </div>

      <div className="space-y-6">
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
                onAction={fetchStats}
              />
            )}

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <StatCard title="KM Insights" value={""} icon={Star} color="amber" description="Financial & Operational Overview" onClick={() => setActiveView('km-insights')} />
              <StatCard title="Total Companies" value={stats.companies} icon={Building2} color="teal" description="Partner companies" onClick={() => setActiveView('companies')} />
              <StatCard title="Total Products" value={stats.products} icon={Package} color="orange" description="Number of unique products" onClick={() => setActiveView('products')} />
              <StatCard title="Total Delivery Men" value={stats.deliveryMen} icon={UserSquare} color="rose" description="Field staff for deliveries" onClick={() => setActiveView('delivery-men')} />
              <StatCard title="Total KPOs" value={stats.tsos} icon={UserCheck} color="lime" description="Staff who take orders" onClick={() => setActiveView('user-accounts')} />
              <StatCard title="Managed SDs" value={stats.sds} icon={ShoppingCart} color="mauve" description="Sub-Distributors receiving orders" onClick={() => setActiveView('sds')} />
              <StatCard title="Available Stores" value={stats.stores} icon={Landmark} color="brown" description="Warehouses / Storage units" onClick={() => setActiveView('stores')} />
              <StatCard title="Location Hierarchy" value={stats.areas} icon={Target} color="gold" description="Regions, Zones, Areas, etc." onClick={() => setActiveView('targets')} />
              <StatCard title="Daily Assignments" value={stats.pendingAssignments} icon={Route} color="dark-green" description="Daily route assignments" onClick={() => setActiveView('assignments')} />
              <StatCard title="All Orders Log" value={stats.ordersToday} icon={ShoppingBag} color="magenta" description="Orders created today" onClick={() => setActiveView('orders')} />
              <StatCard title="Payment Management" value="" icon={CreditCard} color="royal-blue" description="Manage SD receivables" onClick={() => setActiveView('payments')} />
              <StatCard title="System Reports" value={`Rs. ${stats.totalSalesMonth.toFixed(0)}`} icon={FileText} color="cyan" description="Sales this month" onClick={() => setActiveView('reports')} />
              <StatCard title="About KM" value="" icon={HelpCircle} color="purple" description="Information about your company" onClick={() => setActiveView('about-km')} />
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center"><BarChart3 className="mr-2 h-5 w-5 text-primary"/>Monthly Sales Performance</CardTitle>
                    <CardDescription>Total sales over the last 6 months.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={{
                        sales: {
                            label: "Sales",
                            color: "hsl(var(--chart-1))",
                        },
                    }} className="h-[300px] w-full">
                        <BarChart data={monthlySalesData}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="month" tickLine={false} tickMargin={10} axisLine={false} />
                            <YAxis />
                            <ChartTooltip content={<ChartTooltipContent />} />
                            <Bar dataKey="total" fill="var(--color-sales)" radius={4} />
                        </BarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
