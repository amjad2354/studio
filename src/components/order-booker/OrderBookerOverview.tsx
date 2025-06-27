
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart, Route, CalendarCheck, Package, Loader2, FileText, PlusCircle } from 'lucide-react';
import { collection, query, where, getCountFromServer, getDocs, limit, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import type { Order, Shop, DailyAssignment } from '@/types';
import { format, startOfDay, endOfDay } from 'date-fns';

const StatCard = ({ title, value, icon: Icon, description, onClick, cta }: { title: string; value: string | number; icon: React.ElementType; description?: string; onClick?: () => void; cta?: string; }) => (
  <Card className="shadow-md hover:shadow-lg transition-shadow cursor-pointer flex flex-col" onClick={onClick}>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardHeader>
    <CardContent className="flex-grow">
      <div className="text-2xl font-bold">{value}</div>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </CardContent>
    {cta && (
        <CardContent className="pt-0">
            <p className="text-sm font-semibold text-primary">{cta} &rarr;</p>
        </CardContent>
    )}
  </Card>
);

export default function OrderBookerOverview({ setActiveView }: { setActiveView: (view: string) => void; }) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [stats, setStats] = useState({ ordersToday: 0, shopsCreated: 0 });
  const [assignment, setAssignment] = useState<DailyAssignment | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchOverviewData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);

    try {
        const todayStart = startOfDay(new Date()).toISOString();
        const todayEnd = endOfDay(new Date()).toISOString();

        // Fetch today's assignment
        const assignmentQuery = query(
            collection(db, "assignments"),
            where("orderBookerId", "==", currentUser.uid),
            where("date", ">=", todayStart),
            where("date", "<=", todayEnd),
            limit(1)
        );
        const assignmentSnap = await getDocs(assignmentQuery);
        const currentAssignment = assignmentSnap.empty ? null : {id: assignmentSnap.docs[0].id, ...assignmentSnap.docs[0].data()} as DailyAssignment;
        setAssignment(currentAssignment);

        // Fetch stats
        const ordersTodayQuery = query(
            collection(db, "orders"),
            where("orderBookerId", "==", currentUser.uid),
            where("date", ">=", todayStart),
            where("date", "<=", todayEnd)
        );
        const shopsCreatedQuery = query(
            collection(db, "shops"),
            where("orderBookerId", "==", currentUser.uid)
        );
        const recentOrdersQuery = query(
            collection(db, 'orders'),
            where("orderBookerId", '==', currentUser.uid),
            orderBy('date', 'desc'),
            limit(5)
        );

        const [ordersCountSnap, shopsCountSnap, recentOrdersSnap] = await Promise.all([
            getCountFromServer(ordersTodayQuery),
            getCountFromServer(shopsCreatedQuery),
            getDocs(recentOrdersQuery)
        ]);

        setStats({
            ordersToday: ordersCountSnap.data().count,
            shopsCreated: shopsCountSnap.data().count,
        });
        setRecentOrders(recentOrdersSnap.docs.map(d => d.data() as Order));

    } catch (error) {
        console.error("Error fetching overview:", error);
        toast({ title: "Error", description: "Could not fetch dashboard data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchOverviewData();
  }, [fetchOverviewData]);

  if (isLoading) {
    return (
        <div className="flex items-center justify-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="ml-3 text-lg">Loading dashboard...</p>
        </div>
    );
  }

  return (
    <div className="space-y-6">
        <Card className="shadow-xl bg-gradient-to-r from-primary/10 to-background">
            <CardHeader>
                <CardTitle className="text-3xl font-headline">Welcome, {currentUser?.displayName}!</CardTitle>
                <CardDescription>Here's a quick look at your activity for today, {format(new Date(), 'PPP')}.</CardDescription>
            </CardHeader>
            {assignment && (
                 <CardContent>
                    <div className="p-4 bg-green-100 dark:bg-green-900/30 rounded-lg border border-green-300 dark:border-green-700">
                        <h3 className="font-semibold text-lg text-green-800 dark:text-green-200 flex items-center"><CalendarCheck className="mr-2 h-5 w-5"/> Today's Assignment</h3>
                        <p className="text-green-700 dark:text-green-300">
                            You are assigned to <strong className="font-bold">{assignment.areaName}</strong>, taking stock from the <strong className="font-bold">{assignment.storeName}</strong> store.
                        </p>
                    </div>
                </CardContent>
            )}
        </Card>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Create an Order" value={<PlusCircle className="h-8 w-8 text-accent"/>} description="Start a new order for a shop." onClick={() => setActiveView('new-order')} cta="Create Order"/>
            <StatCard title="Orders Placed Today" value={stats.ordersToday} icon={ShoppingCart} description="Total orders you've created today." onClick={() => setActiveView('my-orders')} cta="View My Orders"/>
            <StatCard title="My Shops" value={stats.shopsCreated} icon={Package} description="Total shops you have added." onClick={() => setActiveView('my-shops')} cta="View My Shops"/>
            <StatCard title="My Assignments" value={<Route className="h-8 w-8"/>} description="View your assigned routes." onClick={() => setActiveView('my-assignments')} cta="View Assignments"/>
        </div>

        <Card>
            <CardHeader>
                <CardTitle className="flex items-center"><FileText className="mr-2"/> Your Recent Orders</CardTitle>
            </CardHeader>
            <CardContent>
                {recentOrders.length > 0 ? (
                    <ul className="space-y-2">
                        {recentOrders.map(order => (
                            <li key={order.id} className="flex justify-between items-center p-2 rounded-md hover:bg-muted">
                                <div>
                                    <p className="font-semibold">{order.shopName}</p>
                                    <p className="text-sm text-muted-foreground">Order ID: {order.orderId}</p>
                                </div>
                                <div className="text-right">
                                    <p className="font-bold">Rs. {order.totalAmount.toFixed(2)}</p>
                                    <p className="text-sm text-muted-foreground">{new Date(order.date).toLocaleTimeString()}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-center text-muted-foreground py-4">You haven't placed any orders recently.</p>
                )}
            </CardContent>
        </Card>

    </div>
  )
}
