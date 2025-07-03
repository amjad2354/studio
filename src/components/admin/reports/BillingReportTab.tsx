"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { BarChart, Loader2, Download, Calendar as CalendarIcon, User } from 'lucide-react';
import type { Order, UserProfile } from '@/types';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useAuth } from '@/hooks/useAuth';

interface BillingReportTabProps {
  storeId: string;
}

export default function BillingReportTab({ storeId }: BillingReportTabProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const [selectedOrderBooker, setSelectedOrderBooker] = useState('all');
  const [date, setDate] = useState<DateRange | undefined>({ from: startOfDay(new Date()), to: endOfDay(new Date()) });

  useEffect(() => {
    if (!currentUser || !storeId) return;
    
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const ordersQuery = query(
          collection(db, "orders"),
          where("storeId", "==", storeId)
        );
        const [ordersSnapshot, usersSnapshot] = await Promise.all([
          getDocs(ordersQuery),
          getDocs(query(collection(db, "users"), where("role", "==", "order booker")))
        ]);

        setOrders(ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
        setOrderBookers(usersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch report data for this store.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser, storeId]);

  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const orderDate = new Date(order.date);
      const matchesBooker = selectedOrderBooker === 'all' || order.orderBookerId === selectedOrderBooker;
      let matchesDate = true;
      if (date?.from && date?.to) {
        matchesDate = isWithinInterval(orderDate, { start: startOfDay(date.from), end: endOfDay(date.to) });
      }
      return matchesBooker && matchesDate;
    });
  }, [orders, selectedOrderBooker, date]);

  const summary = useMemo(() => {
    return filteredOrders.reduce((acc, order) => {
        acc.subtotal += order.subtotal;
        acc.totalAmount += order.totalAmount;
        acc.amountPaid += order.amountPaid;
        acc.outstanding += order.outstandingAmountForThisOrder;
        return acc;
    }, { subtotal: 0, totalAmount: 0, amountPaid: 0, outstanding: 0 });
  }, [filteredOrders]);

  const handleDownloadPdf = () => {
    const input = document.getElementById('billing-report-card');
    if (!input) return;
    const elementsToHide = input.querySelectorAll('.no-print');
    elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');
    
    const header = document.createElement('div');
    header.className = 'text-center p-4';
    header.innerHTML = `
      <h1 class="text-2xl font-bold">Laraib Traders</h1>
      <p class="text-sm">Contact: 0341-3551934</p>
    `;
    input.prepend(header);

    html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
      header.remove();
      elementsToHide.forEach(el => (el as HTMLElement).style.display = '');
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const imgProps = pdf.getImageProperties(imgData);
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

      const pageCount = pdf.internal.getNumberOfPages();
      const date = new Date();
      const footerText1 = `Generated on: ${date.toLocaleString()}`;
      const footerText2 = "This is a system-generated document.";

      for (let i = 1; i <= pageCount; i++) {
          pdf.setPage(i);
          const pageSize = pdf.internal.pageSize;
          const pgWidth = pageSize.getWidth();
          const pgHeight = pageSize.getHeight();
          pdf.setFontSize(8);
          pdf.setTextColor(150);
          pdf.text(footerText1, 14, pgHeight - 10);
          pdf.text(footerText2, pgWidth / 2, pgHeight - 10, { align: 'center' });
      }

      pdf.save('Billing_Log_Report.pdf');
    });
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /></div>;
  }

  return (
    <Card id="billing-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              <BarChart className="mr-2 h-5 w-5 text-primary" /> Billing Log
            </CardTitle>
            <CardDescription>Detailed financial log of all orders based on filters.</CardDescription>
          </div>
          <Button onClick={handleDownloadPdf} size="sm" variant="outline"><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 no-print">
          <Popover>
            <PopoverTrigger asChild>
              <Button id="date" variant={"outline"} className={cn("justify-start text-left font-normal", !date && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (date.to ? `${format(date.from, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}` : format(date.from, "LLL dd, y")) : <span>Pick a date range</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} />
            </PopoverContent>
          </Popover>
          <Select value={selectedOrderBooker} onValueChange={setSelectedOrderBooker}>
            <SelectTrigger><User className="mr-2 h-4 w-4 text-muted-foreground" /><SelectValue placeholder="Filter by order booker" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Order Bookers</SelectItem>
              {orderBookers.map(d => <SelectItem key={d.uid} value={d.uid}>{d.displayName}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Order Booker</TableHead>
                <TableHead>Shop</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOrders.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center h-24">No orders found for the selected filters.</TableCell></TableRow>
              ) : (
                filteredOrders.map(order => (
                  <TableRow key={order.id}>
                    <TableCell className="font-mono text-xs">{order.orderId}</TableCell>
                    <TableCell>{new Date(order.date).toLocaleDateString()}</TableCell>
                    <TableCell>{order.orderBookerName}</TableCell>
                    <TableCell>{order.shopName}</TableCell>
                    <TableCell className="text-right">Rs. {order.subtotal.toFixed(2)}</TableCell>
                    <TableCell className="text-right font-medium">Rs. {order.totalAmount.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-blue-600">Rs. {order.amountPaid.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-red-600">Rs. {order.outstandingAmountForThisOrder.toFixed(2)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            <TableFooter>
                <TableRow className="bg-muted/50 font-bold">
                    <TableCell colSpan={4}>Total</TableCell>
                    <TableCell className="text-right">Rs. {summary.subtotal.toFixed(2)}</TableCell>
                    <TableCell className="text-right">Rs. {summary.totalAmount.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-blue-600">Rs. {summary.amountPaid.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-red-600">Rs. {summary.outstanding.toFixed(2)}</TableCell>
                </TableRow>
            </TableFooter>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
