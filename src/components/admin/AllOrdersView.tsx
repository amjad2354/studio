

"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShoppingBag, FileSearch, Printer, BadgeDollarSign, CreditCard, Loader2, Download, User, Calendar as CalendarIcon, Filter, Landmark, Edit, Trash2 } from 'lucide-react';
import type { Order, UserProfile, Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Badge } from "@/components/ui/badge";
import OrderBillView from '@/components/shared/OrderBillView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { collection, getDocs, orderBy, query, where, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format, isWithinInterval, startOfMonth, endOfMonth, getYear, getMonth, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useAuth } from '@/hooks/useAuth';

interface AllOrdersViewProps {
  onEditOrder: (orderId: string) => void;
}

export default function AllOrdersView({ onEditOrder }: AllOrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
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
  const [selectedOrderBooker, setSelectedOrderBooker] = useState('all');
  const [selectedPaymentType, setSelectedPaymentType] = useState('all');
  const [selectedStore, setSelectedStore] = useState('all');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  
  const currentYear = getYear(new Date());
  const currentMonth = getMonth(new Date());
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);

  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);
  const months = Array.from({ length: 12 }, (_, i) => ({ value: i, name: format(new Date(0, i), 'MMMM') }));
  
  const [filterType, setFilterType] = useState('month');
  
  useEffect(() => {
    if (filterType === 'month') {
        const from = startOfMonth(new Date(selectedYear, selectedMonth));
        const to = endOfMonth(new Date(selectedYear, selectedMonth));
        setDateRange({ from, to });
    }
  }, [selectedYear, selectedMonth, filterType]);

  useEffect(() => {
    const fetchOrders = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const ordersQuery = query(collection(db, "orders"), orderBy("date", "desc"));
        const ordersSnapshot = await getDocs(ordersQuery);
        const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
        setOrders(fetchedOrders);

        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnapshot = await getDocs(orderBookersQuery);
        setOrderBookers(orderBookersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
        
        const storesSnapshot = await getDocs(collection(db, "stores"));
        setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch orders or other data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchOrders();
  }, [toast, currentUser]);
  
  const filteredOrders = orders.filter(order => {
    const orderDate = new Date(order.date);
    
    const matchesSearch = searchTerm === '' || 
                          (order.shopName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (order.orderId || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesOrderBooker = selectedOrderBooker === 'all' || order.orderBookerId === selectedOrderBooker;
    
    const matchesPaymentType = selectedPaymentType === 'all' || order.paymentType === selectedPaymentType;
    
    const matchesStore = selectedStore === 'all' || order.storeId === selectedStore;
    
    const matchesDate = dateRange?.from && dateRange?.to ? isWithinInterval(orderDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;

    return matchesSearch && matchesOrderBooker && matchesPaymentType && matchesStore && matchesDate;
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
      await deleteDoc(doc(db, "orders", orderToDelete.id));
      toast({ title: "Success", description: `Order ${orderToDelete.orderId || orderToDelete.id} deleted.` });
      setOrders(prev => prev.filter(o => o.id !== orderToDelete.id));
    } catch (error) {
      toast({ title: "Error", description: "Could not delete order.", variant: "destructive" });
    } finally {
      setIsDeleteDialogOpen(false);
      setOrderToDelete(null);
    }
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
        const headerText = `Generated on: ${date.toLocaleString()}`;
        const footerText = "This bill is computer-generated and does not require a signature.";

        for (let i = 1; i <= pageCount; i++) {
            pdf.setPage(i);
            const pageSize = pdf.internal.pageSize;
            const pgWidth = pageSize.getWidth();
            const pgHeight = pageSize.getHeight();
            pdf.setFontSize(8);
            pdf.setTextColor(150);
            pdf.text(headerText, 14, pgHeight - 15);
            pdf.text(footerText, pgWidth / 2, pgHeight - 10, { align: 'center' });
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
            placeholder="Search by shop or Order ID..."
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
        </div>
        <Tabs value={filterType} onValueChange={setFilterType} className="pt-4">
            <TabsList>
                <TabsTrigger value="month">Month & Year</TabsTrigger>
                <TabsTrigger value="range">Date Range</TabsTrigger>
            </TabsList>
            <TabsContent value="month" className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
                    <SelectTrigger><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                    <SelectContent>
                        {years.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
                    </SelectContent>
                </Select>
                <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
                    <SelectTrigger><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                    <SelectContent>
                        {months.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </TabsContent>
            <TabsContent value="range" className="pt-2">
                 <Popover>
                    <PopoverTrigger asChild>
                      <Button id="date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !dateRange && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}</> : format(dateRange.from, "LLL dd, y")) : <span>Pick a date range</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} />
                    </PopoverContent>
                  </Popover>
            </TabsContent>
        </Tabs>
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
                <TableHead>Order Booker</TableHead>
                <TableHead>Shop</TableHead>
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
                  <TableCell className="font-medium">{order.orderBookerName || order.orderBookerId}</TableCell>
                  <TableCell>{order.shopName || order.shopId}</TableCell>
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
                    <Button variant="outline" size="sm" onClick={() => onEditOrder(order.id)}>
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
          {selectedOrderBill && <OrderBillView order={selectedOrderBill} />}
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
              This is irreversible and will NOT automatically update product stock or shop balances.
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
