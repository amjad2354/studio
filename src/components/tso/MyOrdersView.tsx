

"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ShoppingBag, FileSearch, Printer, Loader2, Download, CreditCard, BadgeDollarSign, Edit } from 'lucide-react';
import type { Order } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Badge } from "@/components/ui/badge";
import OrderBillView from '@/components/shared/OrderBillView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { useAuth } from '@/hooks/useAuth';
import { isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { ScrollArea } from '../ui/scroll-area';

interface MyOrdersViewProps {
  onEditOrder: (orderId: string) => void;
}

export default function MyOrdersView({ onEditOrder }: MyOrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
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
      const ordersSnapshot = await getDocs(q);
      const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      
      fetchedOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setOrders(fetchedOrders);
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
    const order = selectedOrderBill;
    const doc = new jsPDF({ compress: true });
    
    addReportHeader(doc, 'Invoice');
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Bill To:', 14, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(order.sdName || '', 14, 45);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Invoice #:', 140, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(order.orderId || `ORD-${order.id.substring(0, 6).toUpperCase()}`, 160, 40);

    doc.setFont('helvetica', 'bold');
    doc.text('Date:', 140, 45);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(order.date).toLocaleString(), 150, 45);
    
    doc.setFont('helvetica', 'bold');
    doc.text('TSO:', 140, 50);
    doc.setFont('helvetica', 'normal');
    doc.text(order.tsoName || '', 148, 50);

    doc.setFont('helvetica', 'bold');
    doc.text('Tax Status:', 140, 55);
    doc.setFont('helvetica', 'normal');
    doc.text((order.taxStatus || 'exempted').charAt(0).toUpperCase() + (order.taxStatus || 'exempted').slice(1), 160, 55);

    (doc as any).autoTable({
      startY: 65,
      head: [['Item', 'Qty (Carton/Pc)', 'Subtotal', 'Discount', 'Tax', 'Total']],
      body: order.items.map(item => [
        item.productName,
        `${item.cartonQuantity || 0} / ${item.pieceQuantity || 0}`,
        `Rs. ${(item.itemSubtotal || 0).toFixed(2)}`,
        `- Rs. ${(item.itemDiscount || 0).toFixed(2)}`,
        `+ Rs. ${(item.taxAmount || 0).toFixed(2)}`,
        `Rs. ${(item.totalPrice || 0).toFixed(2)}`
      ]),
      headStyles: getHeadStyles(),
      theme: 'grid',
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } }
    });

    let finalY = (doc as any).lastAutoTable.finalY + 10;
    const rightAlignX = doc.internal.pageSize.getWidth() - 14;

    const totals = [
      { label: 'Subtotal', value: `Rs. ${(order.subtotal || 0).toFixed(2)}` },
      { label: 'Total Discount', value: `- Rs. ${(order.discountAmount || 0).toFixed(2)}` },
      { label: 'Total Tax', value: `+ Rs. ${(order.totalTaxAmount || 0).toFixed(2)}` },
      { label: 'Grand Total', value: `Rs. ${(order.totalAmount || 0).toFixed(2)}`, isBold: true },
      { label: `Amount Paid (${(order.paymentType || 'credit').replace('_', ' ')})`, value: `Rs. ${(order.amountPaid || 0).toFixed(2)}` },
      { label: 'Balance Due', value: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, isBold: true, isRed: true }
    ];

    doc.setFontSize(10);
    totals.forEach(total => {
        if (total.isBold) doc.setFont('helvetica', 'bold');
        if (total.isRed) doc.setTextColor(220, 53, 69);
        
        doc.text(total.label, 140, finalY, { align: 'right' });
        doc.text(total.value, rightAlignX, finalY, { align: 'right' });
        
        if (total.isBold) doc.setFont('helvetica', 'normal');
        if (total.isRed) doc.setTextColor(0, 0, 0);
        
        finalY += 7;
    });

    addReportFooter(doc);
    doc.save(`Bill-${order.orderId || order.id}.pdf`);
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
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh]">
            {selectedOrderBill && <OrderBillView order={selectedOrderBill} />}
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
