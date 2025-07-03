
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, DollarSign, Banknote, Landmark, Search, TrendingUp, TrendingDown, CreditCard, ReceiptText, ShoppingBag, ArrowRightLeft, HandCoins, Building, FilePenLine, Download } from 'lucide-react';
import type { Shop, Payment, Order, Voucher } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, orderBy, runTransaction, doc, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const paymentSchema = z.object({
  amount: z.coerce.number().positive("Amount must be a positive number."),
  paymentMethod: z.enum(['Online', 'Cash', 'Cheque']),
  notes: z.string().optional(),
});
type PaymentFormValues = z.infer<typeof paymentSchema>;

const voucherSchema = z.object({
  amount: z.coerce.number().positive("Amount must be a positive number."),
  type: z.enum(['Company Payment', 'Other Expense']),
  details: z.string().min(1, "Details are required"),
});
type VoucherFormValues = z.infer<typeof voucherSchema>;

export default function PaymentManagement() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const paymentForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: 0, paymentMethod: 'Cash', notes: '' },
  });
  
  const voucherForm = useForm<VoucherFormValues>({
    resolver: zodResolver(voucherSchema),
    defaultValues: { amount: 0, type: 'Other Expense', details: '' },
  });

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [shopsSnap, paymentsSnap, ordersSnap, vouchersSnap] = await Promise.all([
        getDocs(query(collection(db, 'shops'), orderBy('name'))),
        getDocs(query(collection(db, 'manualPayments'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'orders'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'vouchers'), orderBy('date', 'desc')))
      ]);
      setShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
      setPayments(paymentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Payment)));
      setOrders(ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      setVouchers(vouchersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Voucher)));
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: 'Error', description: 'Failed to fetch financial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenPaymentDialog = (shop: Shop) => {
    setSelectedShop(shop);
    paymentForm.reset();
    setIsPaymentDialogOpen(true);
  };

  const onPaymentSubmit = async (data: PaymentFormValues) => {
    if (!selectedShop || !currentUser) return;
    setIsSubmitting(true);
    try {
      await runTransaction(db, async (transaction) => {
        const shopRef = doc(db, "shops", selectedShop.id);
        const shopDoc = await transaction.get(shopRef);
        if (!shopDoc.exists()) throw new Error("Shop not found.");

        const shopData = shopDoc.data() as Shop;
        const newOutstandingAmount = (shopData.outstandingAmount || 0) - data.amount;
        transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });

        const paymentDocRef = doc(collection(db, "manualPayments"));
        const paymentData: Omit<Payment, 'id'> = {
          shopId: selectedShop.id,
          shopName: shopData.name,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          date: new Date().toISOString(),
          notes: data.notes || '',
          recordedById: currentUser.uid,
          recordedByName: currentUser.displayName || 'Admin',
        };
        transaction.set(paymentDocRef, paymentData);
      });
      toast({ title: 'Success', description: `Payment for ${selectedShop.name} recorded.` });
      fetchData();
      setIsPaymentDialogOpen(false);
    } catch (error: any) {
      toast({ title: 'Error', description: `Failed to record payment: ${error.message}`, variant: 'destructive' });
    }
    setIsSubmitting(false);
  };
  
  const onVoucherSubmit = async (data: VoucherFormValues) => {
    if (!currentUser) return;
    setIsSubmitting(true);
    try {
      const voucherData: Omit<Voucher, 'id'> = {
        amount: data.amount,
        type: data.type,
        details: data.details,
        date: new Date().toISOString(),
        recordedById: currentUser.uid,
        recordedByName: currentUser.displayName || 'Admin',
      };
      await addDoc(collection(db, "vouchers"), voucherData);
      toast({ title: 'Success', description: 'Expense voucher recorded.' });
      fetchData();
      voucherForm.reset();
    } catch (error: any) {
      toast({ title: 'Error', description: `Failed to record voucher: ${error.message}`, variant: 'destructive' });
    }
    setIsSubmitting(false);
  }

  const summary = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    
    const manualPaymentsToday = payments.filter(p => isWithinInterval(new Date(p.date), { start: todayStart, end: todayEnd }));
    const ordersToday = orders.filter(o => isWithinInterval(new Date(o.date), { start: todayStart, end: todayEnd }));
    const totalCashIn = manualPaymentsToday.reduce((acc, p) => acc + p.amount, 0) + ordersToday.reduce((acc, o) => acc + (o.amountPaid || 0), 0);

    const vouchersToday = vouchers.filter(v => isWithinInterval(new Date(v.date), { start: todayStart, end: todayEnd }));
    const companyPaymentsToday = vouchersToday.filter(v => v.type === 'Company Payment').reduce((acc, v) => acc + v.amount, 0);
    const otherExpensesToday = vouchersToday.filter(v => v.type === 'Other Expense').reduce((acc, v) => acc + v.amount, 0);
    const totalCashOut = companyPaymentsToday + otherExpensesToday;
    
    return {
      totalOutstanding: shops.reduce((acc, shop) => acc + (shop.outstandingAmount || 0), 0),
      totalCashIn,
      totalCashOut,
      netDifference: totalCashIn - totalCashOut
    };
  }, [shops, payments, orders, vouchers]);

  const filteredShops = shops.filter(shop => shop.name.toLowerCase().includes(searchTerm.toLowerCase()) || (shop.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase()));

  const addPdfFooter = (doc: jsPDF) => {
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        const pageSize = doc.internal.pageSize;
        const pgWidth = pageSize.getWidth();
        const pgHeight = pageSize.getHeight();
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text("This report is computer-generated and does not require the signature.", pgWidth / 2, pgHeight - 15, { align: 'center' });
        doc.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - 10, { align: 'right' });
    }
  };

  const handleDownloadVouchers = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("Laraib Traders", 14, 15);
    doc.setFontSize(12);
    doc.text("Recent Vouchers / Expenses", 14, 22);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 27);
    
    (doc as any).autoTable({
        head: [['Date', 'Type', 'Details', 'Amount (Rs.)']],
        body: vouchers.map(v => [
            new Date(v.date).toLocaleString(),
            v.type,
            v.details,
            v.amount.toFixed(2)
        ]),
        startY: 32,
        headStyles: { fontStyle: 'bold', fillColor: [227, 235, 244], textColor: [0, 0, 0] },
        didDrawPage: () => addPdfFooter(doc)
    });
    addPdfFooter(doc);
    doc.save(`vouchers_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleDownloadOrderPayments = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("Laraib Traders", 14, 15);
    doc.setFontSize(12);
    doc.text("Recent Payments from Orders", 14, 22);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 27);

    (doc as any).autoTable({
        head: [['Date', 'Shop', 'Order ID', 'Order Total (Rs.)', 'Amount Paid (Rs.)']],
        body: orders.map(o => [
            new Date(o.date).toLocaleString(),
            o.shopName,
            o.orderId,
            o.totalAmount.toFixed(2),
            (o.amountPaid || 0).toFixed(2)
        ]),
        startY: 32,
        headStyles: { fontStyle: 'bold', fillColor: [227, 235, 244], textColor: [0, 0, 0] },
        didDrawPage: () => addPdfFooter(doc)
    });
    addPdfFooter(doc);
    doc.save(`order_payments_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };
  
  const handleDownloadManualPayments = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("Laraib Traders", 14, 15);
    doc.setFontSize(12);
    doc.text("Recent Manual Payments", 14, 22);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 27);

    (doc as any).autoTable({
        head: [['Date', 'Shop', 'Method', 'Recorded By', 'Amount (Rs.)']],
        body: payments.map(p => [
            new Date(p.date).toLocaleString(),
            p.shopName,
            p.paymentMethod,
            p.recordedByName,
            p.amount.toFixed(2)
        ]),
        startY: 32,
        headStyles: { fontStyle: 'bold', fillColor: [227, 235, 244], textColor: [0, 0, 0] },
        didDrawPage: () => addPdfFooter(doc)
    });
    addPdfFooter(doc);
    doc.save(`manual_payments_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-xl font-headline flex items-center"><DollarSign className="mr-2 h-5 w-5 text-primary" /> Financials at a Glance</CardTitle><CardDescription>Key metrics for today's financial activities and overall debt.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"><CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><TrendingUp className="text-green-500 mr-2"/>Total Cash In Today</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-green-600">Rs. {summary.totalCashIn.toFixed(2)}</p></CardContent></Card>
            <Card className="bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800"><CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-orange-500 mr-2"/>Total Cash Out Today</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-orange-600">Rs. {summary.totalCashOut.toFixed(2)}</p></CardContent></Card>
            <Card className="bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800"><CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><ArrowRightLeft className="text-blue-500 mr-2"/>Net Difference Today</CardTitle></CardHeader><CardContent><p className={`text-3xl font-bold ${summary.netDifference >= 0 ? 'text-blue-600' : 'text-red-600'}`}>Rs. {summary.netDifference.toFixed(2)}</p></CardContent></Card>
            <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"><CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><CreditCard className="text-red-500 mr-2"/>Total Outstanding Debt</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-red-600">Rs. {summary.totalOutstanding.toFixed(2)}</p></CardContent></Card>
        </CardContent>
      </Card>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
            <CardHeader><CardTitle className="text-xl font-headline">Shop Receivables</CardTitle><CardDescription>Record payments from shops against their balances.</CardDescription><div className="relative pt-4"><Search className="absolute left-2.5 top-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search for a shop..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-8 w-full" /></div></CardHeader>
            <CardContent><Table><TableHeader><TableRow><TableHead>Shop Name</TableHead><TableHead className="text-right">Outstanding</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{filteredShops.map(shop => (<TableRow key={shop.id}><TableCell className="font-medium">{shop.name}</TableCell><TableCell className="text-right font-semibold text-red-600">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell><TableCell className="text-right"><Button onClick={() => handleOpenPaymentDialog(shop)} size="sm"><CreditCard className="mr-2 h-4 w-4" /> Record</Button></TableCell></TableRow>))}</TableBody></Table></CardContent>
        </Card>
         <Card>
            <CardHeader><CardTitle className="text-xl font-headline">Record Expense</CardTitle><CardDescription>Log payments to company or other daily expenses.</CardDescription></CardHeader>
            <CardContent><form onSubmit={voucherForm.handleSubmit(onVoucherSubmit)} className="space-y-4"><Controller name="type" control={voucherForm.control} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Company Payment"><Building className="mr-2 h-4 w-4 inline-block"/>Company Payment</SelectItem><SelectItem value="Other Expense"><HandCoins className="mr-2 h-4 w-4 inline-block"/>Other Expense</SelectItem></SelectContent></Select>)} /><div className="space-y-1"><Label htmlFor="amount">Amount (Rs.)</Label><Input id="amount" type="number" {...voucherForm.register("amount")} placeholder="0.00" />{voucherForm.formState.errors.amount && <p className="text-sm text-destructive">{voucherForm.formState.errors.amount.message}</p>}</div><div className="space-y-1"><Label htmlFor="details">Details</Label><Textarea id="details" {...voucherForm.register("details")} placeholder="e.g., Paid monthly utility bill" />{voucherForm.formState.errors.details && <p className="text-sm text-destructive">{voucherForm.formState.errors.details.message}</p>}</div><div className="flex justify-end"><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <FilePenLine className="mr-2 h-4 w-4"/>}Record Voucher</Button></div></form></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div className="flex-1">
                <CardTitle className="text-xl font-headline flex items-center"><HandCoins className="mr-2 h-5 w-5" /> Recent Vouchers / Expenses</CardTitle>
                <CardDescription>A log of the most recent company payments and other expenses.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownloadVouchers}><Download className="mr-2 h-4 w-4"/>Download</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
            <TableBody>{vouchers.slice(0, 10).map(v => (<TableRow key={v.id}><TableCell>{new Date(v.date).toLocaleString()}</TableCell><TableCell>{v.type}</TableCell><TableCell>{v.details}</TableCell><TableCell className="text-right font-medium">Rs. {v.amount.toFixed(2)}</TableCell></TableRow>))}</TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
           <div className="flex justify-between items-center">
            <div className="flex-1">
              <CardTitle className="text-xl font-headline flex items-center"><ShoppingBag className="mr-2 h-5 w-5" /> Recent Payments from Orders</CardTitle>
              <CardDescription>A log of the most recent payments collected as part of an order. Date-wise.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownloadOrderPayments}><Download className="mr-2 h-4 w-4"/>Download</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Shop</TableHead><TableHead>Order ID</TableHead><TableHead className="text-right">Order Total</TableHead><TableHead className="text-right">Amount Paid</TableHead></TableRow></TableHeader>
            <TableBody>{orders.slice(0, 10).map(o => (<TableRow key={o.id}><TableCell>{new Date(o.date).toLocaleString()}</TableCell><TableCell>{o.shopName}</TableCell><TableCell className="font-mono text-xs">{o.orderId}</TableCell><TableCell className="text-right">Rs. {o.totalAmount.toFixed(2)}</TableCell><TableCell className="text-right font-medium text-green-600">Rs. {(o.amountPaid || 0).toFixed(2)}</TableCell></TableRow>))}</TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
           <div className="flex justify-between items-center">
            <div className="flex-1">
              <CardTitle className="text-xl font-headline flex items-center"><ReceiptText className="mr-2 h-5 w-5" /> Recent Manual Payments</CardTitle>
              <CardDescription>A log of the most recent payments recorded outside of orders.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownloadManualPayments}><Download className="mr-2 h-4 w-4"/>Download</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Shop</TableHead><TableHead>Method</TableHead><TableHead>Recorded By</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
            <TableBody>{payments.slice(0, 10).map(p => (<TableRow key={p.id}><TableCell>{new Date(p.date).toLocaleString()}</TableCell><TableCell>{p.shopName}</TableCell><TableCell>{p.paymentMethod}</TableCell><TableCell>{p.recordedByName}</TableCell><TableCell className="text-right font-medium">Rs. {p.amount.toFixed(2)}</TableCell></TableRow>))}</TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent><DialogHeader><DialogTitle>Record Payment for {selectedShop?.name}</DialogTitle></DialogHeader><form onSubmit={paymentForm.handleSubmit(onPaymentSubmit)} className="space-y-4 py-2"><div><Label htmlFor="amount">Amount (Rs.)</Label><Input id="amount" type="number" {...paymentForm.register("amount")} placeholder="0.00" />{paymentForm.formState.errors.amount && <p className="text-sm text-destructive">{paymentForm.formState.errors.amount.message}</p>}</div><div><Label htmlFor="paymentMethod">Payment Method</Label><Controller name="paymentMethod" control={paymentForm.control} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger id="paymentMethod"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Online">Online</SelectItem><SelectItem value="Cheque">Cheque</SelectItem></SelectContent></Select>)} /></div><div><Label htmlFor="notes">Notes (Optional)</Label><Textarea id="notes" {...paymentForm.register("notes")} placeholder="e.g., Cheque #12345" /></div><DialogFooter><DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin mr-2" /> : <DollarSign className="mr-2 h-4 w-4" />}Confirm Payment</Button></DialogFooter></form></DialogContent>
      </Dialog>
    </div>
  );
}
