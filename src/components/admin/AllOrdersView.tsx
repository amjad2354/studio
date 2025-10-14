

"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShoppingBag, FileSearch, Printer, BadgeDollarSign, CreditCard, Loader2, Download, User, Filter, Landmark, Edit, Trash2 } from 'lucide-react';
import type { Order, UserProfile, Store, Product, SubDistributor } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Badge } from "@/components/ui/badge";
import OrderBillView from '@/components/shared/OrderBillView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { collection, getDocs, orderBy, query, where, deleteDoc, doc, runTransaction, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay, format } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useAuth } from '@/hooks/useAuth';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { ScrollArea } from '../ui/scroll-area';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

interface AllOrdersViewProps {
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

export default function AllOrdersView({ onEditOrder }: AllOrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tsos, setTsos] = useState<UserProfile[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const { currentUser } = useAuth();

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTso, setSelectedTso] = useState('all');
  const [selectedPaymentType, setSelectedPaymentType] = useState('all');
  const [selectedStore, setSelectedStore] = useState('all');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  
  const fetchOrders = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const ordersQuery = query(collection(db, "orders"), orderBy("date", "desc"));
      const [ordersSnapshot, tsoSnapshot, storesSnapshot, productsSnapshot] = await Promise.all([
        getDocs(ordersQuery),
        getDocs(query(collection(db, "users"), where("role", "==", "tso"))),
        getDocs(collection(db, "stores")),
        getDocs(collection(db, "products"))
      ]);
      
