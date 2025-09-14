

"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ShoppingBag, FileSearch, Printer, Loader2, Download, CreditCard, BadgeDollarSign, Edit } from 'lucide-react';
import type { Order, Product, SubDistributor } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Badge } from "@/components/ui/badge";
import OrderBillView from '@/components/shared/OrderBillView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { collection, getDocs, query, where, getDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { useAuth } from '@/hooks/useAuth';
import { isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay, format } from "date-fns";
import type { DateRange } from "react-day-picker";
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { ScrollArea } from '../ui/scroll-area';
import html2canvas from 'html2canvas';

interface MyOrdersViewProps {
  onEditOrder: (orderId: string) => void;
}

const numberToWords = (num: number): string => {
    if (num === 0) return "Zero";

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const thousands = ['', 'Thousand', 'Million', 'Billion'];

    const numToWords = (n: number): string => {
        if (n < 10) return ones[n];
        if (n < 20) return teens[n - 10];
        if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
        if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + numToWords(n % 100) : '');
        return '';
    };

    const numStr = Math.floor(num).toString();
    const chunks = [];
    for (let i = numStr.length; i > 0; i -= 3) {
        chunks.push(numStr.substring(Math.max(0, i - 3), i));
    }

    if (chunks.length === 0) return '';
    if (chunks.length > thousands.length) return 'Number is too large to convert.';

    let words = chunks.map((chunk, i) => {
        if (chunk === '000') return '';
        return numToWords(parseInt(chunk)) + (i > 0 ? ' ' + thousands[i] : '');
    }).filter(Boolean).reverse().join(' ');

    return `Rupees ${words} Only`;
};


export default function MyOrdersView({ onEditOrder }: MyOrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });

  const fetchOrders = useCallback(async () => {
    if (!currentUser) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const q = query(
        collection(db, "orders"),
        where("tsoId", "==", currentUser.uid)
      );
      const [ordersSnapshot, productsSnapshot] = await Promise.all([
        getDocs(q),
        getDocs(collection(db, "products"))
      ]);
      
      const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      fetchedOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setOrders(fetchedOrders);

      const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      setProducts(fetchedProducts);

    } catch (error) {
      console.error("Error fetching orders:", error);
      toast({ title: "Error", description: "Could not fetch your orders.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);
  
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
        const orderDate = new Date(order.date);
        return dateRange?.from && dateRange?.to ? isWithinInterval(orderDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;
    });
  }, [orders, dateRange]);


  const handleViewBill = (order: Order) => {
    setSelectedOrderBill(order);
    setIsBillDialogOpen(true);
  };
  
  const handleDownloadPdf = () => {
    if (!selectedOrderBill) return;
    const input = document.getElementById(`bill-${selectedOrderBill.id}`);
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');

      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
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

        pdf.save(`Bill-${selectedOrderBill.orderId || selectedOrderBill.id}.pdf`);
      });
    }
  };
  
  const getPaymentBadgeVariant = (paymentType: string): 'destructive' | 'default' | 'secondary' => {
    switch (paymentType) {
        case 'credit': return 'destructive';
        case 'full_payment': return 'default';
        default: return 'outline';
    }
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading your orders...</p></div>;
  }

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><ShoppingBag className="mr-2 h-6 w-6 text-primary" /> My Orders</CardTitle>
          <CardDescription>A history of all the orders you have placed.</CardDescription>
          <div className="pt-4">
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
          </div>
        </CardHeader>
        <CardContent>
          {filteredOrders.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileSearch size={48} className="mx-auto mb-2" />
              <p>You haven't placed any orders for the selected period.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>SD</TableHead>
                    <TableHead className="text-right">Total Amount</TableHead>
                    <TableHead className="text-center">Payment Type</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-xs">{order.orderId || order.id}</TableCell>
                      <TableCell>{new Date(order.date).toLocaleDateString()}</TableCell>
                      <TableCell>{order.sdName}</TableCell>
                      <TableCell className="text-right font-semibold">Rs. {order.totalAmount.toFixed(2)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={getPaymentBadgeVariant(order.paymentType)} className="capitalize">
                          {order.paymentType === 'credit' ? <CreditCard className="mr-1 h-3 w-3" /> : <BadgeDollarSign className="mr-1 h-3 w-3" />}
                          {order.paymentType.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button variant="outline" size="sm" onClick={() => handleViewBill(order)}>
                          <Printer className="mr-2 h-4 w-4" /> View Bill
                        </Button>
                        <Button size="sm" onClick={() => onEditOrder(order.id)}>
                          <Edit className="mr-2 h-4 w-4" /> Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh]">
            {selectedOrderBill && <OrderBillView order={selectedOrderBill} products={products} />}
          </ScrollArea>
          <DialogFooter className="gap-2 sm:justify-end no-print">
            <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700">
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90">
              <Printer className="mr-2 h-4 w-4" /> Print Bill
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline">Close</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

