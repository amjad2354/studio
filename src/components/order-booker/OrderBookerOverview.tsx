
"use client";
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart, Package, Loader2, FileText, PlusCircle, TrendingUp, Archive, BarChart, Inbox, BookCopy, Calendar } from 'lucide-react';
import { collection, query, where, getCountFromServer, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import type { Order, Product } from '@/types';
import { format, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from 'react-day-picker';

const StatCard = ({ title, value, icon: Icon, description, onClick, cta }: { title: string; value: React.ReactNode; icon: React.ElementType; description?: string; onClick?: () => void; cta?: string; }) => (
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

const MiniStat = ({ title, value, icon: Icon }: { title: string, value: string | number, icon: React.ElementType}) => (
  <div className="flex items-center gap-4 rounded-lg bg-background p-3">
    <Icon className="h-8 w-8 text-primary" />
    <div>
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  </div>
);


export default function OrderBookerOverview({ setActiveView }: { setActiveView: (view: string) => void; }) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [stats, setStats] = useState({ ordersToday: 0, shopsCreated: 0 });
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfDay(new Date()), to: endOfDay(new Date()) });

  const fetchOverviewData = useCallback(async () => {
    if (!currentUser?.uid) return;
    setIsLoading(true);

    try {
        const ordersQuery = query(collection(db, "orders"), where("orderBookerId", "==", currentUser.uid));
        const shopsCreatedQuery = query(collection(db, "shops"), where("orderBookerId", "==", currentUser.uid));
        
        const [ordersSnap, shopsCountSnap, productsSnap] = await Promise.all([
            getDocs(ordersQuery),
            getCountFromServer(shopsCreatedQuery),
            getDocs(query(collection(db, "products"), where("assignedStoreId", "==", currentUser.assignedStoreId)))
        ]);
        
        const fetchedOrders = ordersSnap.docs.map(doc => ({id: doc.id, ...doc.data()} as Order));
        fetchedOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setAllOrders(fetchedOrders);
        setAllProducts(productsSnap.docs.map(p => ({id: p.id, ...p.data()} as Product)));

        const todayStart = startOfDay(new Date());
        const todayEnd = endOfDay(new Date());
        const ordersToday = fetchedOrders.filter(order => {
            const orderDate = new Date(order.date);
            return isWithinInterval(orderDate, { start: todayStart, end: todayEnd });
        });
        
        setStats({
            ordersToday: ordersToday.length,
            shopsCreated: shopsCountSnap.data().count,
        });

    } catch (error) {
        console.error("Error fetching overview:", error);
        toast({ title: "Error", description: "Could not fetch dashboard data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchOverviewData();
  }, [fetchOverviewData]);
  
  const performanceData = useMemo(() => {
    if (!dateRange?.from) {
      return { totalOrders: 0, totalItemsBooked: 0, totalLoadInBoxes: 0, totalLoadInPieces: 0, totalBillingAmount: 0 };
    }
    
    const filtered = allOrders.filter(o => {
        const orderDate = new Date(o.date);
        return isWithinInterval(orderDate, { start: startOfDay(dateRange.from!), end: endOfDay(dateRange.to || dateRange.from!) });
    });

    let totalItemsBooked = 0;
    let totalLoadInBoxes = 0;
    let totalLoadInPieces = 0;

    filtered.forEach(order => {
      order.items.forEach(item => {
        const product = allProducts.find(p => p.id === item.productId);
        if(product && product.piecesPerBox > 0){
          const totalPiecesForItem = (item.boxQuantity || 0) * product.piecesPerBox + (item.pieceQuantity || 0);
          totalItemsBooked += totalPiecesForItem;
          totalLoadInBoxes += Math.floor(totalPiecesForItem / product.piecesPerBox);
          totalLoadInPieces += totalPiecesForItem % product.piecesPerBox;
        }
      });
    });

    // Handle pieces overflow
    if (allProducts.length > 0 && totalLoadInPieces > 0) {
        const avgPiecesPerBox = allProducts.reduce((sum, p) => sum + p.piecesPerBox, 0) / allProducts.length || 12;
        totalLoadInBoxes += Math.floor(totalLoadInPieces / avgPiecesPerBox);
        totalLoadInPieces %= avgPiecesPerBox;
    }

    return {
      totalOrders: filtered.length,
      totalItemsBooked,
      totalLoadInBoxes,
      totalLoadInPieces,
      totalBillingAmount: filtered.reduce((sum, o) => sum + o.totalAmount, 0),
    };
  }, [dateRange, allOrders, allProducts]);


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
        </Card>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StatCard title="Create an Order" value={<PlusCircle className="h-8 w-8 text-accent"/>} icon={PlusCircle} description="Start a new order for a shop." onClick={() => setActiveView('new-order')} cta="Create Order"/>
            <StatCard title="Orders Placed Today" value={stats.ordersToday} icon={ShoppingCart} description="Total orders you've created today." onClick={() => setActiveView('my-orders')} cta="View My Orders"/>
            <StatCard title="My Shops" value={stats.shopsCreated} icon={Package} description="Total shops you have added." onClick={() => setActiveView('my-shops')} cta="View My Shops"/>
        </div>
        
         <Card>
          <CardHeader>
            <CardTitle className="text-xl font-headline flex items-center">
              <TrendingUp className="mr-2 h-5 w-5 text-primary" /> My Performance Summary
            </CardTitle>
            <CardDescription>Analyze your performance over different time periods.</CardDescription>
            <div className="pt-4 max-w-md">
                <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} defaultFilterType="day" />
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MiniStat title="Total Orders" value={performanceData.totalOrders} icon={BookCopy} />
            <MiniStat title="Total Items Booked" value={`${performanceData.totalItemsBooked} pcs`} icon={Inbox} />
            <MiniStat title="Total Load" value={`${performanceData.totalLoadInBoxes} B, ${performanceData.totalLoadInPieces} P`} icon={Archive} />
            <MiniStat title="Total Billing" value={`Rs. ${performanceData.totalBillingAmount.toFixed(2)}`} icon={BarChart} />
          </CardContent>
        </Card>


        <Card>
            <CardHeader>
                <CardTitle className="flex items-center"><FileText className="mr-2"/> Your 5 Most Recent Orders</CardTitle>
            </CardHeader>
            <CardContent>
                {allOrders.length > 0 ? (
                    <ul className="space-y-2">
                        {allOrders.slice(0, 5).map(order => (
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

    