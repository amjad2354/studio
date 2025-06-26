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
import { Loader2, DollarSign, Banknote, Landmark, Search, TrendingUp, TrendingDown, CreditCard, ReceiptText, ShoppingBag } from 'lucide-react';
import type { Shop, Payment, Order } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, orderBy, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { recordPayment } from '@/ai/flows/record-payment-flow';
import { startOfDay, endOfDay, isWithinInterval } from 'date-fns';

const paymentSchema = z.object({
  amount: z.coerce.number().positive("Amount must be a positive number."),
  paymentMethod: z.enum(['Online', 'Cash', 'Cheque']),
  notes: z.string().optional(),
});

type PaymentFormValues = z.infer<typeof paymentSchema>;

export default function PaymentManagement() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      amount: 0,
      paymentMethod: 'Cash',
      notes: '',
    },
  });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [shopsSnap, paymentsSnap, ordersSnap] = await Promise.all([
        getDocs(query(collection(db, 'shops'), orderBy('name'))),
        getDocs(query(collection(db, 'manualPayments'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'orders'), orderBy('date', 'desc')))
      ]);
      setShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
      setPayments(paymentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Payment)));
      setOrders(ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: 'Error', description: 'Failed to fetch payment data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenDialog = (shop: Shop) => {
    setSelectedShop(shop);
    form.reset();
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: PaymentFormValues) => {
    if (!selectedShop || !currentUser) return;
    setIsSubmitting(true);
    try {
      await recordPayment({
        ...data,
        shopId: selectedShop.id,
        recordedById: currentUser.uid,
        recordedByName: currentUser.displayName || 'Admin',
      });
      toast({ title: 'Success', description: `Payment for ${selectedShop.name} recorded.` });
      fetchData(); // Refresh all data
      setIsDialogOpen(false);
    } catch (error: any) {
      toast({ title: 'Error', description: `Failed to record payment: ${error.message}`, variant: 'destructive' });
    }
    setIsSubmitting(false);
  };

  const summary = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    
    const manualPaymentsToday = payments.filter(p => isWithinInterval(new Date(p.date), { start: todayStart, end: todayEnd }));
    const ordersToday = orders.filter(o => isWithinInterval(new Date(o.date), { start: todayStart, end: todayEnd }));

    return {
      totalOutstanding: shops.reduce((acc, shop) => acc + (shop.outstandingAmount || 0), 0),
      onlineToday: manualPaymentsToday.filter(p => p.paymentMethod === 'Online').reduce((acc, p) => acc + p.amount, 0),
      cashToday: manualPaymentsToday.filter(p => p.paymentMethod === 'Cash').reduce((acc, p) => acc + p.amount, 0),
      fromOrdersToday: ordersToday.reduce((acc, o) => acc + (o.amountPaid || 0), 0),
    };
  }, [shops, payments, orders]);

  const filteredShops = shops.filter(shop => 
    shop.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (shop.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-headline flex items-center"><DollarSign className="mr-2 h-5 w-5 text-primary" /> Financials at a Glance</CardTitle>
          <CardDescription>Overall summary of receivables and payments received today.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-red-500 mr-2"/>Total Outstanding Debt</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-red-600">Rs. {summary.totalOutstanding.toFixed(2)}</p>
                </CardContent>
            </Card>
            <Card className="bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><Banknote className="text-green-500 mr-2"/>Manual Cash Today</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-green-600">Rs. {summary.cashToday.toFixed(2)}</p>
                </CardContent>
            </Card>
            <Card className="bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><Landmark className="text-blue-500 mr-2"/>Manual Online Today</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-blue-600">Rs. {summary.onlineToday.toFixed(2)}</p>
                </CardContent>
            </Card>
            <Card className="bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><ShoppingBag className="text-purple-500 mr-2"/>Collected from Orders Today</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-purple-600">Rs. {summary.fromOrdersToday.toFixed(2)}</p>
                </CardContent>
            </Card>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-headline">Shop Receivables</CardTitle>
          <CardDescription>View all shops and record payments against their outstanding balances.</CardDescription>
          <div className="relative pt-4">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search for a shop or contact person..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 w-full md:w-1/3"
            />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-40"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shop Name</TableHead>
                  <TableHead>Contact Person</TableHead>
                  <TableHead className="text-right">Outstanding Balance</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredShops.map(shop => (
                  <TableRow key={shop.id}>
                    <TableCell className="font-medium">{shop.name}</TableCell>
                    <TableCell>{shop.contactPerson}</TableCell>
                    <TableCell className="text-right font-semibold text-red-600">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      <Button onClick={() => handleOpenDialog(shop)} size="sm">
                        <CreditCard className="mr-2 h-4 w-4" /> Record Payment
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-headline flex items-center">
            <ShoppingBag className="mr-2 h-5 w-5" /> Recent Payments from Orders
          </CardTitle>
          <CardDescription>A log of the most recent payments collected as part of an order. Date-wise.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Shop</TableHead><TableHead>Order ID</TableHead><TableHead className="text-right">Order Total</TableHead><TableHead className="text-right">Amount Paid</TableHead></TableRow></TableHeader>
            <TableBody>
              {orders.slice(0, 10).map(o => (
                <TableRow key={o.id}>
                  <TableCell>{new Date(o.date).toLocaleString()}</TableCell>
                  <TableCell>{o.shopName}</TableCell>
                  <TableCell className="font-mono text-xs">{o.orderId}</TableCell>
                  <TableCell className="text-right">Rs. {o.totalAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-right font-medium text-green-600">Rs. {(o.amountPaid || 0).toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-headline flex items-center">
            <ReceiptText className="mr-2 h-5 w-5" /> Recent Manual Payments
          </CardTitle>
          <CardDescription>A log of the most recent payments recorded outside of orders.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Shop</TableHead><TableHead>Method</TableHead><TableHead>Recorded By</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
            <TableBody>
              {payments.slice(0, 10).map(p => (
                <TableRow key={p.id}>
                  <TableCell>{new Date(p.date).toLocaleString()}</TableCell>
                  <TableCell>{p.shopName}</TableCell>
                  <TableCell>{p.paymentMethod}</TableCell>
                  <TableCell>{p.recordedByName}</TableCell>
                  <TableCell className="text-right font-medium">Rs. {p.amount.toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment for {selectedShop?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-2">
            <div>
              <Label htmlFor="amount">Amount (Rs.)</Label>
              <Input id="amount" type="number" {...form.register("amount")} placeholder="0.00" />
              {form.formState.errors.amount && <p className="text-sm text-destructive">{form.formState.errors.amount.message}</p>}
            </div>
            <div>
              <Label htmlFor="paymentMethod">Payment Method</Label>
              <Controller
                name="paymentMethod"
                control={form.control}
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger id="paymentMethod"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Online">Online</SelectItem>
                      <SelectItem value="Cheque">Cheque</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div>
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea id="notes" {...form.register("notes")} placeholder="e.g., Cheque #12345" />
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin mr-2" /> : <DollarSign className="mr-2 h-4 w-4" />}
                Confirm Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
