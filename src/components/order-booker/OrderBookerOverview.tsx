
"use client";
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart, Package, Loader2, FileText, PlusCircle, TrendingUp, Archive, BarChart, Inbox, BookCopy, Calendar } from 'lucide-react';
import { collection, query, where, getCountFromServer, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import type { Order, Product, UserProfile } from '@/types';
import { format, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from 'react-day-picker';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface PerformanceData {
    bookerId: string;
    bookerName: string;
    totalOrders: number;
    totalItemsBooked: number;
    totalLoadInBoxes: number; 
    totalLoadInBoxesInteger: number;
    totalLoadInPieces: number; 
    totalBillingAmount: number;
    productLoads: Record<string, { totalPieces: number }>;
}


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
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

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
  
  const filteredOrders = useMemo(() => {
    if (!dateRange?.from) return [];
    
    return allOrders.filter(o => {
        const orderDate = new Date(o.date);
        return isWithinInterval(orderDate, { start: startOfDay(dateRange.from!), end: endOfDay(dateRange.to || dateRange.from!) });
    });
  }, [dateRange, allOrders]);

  const performanceData: PerformanceData | null = useMemo(() => {
    if (!currentUser || filteredOrders.length === 0 || allProducts.length === 0) return null;

    const perf: PerformanceData = {
        bookerId: currentUser.uid,
        bookerName: currentUser.displayName || 'Me',
        totalOrders: filteredOrders.length,
        totalBillingAmount: filteredOrders.reduce((sum, o) => sum + o.totalAmount, 0),
        totalItemsBooked: 0,
        totalLoadInBoxes: 0,
        totalLoadInBoxesInteger: 0,
        totalLoadInPieces: 0,
        productLoads: {},
    };
    
    const productTotals = new Map<string, number>();
    
    filteredOrders.forEach(order => {
        order.items.forEach(item => {
            const product = allProducts.find(p => p.id === item.productId);
            if (product && product.piecesPerBox > 0) {
                const totalPiecesForItem = (Number(item.boxQuantity) || 0) * product.piecesPerBox + (Number(item.pieceQuantity) || 0);
                perf.totalItemsBooked += totalPiecesForItem;
                const currentPieces = productTotals.get(item.productId) || 0;
                productTotals.set(item.productId, currentPieces + totalPiecesForItem);
            }
        });
    });
    
    productTotals.forEach((totalPieces, productId) => {
        const product = allProducts.find(p => p.id === productId);
        if (product && product.piecesPerBox > 0) {
            perf.productLoads[productId] = { totalPieces: totalPieces };
            perf.totalLoadInBoxes += totalPieces / product.piecesPerBox;
            perf.totalLoadInBoxesInteger += Math.floor(totalPieces / product.piecesPerBox);
            perf.totalLoadInPieces += totalPieces % product.piecesPerBox;
        }
    });

    return perf;
  }, [currentUser, filteredOrders, allProducts]);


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
            <CardDescription>Analyze your performance over different time periods. Click the row to see a product-wise breakdown.</CardDescription>
            <div className="pt-4 max-w-md">
                <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} defaultFilterType="day" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
                <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
            ) : !performanceData ? (
                <div className="text-center py-8 text-muted-foreground">
                    <Inbox size={48} className="mx-auto mb-2" />
                    <p>No performance data available for the selected period.</p>
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead>Total Orders</TableHead>
                            <TableHead className="text-right">Total Items (Pcs)</TableHead>
                            <TableHead className="text-right">Product-wise Load</TableHead>
                            <TableHead className="text-right">Total Load (Boxes)</TableHead>
                            <TableHead className="text-right">Total Billing (Rs.)</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        <React.Fragment>
                            <TableRow onClick={() => setExpandedRow(expandedRow === performanceData.bookerId ? null : performanceData.bookerId)} className="cursor-pointer hover:bg-muted/50">
                                <TableCell className="font-medium">{performanceData.totalOrders}</TableCell>
                                <TableCell className="text-right">{performanceData.totalItemsBooked}</TableCell>
                                <TableCell className="text-right font-medium">{`${performanceData.totalLoadInBoxesInteger} B, ${performanceData.totalLoadInPieces} P`}</TableCell>
                                <TableCell className="text-right">{performanceData.totalLoadInBoxes.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-semibold">{performanceData.totalBillingAmount.toFixed(2)}</TableCell>
                            </TableRow>
                            {expandedRow === performanceData.bookerId && (
                            <TableRow className="bg-muted/20 hover:bg-muted/30">
                                <TableCell colSpan={5} className="p-0">
                                <div className="p-4">
                                    <h4 className="font-semibold mb-2 ml-2 text-primary">Your Product-wise Load</h4>
                                    <div className="rounded-md border bg-background">
                                    <Table>
                                        <TableHeader>
                                        <TableRow>
                                            <TableHead>Product</TableHead>
                                            <TableHead className="text-right">Boxes</TableHead>
                                            <TableHead className="text-right">Pieces</TableHead>
                                        </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                        {Object.entries(performanceData.productLoads).length > 0 ? (
                                            Object.entries(performanceData.productLoads).sort(([pIdA], [pIdB]) => {
                                            const productA = allProducts.find(p => p.id === pIdA)?.name || '';
                                            const productB = allProducts.find(p => p.id === pIdB)?.name || '';
                                            return productA.localeCompare(productB);
                                            }).map(([productId, loadData]) => {
                                            const product = allProducts.find(p => p.id === productId);
                                            if (!product || !product.piecesPerBox) return null;
                                            const boxes = Math.floor(loadData.totalPieces / product.piecesPerBox);
                                            const pieces = loadData.totalPieces % product.piecesPerBox;
                                            return (
                                                <TableRow key={productId} className="border-none">
                                                <TableCell>{product.name}</TableCell>
                                                <TableCell className="text-right">{boxes}</TableCell>
                                                <TableCell className="text-right">{pieces}</TableCell>
                                                </TableRow>
                                            );
                                            })
                                        ) : (
                                            <TableRow><TableCell colSpan={3} className="text-center h-16">No load data to display.</TableCell></TableRow>
                                        )}
                                        </TableBody>
                                    </Table>
                                    </div>
                                </div>
                                </TableCell>
                            </TableRow>
                            )}
                        </React.Fragment>
                        </TableBody>
                    </Table>
                </div>
            )}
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
