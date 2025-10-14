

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
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { ScrollArea } from '../ui/scroll-area';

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
  
  const handleDownloadPdf = async () => {
    if (!selectedOrderBill) return;
    const order = selectedOrderBill;
    
    const sdDoc = await getDoc(doc(db, 'sds', order.sdId));
    const sdDetails = sdDoc.exists() ? sdDoc.data() as SubDistributor : null;

    const pdfDoc = new jsPDF({ compress: true, orientation: 'landscape' });
    const copies = ["Office Copy", "Warehouse Copy", "Customer Copy"];

    for (let i = 0; i < copies.length; i++) {
        if (i > 0) pdfDoc.addPage();
        addHeaderWithLogo(pdfDoc, copies[i]);

        // -- Two Column Info --
        pdfDoc.setFontSize(8);
        pdfDoc.setFont('helvetica', 'normal');
        const leftColX = 14;
        const rightColX = pdfDoc.internal.pageSize.getWidth() / 2;
        let startY = 30;

        // Left Column
        const leftColumn = [
            `Sole Address: Plot # 1, Sher Shah Sori Road, Jhangi Syeden, Islamabad`,
            `Sole Cell #: 0315-5991902, 0333-5005112`,
            `N.T.N No: 84794333`,
            `Sales Tax #: 3277876301265`,
        ];
        leftColumn.forEach(line => {
            pdfDoc.text(line, leftColX, startY);
            startY += 4;
        });

        // Right Column
        startY = 30;
        const rightColumn = [
            `M/S: ${order.sdId}-${order.sdName}`,
            `SD Address: ${sdDetails?.location || 'N/A'}`,
            `Town: ${sdDetails?.areaName || 'N/A'}`,
            `STRN Status: ${sdDetails?.strnStatus || 'N/A'}`,
            `SD Cell #: ${sdDetails?.contactPhone || 'N/A'}`,
            `CNIC: ${sdDetails?.cnic || 'N/A'}`,
        ];
        rightColumn.forEach(line => {
            pdfDoc.text(line, rightColX, startY);
            startY += 4;
        });
        
        // Invoice details in right column, after a space
        startY -= 2;
        pdfDoc.setTextColor(150, 150, 150);
        const invoiceDetails = [
            `Invoice #:`,
            `Order Date/Day:`,
            `Delivery Date:`,
        ];
         const invoiceDetailsValues = [
            order.orderId,
            format(new Date(order.date), 'dd MMMM yyyy / eeee'),
            format(new Date(order.date), 'dd MMMM yyyy / eeee'),
        ];
        invoiceDetails.forEach((line, index) => {
            pdfDoc.text(line, rightColX, startY);
            pdfDoc.text(invoiceDetailsValues[index] || '', rightColX + 40, startY, { align: 'left' });
            startY += 4;
        });
        pdfDoc.setTextColor(0, 0, 0);

        // -- SD Tax Info Section --
        let tableStartY = startY + 4;
        pdfDoc.setDrawColor(0);
        pdfDoc.rect(leftColX, tableStartY - 2, pdfDoc.internal.pageSize.getWidth() - (leftColX * 2), 8); // Box
        
        const sdTaxInfo = [
            `N.T.N NO: ${sdDetails?.ntnNumber || 'N/A'}`,
            `Sales Tax #: ${sdDetails?.salesTaxNumber || 'N/A'}`,
            `Customer Status: ${sdDetails?.customerStatus || 'N/A'}`,
            `CNIC: ${sdDetails?.cnic || 'N/A'}`,
        ];
        let currentX = leftColX + 2;
        sdTaxInfo.forEach(line => {
            pdfDoc.text(line, currentX, tableStartY + 2.5);
            currentX += 60;
        });
        tableStartY += 10;
        
        // -- Main Items Table --
        (pdfDoc as any).autoTable({
            startY: tableStartY,
            head: [['S.No', 'SKU Code', 'Batch Code', 'SKU Description', 'Pack Size', 'Qty Boxes', 'Total Cartons', 'F.O.C Qty', 'Dist. Price Excl Gst', 'GST 18%', 'Further 4%', 'Total GST', 'Gross Value', 'Advance Tax', 'Trade Offer (Per Box)', 'Trader Offer (Fixed)', 'Net Amount', 'Retail Price']],
            body: order.items.map((item, index) => [
                index + 1,
                products.find(p=>p.id === item.productId)?.sku || '',
                item.batchCode || '-',
                item.productName,
                item.packSize || 0,
                item.totalBoxes || 0,
                item.cartonQuantity || 0,
                item.focQuantity || 0,
                (item.distPriceExclGst || 0).toFixed(2),
                (item.gst18 || 0).toFixed(2),
                (item.furtherTax4 || 0).toFixed(2),
                (item.totalGst || 0).toFixed(2),
                (item.grossValue || 0).toFixed(2),
                (item.advanceTax || 0).toFixed(2),
                item.tradeOfferType !== 'none' && typeof item.tradeOfferValue === 'number' ? `${(item.tradeOfferValue || 0).toFixed(2)}${item.tradeOfferType === 'percentage' ? '%' : ''}` : '0.00',
                (Number(item.tradeOfferFixed) || 0).toFixed(2),
                (item.netAmount || 0).toFixed(2),
                (item.retailPrice || 0).toFixed(2),
            ]),
            foot: [[
                { content: 'Total Items', colSpan: 5, styles: { halign: 'center' } },
                order.items.reduce((sum, i) => sum + (i.totalBoxes || 0), 0),
                order.items.reduce((sum, i) => sum + (i.cartonQuantity || 0), 0),
                '',
                order.items.reduce((sum, i) => sum + (i.distPriceExclGst || 0), 0).toFixed(2),
                '', '',
                order.items.reduce((sum, i) => sum + (i.totalGst || 0), 0).toFixed(2),
                order.items.reduce((sum, i) => sum + (i.grossValue || 0), 0).toFixed(2),
                order.items.reduce((sum, i) => sum + (i.advanceTax || 0), 0).toFixed(2),
                '',
                order.items.reduce((sum, i) => sum + (Number(i.tradeOfferFixed) || 0), 0).toFixed(2),
                order.items.reduce((sum, i) => sum + (i.netAmount || 0), 0).toFixed(2),
                ''
            ]],
            theme: 'grid',
            headStyles: { ...getHeadStyles(), fontSize: 6, cellPadding: 1, lineWidth: 0.1, lineColor: [0,0,0] },
            bodyStyles: { fontSize: 6, cellPadding: 1, halign: 'center', lineWidth: 0.1, lineColor: [0,0,0] },
            footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0], fontSize: 6, cellPadding: 1, halign: 'center', lineWidth: 0.1, lineColor: [0,0,0] },
            columnStyles: { 3: { cellWidth: 30 } }
        });

        let finalY = (pdfDoc as any).lastAutoTable.finalY + 5;
        
        // -- Discount Details Section --
        pdfDoc.setFontSize(8);
        pdfDoc.setFont('helvetica', 'bold');
        pdfDoc.text("Discount Details", leftColX, finalY);
        pdfDoc.setFont('helvetica', 'normal');
        pdfDoc.setDrawColor(0);
        pdfDoc.rect(leftColX, finalY + 1, 80, 8); // Box around details
        
        pdfDoc.text("Trade Offer:", leftColX + 2, finalY + 4);
        pdfDoc.text(`${(order.discountAmount || 0).toFixed(2)}`, leftColX + 78, finalY + 4, { align: 'right' });
        
        pdfDoc.text("Special To/Disc:", leftColX + 2, finalY + 7);
        pdfDoc.text("0.00", leftColX + 78, finalY + 7, { align: 'right' });
        
        finalY += 12;

        // -- Footer --
        const balanceAmount = order.totalAmount - order.amountPaid;
        pdfDoc.setFontSize(8);
        pdfDoc.text(`Rupees in Words: ${numberToWords(order.totalAmount)}`, leftColX, finalY);
        pdfDoc.text(`Amount Paid: Rs. ${order.amountPaid.toFixed(2)}`, leftColX, finalY + 4);
        pdfDoc.text(`Balance Amount: Rs. ${balanceAmount.toFixed(2)}`, leftColX, finalY + 8);
        pdfDoc.text(`Bilty No Against Invoice: ________________`, leftColX, finalY + 16);
        pdfDoc.text(`Signature: ________________`, leftColX, finalY + 28);
        
        addReportFooter(pdfDoc);
    }
    pdfDoc.save(`Bill-${order.orderId || order.id}.pdf`);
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
                    <TableHead>Shop</TableHead>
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




