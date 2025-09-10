
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Truck, Loader2, Download, Calendar as CalendarIcon, User, Archive } from 'lucide-react';
import type { Order, Product } from '@/types';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useAuth } from '@/hooks/useAuth';

export default function LoadPassReportTab() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const [date, setDate] = useState<DateRange | undefined>({ from: startOfDay(new Date()), to: endOfDay(new Date()) });

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [ordersSnapshot, productsSnapshot] = await Promise.all([
          getDocs(query(collection(db, "orders"), orderBy("date", "desc"))),
          getDocs(collection(db, "products"))
        ]);
        setOrders(ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        setProducts(productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch report data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const orderDate = new Date(order.date);
      if (date?.from && date?.to) {
        return isWithinInterval(orderDate, { start: startOfDay(date.from), end: endOfDay(date.to) });
      }
      return true;
    });
  }, [orders, date]);

  const getLoadForOrder = useCallback((order: Order) => {
    return order.items.reduce((totalCartons, item) => {
      if (item.pricingUnit === 'carton') {
        return totalCartons + item.quantity;
      }
      // For pieces, we need product info
      const product = products.find(p => p.id === item.productId);
      if (product && product.piecesPerCarton > 0) {
        return totalCartons + (item.quantity / product.piecesPerCarton);
      }
      return totalCartons; // Don't count pieces if product info is missing
    }, 0);
  }, [products]);

  const loadByOrderBooker = useMemo(() => {
    const orderBookerLoad: Record<string, { load: number, name: string }> = {};
    filteredOrders.forEach(order => {
      const bookerId = order.tsoId;
      if (!orderBookerLoad[bookerId]) {
        orderBookerLoad[bookerId] = { load: 0, name: order.tsoName || 'Unknown' };
      }
      orderBookerLoad[bookerId].load += getLoadForOrder(order);
    });
    return Object.values(orderBookerLoad).sort((a, b) => b.load - a.load);
  }, [filteredOrders, getLoadForOrder]);

  const totalLoad = useMemo(() => {
    return loadByOrderBooker.reduce((sum, orderBooker) => sum + orderBooker.load, 0);
  }, [loadByOrderBooker]);

  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    
    doc.setFontSize(18);
    doc.text('KM-Company', doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.text('Contact: 0341-3551934', doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });

    doc.setFontSize(12);
    doc.text('Load Pass Summary', doc.internal.pageSize.getWidth() / 2, 27, { align: 'center' });
    
    doc.setFontSize(11);
    doc.text(`Date Range: ${date?.from ? format(date.from, "PPP") : ''} - ${date?.to ? format(date.to, "PPP") : ''}`, 14, 35);
    
    (doc as any).autoTable({
        startY: 40,
        head: [['Order Booker Name', 'Total Load (Cartons)']],
        body: loadByOrderBooker.map(d => [d.name, d.load.toFixed(2)]),
        foot: [['Total', totalLoad.toFixed(2)]],
        footStyles: { fontStyle: 'bold' },
        didDrawPage: (data: any) => {
            const date = new Date();
            const footerText1 = `Generated on: ${date.toLocaleString()}`;
            const footerText2 = "This is a system-generated document.";
            const pageHeight = doc.internal.pageSize.getHeight();
            const pageWidth = doc.internal.pageSize.getWidth();
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(footerText1, data.settings.margin.left, pageHeight - 10);
            doc.text(footerText2, pageWidth / 2, pageHeight - 10, { align: 'center' });
        }
    });

    doc.save('Load_Pass_Report.pdf');
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /></div>;
  }

  return (
    <Card id="load-pass-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              <Truck className="mr-2 h-5 w-5 text-primary" /> Load Pass Summary
            </CardTitle>
            <CardDescription>Total load (in cartons) booked by order bookers.</CardDescription>
          </div>
          <Button onClick={handleDownloadPdf} size="sm" variant="outline"><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
        </div>
        <div className="pt-4 no-print">
          <Popover>
            <PopoverTrigger asChild>
              <Button id="date" variant={"outline"} className={cn("w-full md:w-auto justify-start text-left font-normal", !date && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (date.to ? `${format(date.from, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}` : format(date.from, "LLL dd, y")) : <span>Pick a date range</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} />
            </PopoverContent>
          </Popover>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="order-booker-wise">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="order-booker-wise">Order Booker Wise Load</TabsTrigger>
                <TabsTrigger value="total-load">Total Load</TabsTrigger>
            </TabsList>
            <TabsContent value="order-booker-wise" className="mt-4">
                 <div className="overflow-x-auto">
                    <Table>
                        <TableHeader><TableRow><TableHead>Order Booker Name</TableHead><TableHead className="text-right">Total Load (Cartons)</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {loadByOrderBooker.length === 0 ? (
                                <TableRow><TableCell colSpan={2} className="text-center h-24">No load data found for this period.</TableCell></TableRow>
                            ) : (
                                loadByOrderBooker.map(orderBooker => (
                                    <TableRow key={orderBooker.name}>
                                        <TableCell className="font-medium">{orderBooker.name}</TableCell>
                                        <TableCell className="text-right">{orderBooker.load.toFixed(2)}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </TabsContent>
            <TabsContent value="total-load" className="mt-4">
                <Card className="bg-muted/50 text-center">
                    <CardHeader>
                        <CardTitle className="text-base font-medium flex items-center justify-center"><Archive className="mr-2"/>Total Load for Selected Period</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-4xl font-bold text-primary">{totalLoad.toFixed(2)}</p>
                        <p className="text-muted-foreground">Cartons</p>
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