      setOrders(ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      setTsos(tsoSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
      setProducts(productsSnapshot.docs.map(p => ({ id: p.id, ...p.data() } as Product)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch orders or other data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);
  
  const filteredOrders = orders.filter(order => {
    const orderDate = new Date(order.date);
    
    const matchesSearch = searchTerm === '' || 
                          (order.sdName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (order.orderId || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesTso = selectedTso === 'all' || order.tsoId === selectedTso;
    
    const matchesPaymentType = selectedPaymentType === 'all' || order.paymentType === selectedPaymentType;
    
    const matchesStore = selectedStore === 'all' || order.storeId === selectedStore;
    
    const matchesDate = dateRange?.from && dateRange?.to ? isWithinInterval(orderDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;

    return matchesSearch && matchesTso && matchesPaymentType && matchesStore && matchesDate;
  });


  const handleViewBill = (order: Order) => {
    setSelectedOrderBill(order);
    setIsBillDialogOpen(true);
  };

  const handleOpenDeleteDialog = (order: Order) => {
    setOrderToDelete(order);
    setIsDeleteDialogOpen(true);
  };
  
  const handleDeleteOrder = async () => {
    if (!orderToDelete) return;
    
    const originalOrders = [...orders];
    
    // Optimistically remove from UI
    setOrders(prev => prev.filter(o => o.id !== orderToDelete!.id));

    const deleteTimeout = setTimeout(() => {
        runTransaction(db, async (transaction) => {
            const orderRef = doc(db, "orders", orderToDelete!.id);
            const orderDoc = await transaction.get(orderRef);
            if (!orderDoc.exists()) throw new Error("Order does not exist anymore.");

            const orderData = orderDoc.data() as Order;
            const sdRef = doc(db, "sds", orderData.sdId);
            const sdDoc = await transaction.get(sdRef);
            if (!sdDoc.exists()) throw new Error("Sub Distributor not found for this order.");
            const sdData = sdDoc.data() as SubDistributor;
            
            const productRefs = orderData.items.map(item => doc(db, "products", item.productId));
            const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));

            const newOutstandingAmount = sdData.outstandingAmount - orderData.outstandingAmountForThisOrder;
            let newWalletBalance = sdData.walletBalance || 0;
            if (orderData.paymentType === 'full_payment') {
                newWalletBalance += orderData.totalAmount;
            } else if (orderData.paymentType === 'credit' && orderData.amountPaid > 0) {
                newWalletBalance += orderData.amountPaid;
            }
            transaction.update(sdRef, { outstandingAmount: newOutstandingAmount, walletBalance: newWalletBalance });

            for (let i = 0; i < orderData.items.length; i++) {
                const item = orderData.items[i];
                const productDoc = productDocs[i];
                const productRef = productRefs[i];
                if (productDoc.exists()) {
                    const productData = productDoc.data() as Product;
                    const quantityToRestore = parseInt(String(item.totalBoxes || 0), 10);
                    const currentStock = parseInt(String(productData.currentStock || 0), 10);
                    const newStock = currentStock + quantityToRestore;
                    transaction.update(productRef, { currentStock: newStock });
                }
            }
            
            transaction.delete(orderRef);
        }).then(() => {
            // Already handled in the toast's onDismiss
        }).catch((error) => {
            setOrders(originalOrders); // Revert on error
            errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: `orders/${orderToDelete!.id}`,
                operation: 'delete',
            }));
        });
    }, 5000); // 5 second delay

    const handleUndo = () => {
        clearTimeout(deleteTimeout);
        setOrders(originalOrders);
        toast({
            title: "Deletion Cancelled",
            description: `Order ${orderToDelete.orderId || orderToDelete.id} has been restored.`,
        });
    };

    toast({
        title: `Order ${orderToDelete.orderId || orderToDelete.id} scheduled for deletion.`,
        description: "This will be permanently deleted in 5 seconds.",
        action: <Button variant="outline" onClick={handleUndo}>Undo</Button>,
        duration: 5000
    });

    setIsDeleteDialogOpen(false);
    setOrderToDelete(null);
  };
  
  const handleDownloadPdf = async () => {
    if (!selectedOrderBill) return;
    const order = selectedOrderBill;

    const sdDoc = await getDoc(doc(db, 'sds', order.sdId));
    const sdDetails = sdDoc.exists() ? sdDoc.data() as SubDistributor : null;

    const pdfDoc = new jsPDF({ compress: true, orientation: 'landscape' });
    const copies = ["Office Copy", "Warehouse Copy", "Customer Copy"];

    for (let i = 0; i < copies.length; i++) {
      if (i > 0) {
        pdfDoc.addPage();
      }
      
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
  
  const handleDownloadSummaryPdf = () => {
    const doc = new jsPDF();
    addHeaderWithLogo(doc, 'All Orders Report', dateRange);

    const tableData = filteredOrders.map((order, index) => [
      index + 1,
      order.orderId || order.id,
      new Date(order.date).toLocaleDateString(),
      order.tsoName || order.tsoId,
      order.sdName || order.sdId,
      `Rs. ${order.totalAmount.toFixed(2)}`,
      order.paymentType.replace('_', ' '),
    ]);

    const totalAmount = filteredOrders.reduce((sum, order) => sum + order.totalAmount, 0);

    (doc as any).autoTable({
      head: [['S.No.', 'Order ID', 'Date', 'TSO', 'SD', 'Total Amount', 'Payment Type']],
      body: tableData,
      foot: [[
        { content: 'Grand Total', colSpan: 5, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: `Rs. ${totalAmount.toFixed(2)}`, styles: { fontStyle: 'bold' } },
        ''
      ]],
      startY: 45,
      headStyles: getHeadStyles(),
      footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] },
      didDrawPage: (data: any) => addReportFooter(doc, data.cursor.y + 15),
    });
    
    addReportFooter(doc);
    doc.save(`Orders_Summary_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const getPaymentBadgeVariant = (paymentType: string): 'destructive' | 'default' | 'outline' => {
    switch (paymentType) {
        case 'credit': return 'destructive';
        case 'full_payment': return 'default';
        default: return 'outline';
    }
  }


  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading all orders...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex justify-between items-start">
            <div className="flex-1">
                <CardTitle className="text-2xl font-headline flex items-center"><ShoppingBag className="mr-2 h-6 w-6 text-primary" /> All Orders Log</CardTitle>
                <CardDescription>View and filter records of all orders made across the system.</CardDescription>
            </div>
            <Button onClick={handleDownloadSummaryPdf} variant="outline" size="sm" disabled={filteredOrders.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
        </div>
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
          <Input 
            placeholder="Search by SD or Order ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
           <Select value={selectedStore} onValueChange={setSelectedStore}>
            <SelectTrigger>
                <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by store" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Stores</SelectItem>
                {stores.map(store => (
                    <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Select value={selectedTso} onValueChange={setSelectedTso}>
            <SelectTrigger>
                <User className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by TSO" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All TSOs</SelectItem>
                {tsos.map(d => (
                    <SelectItem key={d.uid} value={d.uid}>{d.displayName}</SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Select value={selectedPaymentType} onValueChange={setSelectedPaymentType}>
            <SelectTrigger>
                <Filter className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by payment type" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Payment Types</SelectItem>
                <SelectItem value="full_payment">Full Payment</SelectItem>
                <SelectItem value="credit">Credit</SelectItem>
            </SelectContent>
          </Select>
          <div className="lg:col-span-3">
             <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {filteredOrders.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileSearch size={48} className="mx-auto mb-2" />
            <p>No orders found for the selected filters.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Order ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>TSO</TableHead>
                <TableHead>SD</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead className="text-center">Payment Type</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOrders.map((order, index) => (
                <TableRow key={`${order.id}-${index}`}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-mono text-xs">{order.orderId || order.id}</TableCell>
                  <TableCell>{new Date(order.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-medium">{order.tsoName || order.tsoId}</TableCell>
                  <TableCell>{order.sdName || order.sdId}</TableCell>
                  <TableCell className="text-right">Rs. {order.totalAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={getPaymentBadgeVariant(order.paymentType)} className="capitalize">
                      {order.paymentType === 'credit' ? <CreditCard className="mr-1 h-3 w-3"/> : <BadgeDollarSign className="mr-1 h-3 w-3"/>}
                      {order.paymentType.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => handleViewBill(order)}>
                      <Printer className="mr-2 h-4 w-4" /> View Bill
                    </Button>
                    <Button size="sm" onClick={() => onEditOrder(order.id)}>
                      <Edit className="h-4 w-4 mr-2" /> Edit
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleOpenDeleteDialog(order)}>
                      <Trash2 className="h-4 w-4" />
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
          <DialogFooter className="gap-2 sm:justify-end">
            <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700 no-print">
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90 no-print">
              <Printer className="mr-2 h-4 w-4" /> Print Bill
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="no-print">Close</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will permanently cancel the order {orderToDelete?.orderId}.
              This is irreversible and will automatically update product stock and SD balances to their original state.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteOrder} className={cn(buttonVariants({ variant: "destructive" }))}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}





