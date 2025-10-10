
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, where, doc, runTransaction, getDoc, Timestamp, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { SubDistributor, Order, Product, DeliveryMan, ReturnedItem, ReceiverAccount } from '@/types';
import { Loader2, PlusCircle, Trash2, ShoppingCart, UserSquare, ArrowLeftRight, Search, CalendarIcon, Wallet, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import { Calendar } from '../ui/calendar';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { receiverAccounts as receiverAccountConstants } from '@/lib/constants';

const returnItemSchema = z.object({
  orderId: z.string().min(1, "Order ID is required."),
  order: z.custom<Order>().optional(),
  productId: z.string().min(1, "Product is required."),
  boxQuantity: z.coerce.number().int().min(1, "At least one box is required."),
  stockType: z.enum(['Damage', 'Expire', 'Fresh'], { required_error: "Stock type is required."}),
  fetchedPrice: z.number().min(0),
  maxReturnable: z.number().min(0),
}).refine(data => data.boxQuantity <= data.maxReturnable, {
  message: "Cannot return more than what was ordered.",
  path: ["boxQuantity"],
});

const returnSchema = z.object({
  sdId: z.string().min(1, "Sub Distributor is required."),
  deliveryManId: z.string().min(1, "Delivery Man is required."),
  date: z.date({ required_error: "Date is required." }),
  sourceAccountId: z.string().min(1, "A source account must be selected."),
  items: z.array(returnItemSchema).min(1, "At least one return item is required."),
});

type ReturnFormValues = z.infer<typeof returnSchema>;

export default function ReturnManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [deliveryMen, setDeliveryMen] = useState<DeliveryMan[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [receiverAccounts, setReceiverAccounts] = useState<ReceiverAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOrderIdChecking, setIsOrderIdChecking] = useState<number | null>(null);
  const [manualTotalReturnValue, setManualTotalReturnValue] = useState(0);

  const form = useForm<ReturnFormValues>({
    resolver: zodResolver(returnSchema),
    defaultValues: { sdId: '', deliveryManId: '', date: new Date(), sourceAccountId: '', items: [] },
  });
  const { control, watch, setValue, getValues, trigger, formState: {errors} } = form;
  const { fields, append, remove, update } = useFieldArray({ control, name: "items" });
  const watchedItems = watch('items');

  const fetchInitialData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [sdsSnap, deliveryMenSnap, productsSnap, accountsSnap] = await Promise.all([
        getDocs(query(collection(db, 'sds'), orderBy('name'))),
        getDocs(query(collection(db, 'deliveryMen'), orderBy('name'))),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'receiverAccounts')),
      ]);
      setSds(sdsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));
      setDeliveryMen(deliveryMenSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DeliveryMan)));
      setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
      setReceiverAccounts(accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as ReceiverAccount)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleOrderIdBlur = async (index: number) => {
    const orderIdValue = getValues(`items.${index}.orderId`);
    const sdId = getValues('sdId');
    if (!orderIdValue || !sdId) {
      toast({ title: "Missing Info", description: "Please select an SD and enter an Order ID.", variant: "destructive" });
      return;
    }
    setIsOrderIdChecking(index);
    try {
      const q = query(collection(db, 'orders'), where('orderId', '==', orderIdValue.trim()), where('sdId', '==', sdId));
      const orderSnap = await getDocs(q);

      if (orderSnap.empty) {
        throw new Error("No matching order found for this SD.");
      }
      const orderData = { id: orderSnap.docs[0].id, ...orderSnap.docs[0].data() } as Order;
      update(index, { ...watchedItems[index], order: orderData, productId: '', boxQuantity: 0, fetchedPrice: 0, maxReturnable: 0, stockType: 'Fresh' });
    } catch (error: any) {
      toast({ title: "Order Not Found", description: error.message, variant: "destructive" });
      update(index, { ...watchedItems[index], order: undefined, productId: '', boxQuantity: 0, fetchedPrice: 0, maxReturnable: 0, stockType: 'Fresh' });
    }
    setIsOrderIdChecking(null);
  };
  
  const handleProductSelection = (index: number, productId: string) => {
    const order = getValues(`items.${index}.order`);
    const orderItem = order?.items.find(item => item.productId === productId);
    if (!orderItem || !order) return;

    const unitPrice = (orderItem.netAmount || 0) / (orderItem.totalBoxes || 1);
    const previouslyReturned = order.returnedItems?.find(ri => ri.productId === productId)?.returnedQuantity || 0;
    const maxReturnable = (orderItem.totalBoxes || 0) - previouslyReturned;

    update(index, {
        ...watchedItems[index],
        productId: productId,
        fetchedPrice: unitPrice,
        maxReturnable: maxReturnable,
        boxQuantity: 1, // Default to 1
        stockType: 'Fresh'
    });
    trigger(`items.${index}.boxQuantity`);
  };

  const calculateTotalValue = useCallback((items: any[]) => {
      return items.reduce((total, item) => {
          const itemTotal = (Number(item.boxQuantity) || 0) * (Number(item.fetchedPrice) || 0);
          return total + itemTotal;
      }, 0);
  }, []);

  const totalReturnValue = useMemo(() => {
    return calculateTotalValue(watchedItems);
  }, [watchedItems, calculateTotalValue]);

  useEffect(() => {
      setManualTotalReturnValue(totalReturnValue);
  }, [totalReturnValue]);
  
  const handleRefreshTotal = () => {
      const currentItems = getValues('items');
      const refreshedTotal = calculateTotalValue(currentItems);
      setManualTotalReturnValue(refreshedTotal);
      toast({ title: "Total Refreshed", description: "The total return value has been recalculated." });
  };

  const onSubmit = async (data: ReturnFormValues) => {
    // Recalculate total value from form data just before submitting to ensure it's fresh
    const finalTotalReturnValue = data.items.reduce((total, item) => {
        return total + ((Number(item.boxQuantity) || 0) * (Number(item.fetchedPrice) || 0));
    }, 0);

    if (finalTotalReturnValue <= 0) {
      toast({ title: "No return value", description: "Total return value must be greater than zero.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);

    try {
      await runTransaction(db, async (transaction) => {
        const sdRef = doc(db, "sds", data.sdId);
        const sourceAccountRef = doc(db, "receiverAccounts", data.sourceAccountId);

        const [sdDoc, sourceAccountDoc] = await Promise.all([
            transaction.get(sdRef),
            transaction.get(sourceAccountRef)
        ]);
        
        if (!sdDoc.exists()) throw new Error("Sub Distributor not found.");
        if (!sourceAccountDoc.exists()) throw new Error("Source KM Account not found.");
        
        const sdData = sdDoc.data() as SubDistributor;
        const sourceAccountData = sourceAccountDoc.data() as ReceiverAccount;
        
        if ((sourceAccountData.balance || 0) < finalTotalReturnValue) {
            throw new Error(`Insufficient funds in ${data.sourceAccountId}. Available: Rs. ${sourceAccountData.balance.toFixed(2)}`);
        }

        for (const item of data.items) {
          const orderRef = doc(db, 'orders', item.order!.id);
          const productRef = doc(db, 'products', item.productId);

          const [orderDoc, productDoc] = await Promise.all([
            transaction.get(orderRef),
            transaction.get(productRef),
          ]);
          if (!orderDoc.exists()) throw new Error(`Order ${item.orderId} not found.`);
          if (!productDoc.exists()) throw new Error(`Product ID ${item.productId} not found.`);

          const orderData = orderDoc.data() as Order;
          const productData = productDoc.data() as Product;

          // Update stock based on return type
          const stockToUpdate: any = {};
          const existingStock = productData.stock || { fresh: 0, damage: 0, expire: 0 };

          if (item.stockType === 'Fresh') {
              stockToUpdate['stock.fresh'] = (existingStock.fresh || 0) + item.boxQuantity;
              stockToUpdate.currentStock = (productData.currentStock || 0) + item.boxQuantity;
          } else if (item.stockType === 'Damage') {
              stockToUpdate['stock.damage'] = (existingStock.damage || 0) + item.boxQuantity;
          } else if (item.stockType === 'Expire') {
              stockToUpdate['stock.expire'] = (existingStock.expire || 0) + item.boxQuantity;
          }
          transaction.update(productRef, stockToUpdate);


          // Update order's returned items
          const newReturnedItems: ReturnedItem[] = [...(orderData.returnedItems || [])];
          const existingReturnIndex = newReturnedItems.findIndex(ri => ri.productId === item.productId && ri.stockType === item.stockType);
          if (existingReturnIndex > -1) {
            newReturnedItems[existingReturnIndex].returnedQuantity += item.boxQuantity;
          } else {
            newReturnedItems.push({ productId: item.productId, returnedQuantity: item.boxQuantity, unitPrice: item.fetchedPrice, stockType: item.stockType });
          }
          transaction.update(orderRef, { returnedItems: newReturnedItems });
        }
        
        // Update SD Wallet and KM Account balances using the fresh total
        const newSdWalletBalance = (sdData.walletBalance || 0) + finalTotalReturnValue;
        const newSourceAccountBalance = (sourceAccountData.balance || 0) - finalTotalReturnValue;
        
        transaction.update(sdRef, { walletBalance: newSdWalletBalance });
        transaction.update(sourceAccountRef, { balance: newSourceAccountBalance });
      });
      toast({ title: "Success!", description: `Return processed. Rs. ${finalTotalReturnValue.toFixed(2)} transferred to SD wallet and debited from KM Account.` });
      form.reset({ sdId: '', deliveryManId: '', date: new Date(), sourceAccountId: '', items: [] });
      fetchInitialData();
    } catch (error: any) {
      toast({ title: 'Transaction Failed', description: error.message, variant: 'destructive' });
    }
    setIsSubmitting(false);
  };
  
  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-xl font-headline flex items-center"><ArrowLeftRight className="mr-2 h-5 w-5 text-primary" /> Returns from SD</CardTitle>
          <CardDescription>Process returns from SDs by linking them to a specific past order.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <Controller name="sdId" control={control} render={({ field }) => (
              <Select onValueChange={field.onChange} value={field.value}>
                <SelectTrigger><ShoppingCart className="mr-2 h-4 w-4" /><SelectValue placeholder="Select SD..." /></SelectTrigger>
                <SelectContent>{sds.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            )} />
            <Controller name="deliveryManId" control={control} render={({ field }) => (
              <Select onValueChange={field.onChange} value={field.value}>
                <SelectTrigger><UserSquare className="mr-2 h-4 w-4" /><SelectValue placeholder="Select Delivery Man..." /></SelectTrigger>
                <SelectContent>{deliveryMen.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent>
              </Select>
            )} />
             <Controller name="date" control={control} render={({ field }) => (
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !field.value && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? format(field.value, 'PPP') : <span>Pick a date</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                        <Calendar mode="single" selected={field.value} onSelect={field.onChange} />
                    </PopoverContent>
                </Popover>
            )} />
            <Controller name="sourceAccountId" control={control} render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger><Wallet className="mr-2 h-4 w-4" /><SelectValue placeholder="Select KM Account..." /></SelectTrigger>
                    <SelectContent>{receiverAccounts.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.id} (Rs. {acc.balance.toFixed(2)})</SelectItem>)}</SelectContent>
                </Select>
            )} />
          </div>
          {errors.sdId && <p className="text-sm text-destructive">{errors.sdId.message}</p>}
          {errors.deliveryManId && <p className="text-sm text-destructive">{errors.deliveryManId.message}</p>}
          {errors.sourceAccountId && <p className="text-sm text-destructive">{errors.sourceAccountId.message}</p>}

          <Card className="border-dashed">
            <CardHeader className="flex flex-row justify-between items-center">
              <CardTitle className="text-lg">Return Items</CardTitle>
              <Button type="button" size="sm" onClick={() => append({ orderId: '', productId: '', boxQuantity: 0, fetchedPrice: 0, maxReturnable: 0, stockType: 'Fresh' })}><PlusCircle className="mr-2 h-4 w-4"/>Add Item</Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Boxes to Return</TableHead>
                    <TableHead>Stock Type</TableHead>
                    <TableHead className="text-right">Return Price/Box</TableHead>
                    <TableHead className="text-right">Item Total</TableHead>
                    <TableHead>Action</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {fields.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center h-24">No items added.</TableCell></TableRow>
                  ) : fields.map((field, index) => {
                    const item = watchedItems[index];
                    const product = products.find(p => p.id === item.productId);
                    const itemTotal = (Number(item.boxQuantity) || 0) * (Number(item.fetchedPrice) || 0);
                    return (
                    <TableRow key={field.id}>
                      <TableCell className="w-48">
                        <div className="flex items-center gap-2">
                          <Input {...form.register(`items.${index}.orderId`)} onBlur={() => handleOrderIdBlur(index)} placeholder="ORD-123456" />
                          {isOrderIdChecking === index && <Loader2 className="animate-spin h-4 w-4" />}
                        </div>
                        {errors.items?.[index]?.orderId && <p className="text-xs text-destructive mt-1">{errors.items[index]?.orderId?.message}</p>}
                      </TableCell>
                      <TableCell className="w-64">
                        <Select onValueChange={(val) => handleProductSelection(index, val)} value={item.productId} disabled={!item.order}>
                          <SelectTrigger><SelectValue placeholder="Select a product..." /></SelectTrigger>
                          <SelectContent>
                            {item.order?.items.map(orderItem => (
                              <SelectItem key={orderItem.productId} value={orderItem.productId}>{orderItem.productName}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {errors.items?.[index]?.productId && <p className="text-xs text-destructive mt-1">{errors.items[index]?.productId?.message}</p>}
                      </TableCell>
                      <TableCell className="w-48">
                        <Input type="number" {...form.register(`items.${index}.boxQuantity`)} min={1} max={item.maxReturnable} />
                        <p className="text-xs text-muted-foreground mt-1">Max: {item.maxReturnable || 0} boxes</p>
                        {errors.items?.[index]?.boxQuantity && <p className="text-xs text-destructive mt-1">{errors.items[index]?.boxQuantity?.message}</p>}
                      </TableCell>
                      <TableCell>
                        <Controller
                            name={`items.${index}.stockType`}
                            control={control}
                            render={({ field }) => (
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Fresh">Fresh</SelectItem>
                                        <SelectItem value="Damage">Damage</SelectItem>
                                        <SelectItem value="Expire">Expire</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        />
                      </TableCell>
                      <TableCell className="text-right">Rs. {item.fetchedPrice.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">Rs. {itemTotal.toFixed(2)}</TableCell>
                      <TableCell><Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                    </TableRow>
                  )})}
                </TableBody>
              </Table>
              {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || (errors.items.root && errors.items.root.message)}</p>}
            </CardContent>
          </Card>
        </CardContent>
        <CardFooter className="flex justify-between items-center">
             <div className="text-lg font-bold flex items-center gap-2">
                Total Return Value:
                <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={handleRefreshTotal}><RefreshCw className="h-4 w-4" /></Button>
                <span className="text-destructive">Rs. {manualTotalReturnValue.toFixed(2)}</span>
            </div>
          <Button type="submit" disabled={isSubmitting || fields.length === 0}>
            {isSubmitting ? <Loader2 className="animate-spin mr-2"/> : null} Process Return & Adjust Wallet
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}

    