"use client";
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart, ShoppingBag, BarChart3, UserCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { startOfDay } from 'date-fns';


interface OrderBookerOverviewProps {
  setActiveView: (view: string) => void;
}

interface OverviewStats {
  myShopsCount: number;
  ordersToday: number;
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
    ordersToday: 0,
    totalOutstanding: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    if (!currentUser?.uid) {
      setIsLoading(false);
      return;
    };

    const fetchStats = async () => {
      setIsLoading(true);
      try {
        let shopsCount = 0;
        let outstandingSum = 0;
        
        // Fetch TODAY's assignment first.
        const todayStr = startOfDay(new Date()).toISOString();
        const assignmentsQuery = query(
            collection(db, "assignments"),
            where("orderBookerId", "==", currentUser.uid),
            where("date", "==", todayStr)
        );
        const assignmentSnap = await getDocs(assignmentsQuery);

        if (!assignmentSnap.empty) {
            const assignment = assignmentSnap.docs[0].data();
            // Now fetch shops for that daily assigned area.
            if (assignment.areaId) {
                const shopsQuery = query(collection(db, "shops"), where("areaId", "==", assignment.areaId));
                const shopsSnap = await getDocs(shopsQuery);
                shopsSnap.forEach(doc => {
                    outstandingSum += doc.data().outstandingAmount || 0;
                });
                shopsCount = shopsSnap.size;
            }
        }
        
        // Fetch all orders for the user
        const allUserOrdersQuery = query(
            collection(db, "orders"),
            where("orderBookerId", "==", currentUser.uid)
        );
        const allUserOrdersSnap = await getDocs(allUserOrdersQuery);

        // Filter for today's orders on the client
        const todayStart = startOfDay(new Date());

        const ordersTodayCount = allUserOrdersSnap.docs.filter(doc => {
            const orderDate = new Date(doc.data().date);
            // Check if orderDate is on or after the start of today
            return orderDate.getTime() >= todayStart.getTime();
        }).length;
        
        setStats({
          myShopsCount: shopsCount,
          totalOutstanding: outstandingSum,
          ordersToday: ordersTodayCount,
        });

      } catch (error: any) {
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
        <CardDescription>Your personal dashboard for managing orders and shops.</CardDescription>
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
            <StatCard title="Shops in Today's Area" value={stats.myShopsCount} icon={ShoppingCart} description="Total shops in your daily area" onClick={() => setActiveView('myAreas')} />
            <StatCard title="Orders Today" value={stats.ordersToday} icon={ShoppingBag} description="Orders created today" onClick={() => setActiveView('myOrders')} />
            <StatCard title="Outstanding in Area" value={`Rs. ${stats.totalOutstanding.toFixed(2)}`} icon={BarChart3} description="From shops in today's area" onClick={() => setActiveView('myAreas')} />
          </div>
          <Card className="mt-6 shadow-md">
              <CardHeader>
                  <CardTitle className="text-xl font-headline">Quick Actions</CardTitle>
                   <CardDescription>Common tasks at your fingertips.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-4">
                  <Button onClick={() => setActiveView('newOrder')} className="bg-primary hover:bg-primary/90">
                      Create New Order
                  </Button>
                   <Button onClick={() => setActiveView('myAreas')} className="bg-accent hover:bg-accent/90">
                      View My Areas
                  </Button>
                   <Button onClick={() => setActiveView('myOrders')} className="bg-secondary text-secondary-foreground hover:bg-secondary/80">
                      Check Order Log
                  </Button>
              </CardContent>
          </Card>
        </>
        )}
      </CardContent>
    </Card>
  );
}
