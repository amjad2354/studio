
"use client";
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Users, Package, ShoppingCart, Landmark, Activity, DollarSign, Loader2, Route, Truck as TruckIcon, MapPin } from 'lucide-react';
import { collection, getCountFromServer, query, where, Timestamp, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

interface OverviewStats {
  products: number;
  orderBookers: number;
  shops: number;
  stores: number;
  areas: number;
  deliveriesToday: number;
  totalSalesMonth: number; 
  pendingAssignments: number;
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
    orderBookers: 0,
    shops: 0,
    stores: 0,
    areas: 0,
    deliveriesToday: 0,
    totalSalesMonth: 0,
    pendingAssignments: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const fetchStats = async () => {
      setIsLoading(true);
      try {
        const productsSnap = await getCountFromServer(collection(db, "products"));
        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnap = await getCountFromServer(orderBookersQuery);
        const shopsSnap = await getCountFromServer(collection(db, "shops"));
        const storesSnap = await getCountFromServer(collection(db, "stores"));
        const areasSnap = await getCountFromServer(collection(db, "areas"));

        // Deliveries today
        const today = new Date();
        today.setHours(0,0,0,0);
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        
        const deliveriesTodayQuery = query(collection(db, "deliveries"), 
            where("date", ">=", today.toISOString()), 
            where("date", "<", tomorrow.toISOString())
        );
        const deliveriesTodaySnap = await getCountFromServer(deliveriesTodayQuery);

        // Total Sales This Month
        const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        const firstDayOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);

        const deliveriesMonthQuery = query(collection(db, "deliveries"),
            where("date", ">=", firstDayOfMonth.toISOString()),
            where("date", "<", firstDayOfNextMonth.toISOString())
        );
        const deliveriesMonthSnap = await getDocs(deliveriesMonthQuery);
        let currentMonthSales = 0;
        deliveriesMonthSnap.forEach(doc => {
            currentMonthSales += doc.data().totalAmount || 0;
        });

        // Pending assignments (this is a simplified example, real logic might be more complex)
        // For demo: count assignments for today or future where order booker might not have acknowledged etc.
        // Or count order bookers not assigned to any area for today (more complex)
        // For now, just count total assignments for simplicity as "pending work".
        const assignmentsSnap = await getCountFromServer(collection(db, "assignments"));

        setStats({
          products: productsSnap.data().count,
          orderBookers: orderBookersSnap.data().count,
          shops: shopsSnap.data().count,
          stores: storesSnap.data().count,
          areas: areasSnap.data().count,
          deliveriesToday: deliveriesTodaySnap.data().count,
          totalSalesMonth: currentMonthSales,
          pendingAssignments: assignmentsSnap.data().count, 
        });
      } catch (error) {
        console.error("Error fetching admin overview stats:", error);
        toast({ title: "Error", description: "Could not fetch overview statistics.", variant: "destructive" });
      }
      setIsLoading(false);
    };

    fetchStats();
  }, [toast]);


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
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Products" value={stats.products} icon={Package} description="Number of unique products" onClick={() => setActiveView('products')} />
            <StatCard title="Registered Order Bookers" value={stats.orderBookers} icon={Users} description="Total order booker accounts" onClick={() => setActiveView('orderBookers')} />
            <StatCard title="Managed Shops" value={stats.shops} icon={ShoppingCart} description="Shops receiving deliveries" onClick={() => setActiveView('shops')} />
            <StatCard title="Available Stores" value={stats.stores} icon={Landmark} description="Warehouses / Storage units" onClick={() => setActiveView('stores')} />
            <StatCard title="Defined Areas" value={stats.areas} icon={MapPin} description="Configured delivery zones" onClick={() => setActiveView('areas')} />
            <StatCard title="Today's Deliveries" value={stats.deliveriesToday} icon={TruckIcon} description="Deliveries scheduled/made today" onClick={() => setActiveView('deliveries')} />
             <StatCard title="Sales This Month" value={`Rs. ${stats.totalSalesMonth.toFixed(2)}`} icon={DollarSign} description="Total sales value this month" onClick={() => setActiveView('reports')} />
            <StatCard title="Total Assignments" value={stats.pendingAssignments} icon={Route} description="Overall route assignments" onClick={() => setActiveView('assignments')} />
          </div>
          
          {/* Additional illustrative sections can be added here if needed */}
          </>
        )}
      </CardContent>
    </Card>
  );
}
