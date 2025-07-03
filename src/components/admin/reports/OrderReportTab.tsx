
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ShoppingBag, Loader2, Download, Calendar as CalendarIcon, User } from 'lucide-react';
import type { Order, UserProfile } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, isAfter, isBefore, startOfDay, endOfDay, isWithinInterval } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useAuth } from '@/hooks/useAuth';

interface OrderReportTabProps {
  storeId: string;
}

const addHeader = (doc: jsPDF, title: string) => {
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Laraib Traders', doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Contact: 0341-3551934', doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, doc.internal.pageSize.getWidth() / 2, 27, { align: 'center' });
};

const addFooter = (doc: jsPDF) => {
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const pageSize = doc.internal.pageSize;
      const pgWidth = pageSize.getWidth();
      const pgHeight = pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, pgHeight - 10);
      doc.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - 10, { align: 'right' });
    }
};

export default function OrderReportTab({ storeId }: OrderReportTabProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrderBooker, setSelectedOrderBooker] = useState('all');
  const [date, setDate] = useState<DateRange | undefined>();

  useEffect(() => {
    if (!currentUser || !storeId) return;

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const ordersQuery = query(
          collection(db, "orders"),
          where("storeId", "==", storeId)
        );
        const ordersSnapshot = await getDocs(ordersQuery);
        const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
        setOrders(fetchedOrders.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()));

        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnapshot = await getDocs(orderBookersQuery);
        setOrderBookers(orderBookersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));

      } catch (error) {
        console.error("Error fetching orders for report:", error);
        toast({ title: "Error", description: "Could not fetch report data for this store.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser, storeId]);
  
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const orderDate = new Date(order.date);
      const matchesSearch = (order.shopName || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesOrderBooker = selectedOrderBooker === 'all' || order.orderBookerId === selectedOrderBooker;
      
      const fromDate = date?.from ? startOfDay(date.from) : null;
      const toDate = date?.to ? endOfDay(date.to) : null;
      let matchesDate = true;
      if (fromDate && toDate) {
        matchesDate = isWithinInterval(orderDate, { start: fromDate, end: toDate });
      } else if (fromDate) {
        matchesDate = isAfter(orderDate, fromDate);
      } else if (toDate) {
        matchesDate = isBefore(orderDate, toDate);
      }

      return matchesSearch && matchesOrderBooker && matchesDate;
    });
  }, [orders, searchTerm, selectedOrderBooker, date]);

  const totalOrders = filteredOrders.length;
  const totalOrderValue = filteredOrders.reduce((sum, d) => sum + d.totalAmount, 0);

  const ordersByOrderBooker = useMemo(() => {
    return filteredOrders.reduce((acc, order) => {
      const orderBookerName = order.orderBookerName || order.orderBookerId || 'Unknown Order Booker';
      if (!acc[orderBookerName]) {
          acc[orderBookerName] = { count: 0, totalValue: 0 };
      }
      acc[orderBookerName].count++;
      acc[orderBookerName].totalValue += order.totalAmount;
      return acc;
    }, {} as Record<string, { count: number, totalValue: number }>);
  }, [filteredOrders]);

  const handleDownloadPdf = () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    addHeader(doc, 'Order Summary Report');
    
    const summaryText = [
        `Filters: ${date?.from ? format(date.from, 'PP') : ''}${date?.to ? ` - ${format(date.to, 'PP')}` : ''} | ${selectedOrderBooker === 'all' ? 'All Bookers' : orderBookers.find(b => b.uid === selectedOrderBooker)?.displayName}`,
        `Total Orders (Filtered): ${totalOrders}`,
        `Total Value (Filtered): Rs. ${totalOrderValue.toFixed(2)}`
    ];
    doc.setFontSize(10);
    doc.text(summaryText, 14, 35);
    
    (doc as any).autoTable({
        head: [['S.No.', 'Order Booker Name', 'Number of Orders', 'Total Value Ordered (Rs.)']],
        body: Object.entries(ordersByOrderBooker).map(([name, data], i) => [
            i + 1,
            name,
            data.count,
            data.totalValue.toFixed(2)
        ]),
        startY: 50,
        headStyles: { fontStyle: 'bold', fillColor: [227, 235, 244] },
        columnStyles: {
            0: { cellWidth: 10 },
            2: { halign: 'right' },
            3: { halign: 'right' }
        }
    });

    addFooter(doc);
    doc.save('Order_Report.pdf');
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading order report...</p></div>;
  }

  return (
    <Card id="order-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              <ShoppingBag className="mr-2 h-5 w-5 text-primary" /> Order Summary
            </CardTitle>
            <CardDescription>Overview of ordering activities.</CardDescription>
          </div>
          <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline" disabled={Object.keys(ordersByOrderBooker).length === 0}>
            <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 no-print">
          <Input 
            placeholder="Search by shop name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Select value={selectedOrderBooker} onValueChange={setSelectedOrderBooker}>
            <SelectTrigger>
                <User className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by order booker" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Order Bookers</SelectItem>
                {orderBookers.map(d => (
                    <SelectItem key={d.uid} value={d.uid}>{d.displayName}</SelectItem>
                ))}
            </SelectContent>
          </Select>
           <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "justify-start text-left font-normal",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "LLL dd, y")} -{" "}
                      {format(date.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date range</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={setDate}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Orders (Filtered)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-primary">{totalOrders}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Value (Filtered)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-accent">Rs. {totalOrderValue.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Orders by Order Booker</h3>
            {Object.keys(ordersByOrderBooker).length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No order data found for the selected filters.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Order Booker Name</TableHead>
                        <TableHead className="text-right">Number of Orders</TableHead>
                        <TableHead className="text-right">Total Value Ordered (Rs.)</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {Object.entries(ordersByOrderBooker).map(([name, data]) => (
                        <TableRow key={name}>
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell className="text-right">{data.count}</TableCell>
                        <TableCell className="text-right">{data.totalValue.toFixed(2)}</TableCell>
                        </TableRow>
                    ))}
                    </TableBody>
                </Table>
            </div>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
