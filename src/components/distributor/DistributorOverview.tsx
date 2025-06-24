
"use client";
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart, Truck, BarChart3, UserCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';


interface OrderBookerOverviewProps {
  setActiveView: (view: string) => void;
}

interface OverviewStats {
  myShopsCount: number;
  deliveriesToday: number;
  totalOutstanding: number;
}

const StatCard = ({ title, value, icon: Icon, description, onClick }: { title: string; value: string | number; icon: React.ElementType; description?: string, onClick?: () => void }) => (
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

export default function OrderBookerOverview({ setActiveView }: OrderBookerOverviewProps) {
  const { currentUser } = useAuth();
  const [stats, setStats] = useState<OverviewStats>({
    myShopsCount: 0,
    deliveriesToday: 0,
    totalOutstanding: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    if (!currentUser) return;

    const fetchStats = async () => {
      setIsLoading(true);
      try {
        // My Shops Count & Total Outstanding
        const shopsQuery = query(collection(db, "shops"), where("orderBookerId", "==", currentUser.uid));
        const shopsSnap = await getDocs(shopsQuery);
        let outstandingSum = 0;
        shopsSnap.forEach(doc => {
            outstandingSum += doc.data().outstandingAmount || 0;
        });
        
        // Deliveries Today
        const today = new Date();
        today.setHours(0,0,0,0);
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);

        // Fetch all deliveries for the order booker and filter client-side to avoid composite index requirement
        const allMyDeliveriesQuery = query(collection(db, "deliveries"), where("orderBookerId", "==", currentUser.uid));
        const allMyDeliveriesSnap = await getDocs(allMyDeliveriesQuery);

        const deliveriesTodayCount = allMyDeliveriesSnap.docs.filter(doc => {
          const deliveryDate = new Date(doc.data().date);
          return deliveryDate >= today && deliveryDate < tomorrow;
        }).length;

        setStats({
          myShopsCount: shopsSnap.size,
          totalOutstanding: outstandingSum,
          deliveriesToday: deliveriesTodayCount,
        });

      } catch (error) {
        console.error("Error fetching order booker overview stats:", error);
        toast({ title: "Error", description: "Could not fetch your dashboard statistics.", variant: "destructive" });
      }
      setIsLoading(false);
    };

    fetchStats();
  }, [currentUser, toast]);


  return (
    <Card className="shadow-xl">
      <CardHeader>
        <CardTitle className="text-3xl font-headline flex items-center">
          <UserCircle className="mr-3 h-8 w-8 text-primary" /> Welcome, {currentUser?.displayName || 'Order Booker'}!
        </CardTitle>
        <CardDescription>Your personal dashboard for managing deliveries and shops.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
           <div className="flex items-center justify-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="ml-3 text-lg">Loading dashboard data...</p>
          </div>
        ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StatCard title="My Assigned Shops" value={stats.myShopsCount} icon={ShoppingCart} description="Total shops you manage" onClick={() => setActiveView('myShops')} />
            <StatCard title="Deliveries Today" value={stats.deliveriesToday} icon={Truck} description="Deliveries made today" onClick={() => setActiveView('myDeliveries')} />
            <StatCard title="Total Outstanding" value={`Rs. ${stats.totalOutstanding.toFixed(2)}`} icon={BarChart3} description="From all your shops" onClick={() => setActiveView('myShops')} />
          </div>
          <Card className="mt-6 shadow-md">
              <CardHeader>
                  <CardTitle className="text-xl font-headline">Quick Actions</CardTitle>
                   <CardDescription>Common tasks at your fingertips.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-4">
                  <Button onClick={() => setActiveView('delivery')} className="bg-primary hover:bg-primary/90">
                      Record New Delivery
                  </Button>
                   <Button onClick={() => setActiveView('myShops')} className="bg-accent hover:bg-accent/90">
                      View My Shops
                  </Button>
                   <Button onClick={() => setActiveView('myDeliveries')} className="bg-secondary text-secondary-foreground hover:bg-secondary/80">
                      Check Delivery Log
                  </Button>
              </CardContent>
          </Card>
        </>
        )}
      </CardContent>
    </Card>
  );
}
