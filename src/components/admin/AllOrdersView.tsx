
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
import { isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useAuth } from '@/hooks/useAuth';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { ScrollArea } from '../ui/scroll-area';

interface AllOrdersViewProps {
  onEditOrder: (orderId: string) => void;
}

export default function AllOrdersView({ onEditOrder }: AllOrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [tso, setTso] = useState<UserProfile[]>([]);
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
      const ordersSnapshot = await getDocs(ordersQuery);
      const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(fetchedOrders);

      const tsoQuery = query(collection(db, "users"), where("role", "==", "tso"));
      const tsoSnapshot = await getDocs(tsoQuery);
      setTso(tsoSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      
      const storesSnapshot = await getDocs(collection(db, "stores"));
      setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));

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

    try {
        await runTransaction(db, async (transaction) => {
            const orderRef = doc(db, "orders", orderToDelete.id);
            const orderDoc = await transaction.get(orderRef);

            if (!orderDoc.exists()) {
                throw new Error("Order does not exist anymore.");
            }
            const orderData = orderDoc.data() as Order;

            // 1. Adjust SD's outstanding balance
            const sdRef = doc(db, "sds", orderData.sdId);
            const sdDoc = await transaction.get(sdRef);
            if (!sdDoc.exists()) {
                throw new Error("Sub Distributor not found for this order.");
            }
            const sdData = sdDoc.data() as SubDistributor;
            const newOutstandingAmount = sdData.outstandingAmount - orderData.outstandingAmountForThisOrder;
            transaction.update(sdRef, { outstandingAmount: newOutstandingAmount });

            // 2. Restore product stock
            for (const item of orderData.items) {
                const productRef = doc(db, "products", item.productId);
                const productDoc = await transaction.get(productRef);
                if (productDoc.exists()) {
                    const productData = productDoc.data() as Product;
                    const quantityToRestore = (item.cartonQuantity * productData.piecesPerCarton) + item.pieceQuantity;
                    const newStock = productData.currentStock + quantityToRestore;
                    transaction.update(productRef, { currentStock: newStock });
                }
            }
            
            // 3. Delete the order document
            transaction.delete(orderRef);
        });

        toast({ title: "Success", description: `Order ${orderToDelete.orderId || orderToDelete.id} deleted. Inventory and SD balance have been updated.` });
        setOrders(prev => prev.filter(o => o.id !== orderToDelete.id));
        fetchOrders(); // Re-fetch all orders to ensure consistency

    } catch (error: any) {
        console.error("Error deleting order:", error);
        toast({ title: "Error", description: `Could not delete order: ${error.message}`, variant: "destructive" });
    } finally {
        setIsDeleteDialogOpen(false);
        setOrderToDelete(null);
    }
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
    doc.text(order.taxStatus.charAt(0).toUpperCase() + order.taxStatus.slice(1), 160, 55);

    (doc as any).autoTable({
      startY: 65,
      head: [['Item', 'Qty (Carton/Pc)', 'Subtotal', 'Discount', 'Tax', 'Total']],
      body: order.items.map(item => [
        item.productName,
        `${item.cartonQuantity || 0} / ${item.pieceQuantity || 0}`,
        `Rs. ${item.itemSubtotal.toFixed(2)}`,
        `- Rs. ${item.itemDiscount.toFixed(2)}`,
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
      { label: `Amount Paid (${order.paymentType.replace('_', ' ')})`, value: `Rs. ${(order.amountPaid || 0).toFixed(2)}` },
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
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading all orders...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><ShoppingBag className="mr-2 h-6 w-6 text-primary" /> All Orders Log</CardTitle>
        <CardDescription>View and filter records of all orders made across the system.</CardDescription>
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
                {tso.map(d => (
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
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh]">
            {selectedOrderBill && <OrderBillView order={selectedOrderBill} />}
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
              This action will permanently delete the order {orderToDelete?.orderId}.
              This is irreversible and will automatically update product stock and SD balances.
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
