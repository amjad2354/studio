
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin } from 'lucide-react';
import type { Shop, Product, Area, Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { processOrder } from '@/ai/flows/process-order-flow';

const orderItemSchema = z.object({
  productId: z.string().min(1),
  productName: z.string(),
  pricingUnit: z.enum(['piece', 'box']),
  quantity: z.coerce.number().int().positive(),
  unitPrice: z.number(),
  totalPrice: z.number(),
});

const newOrderSchema = z.object({
  storeId: z.string().min(1, "Please select a store."),
  areaId: z.string().min(1, "Please select an area."),
  shopId: z.string().min(1, "Please select a shop."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
  paymentType: z.enum(['full', 'credit']),
  amountPaid: z.coerce.number().min(0).optional(),
});
type NewOrderFormValues = z.infer<typeof newOrderSchema>;

export default function NewOrderView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [areas, setAreas] = useState<Area[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isShopsLoading, setIsShopsLoading] = useState(false);
  const [isProductsLoading, setIsProductsLoading] = useState(false);

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { shopId: '', items: [], paymentType: 'full', amountPaid: 0, areaId: '', storeId: '' },
  });
  const { register, control, watch, setValue, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  
  const watchItems = watch('items');
  const watchPaymentType = watch('paymentType');
  const watchStoreId = watch('storeId');
  const watchAreaId = watch('areaId');

  const summary = useMemo(() => {
    const subtotal = watchItems.reduce((acc, item) => acc + (item.totalPrice || 0), 0);
    const discount = 0;
    const totalAmount = subtotal - discount;
    return { subtotal, discount, totalAmount };
  }, [watchItems]);

  useEffect(() => {
    if (watchPaymentType === 'full') {
        setValue('amountPaid', summary.totalAmount);
    }
  }, [watchPaymentType, summary.totalAmount, setValue]);

  const fetchMasterData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [areasSnap, storesSnap] = await Promise.all([
        getDocs(collection(db, "areas")),
        getDocs(collection(db, "stores"))
      ]);
      setAreas(areasSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Area)));
      setStores(storesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store)));
    } catch (error: any) {
      console.error("Error fetching master data:", error);
      toast({ title: "Error", description: `Could not fetch areas and stores: ${error.message}`, variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchMasterData();
  }, [fetchMasterData]);

  useEffect(() => {
    if (!watchAreaId) {
        setShops([]);
        setValue('shopId', '');
        return;
    }
    const fetchShopsByArea = async () => {
        setIsShopsLoading(true);
        try {
            const shopsQuery = query(collection(db, "shops"), where("areaId", "==", watchAreaId));
            const shopsSnap = await getDocs(shopsQuery);
            setShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        } catch (error) {
            console.error("Error fetching shops:", error);
            toast({ title: "Error fetching shops", description: "Could not load shops for the selected area.", variant: "destructive" });
        }
        setIsShopsLoading(false);
    };
    fetchShopsByArea();
  }, [watchAreaId, setValue, toast]);
  
  useEffect(() => {
    if (!watchStoreId) {
        setProducts([]);
        setValue('items', []);
        return;
    }
    const fetchProductsByStore = async () => {
        setIsProductsLoading(true);
        try {
            const productsQuery = query(collection(db, "products"), where("assignedStoreId", "==", watchStoreId));
            const productsSnap = await getDocs(productsQuery);
            setProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
        } catch (error) {
            console.error("Error fetching products:", error);
            toast({ title: "Error fetching products", description: "Could not load products for the selected store.", variant: "destructive" });
        }
        setIsProductsLoading(false);
    };
    fetchProductsByStore();
  }, [watchStoreId, setValue, toast]);
  
  const handleAddProduct = () => {
      if (products.length === 0) {
        toast({ title: "No Products", description: "There are no products available from your selected store.", variant: "destructive"});
        return;
      };
      const firstProduct = products[0];
      append({
          productId: firstProduct.id,
          productName: firstProduct.name,
          quantity: 1,
          pricingUnit: 'piece',
          unitPrice: firstProduct.pricePerPiece,
          totalPrice: firstProduct.pricePerPiece
      });
  }

  const handleProductChange = (index: number, productId: string) => {
    const product = products.find(p => p.id === productId);
    if (product) {
        const currentItem = watch(`items.${index}`);
        const newUnitPrice = currentItem.pricingUnit === 'box' ? product.pricePerBox : product.pricePerPiece;
        setValue(`items.${index}.productName`, product.name);
        setValue(`items.${index}.productId`, product.id);
        setValue(`items.${index}.unitPrice`, newUnitPrice);
        setValue(`items.${index}.totalPrice`, newUnitPrice * currentItem.quantity);
    }
  };

  const handleUnitChange = (index: number, newUnit: 'piece' | 'box') => {
      const currentItem = watch(`items.${index}`);
      const product = products.find(p => p.id === currentItem.productId);
      if(product) {
          const newUnitPrice = newUnit === 'box' ? product.pricePerBox : product.pricePerPiece;
          setValue(`items.${index}.pricingUnit`, newUnit);
          setValue(`items.${index}.unitPrice`, newUnitPrice);
          setValue(`items.${index}.totalPrice`, newUnitPrice * currentItem.quantity);
      }
  }

  const handleQuantityChange = (index: number, quantity: number) => {
      const currentItem = watch(`items.${index}`);
      setValue(`items.${index}.quantity`, quantity);
      setValue(`items.${index}.totalPrice`, (currentItem.unitPrice || 0) * quantity);
  }

  const onSubmit = async (data: NewOrderFormValues) => {
    if (!currentUser) return;
    setIsSubmitting(true);
    try {
        const selectedShop = shops.find(s => s.id === data.shopId);
        if (!selectedShop) throw new Error("Shop not found");

        await processOrder({
            ...data,
            orderBookerId: currentUser.uid,
            orderBookerName: currentUser.displayName || '',
            shopId: selectedShop.id,
            shopName: selectedShop.name,
            storeId: data.storeId,
            subtotal: summary.subtotal,
            discount: summary.discount,
            totalAmount: summary.totalAmount,
            amountPaid: data.paymentType === 'full' ? summary.totalAmount : (data.amountPaid || 0),
        });

        toast({title: "Success", description: "Order has been created successfully."});
        form.reset();
    } catch (error: any) {
        console.error("Order submission error:", error);
        toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading order form...</p></div>;
  }
  
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><PlusCircle className="mr-2 h-6 w-6 text-primary" /> New Order</CardTitle>
          <CardDescription>Select a store and an area to begin creating an order.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <Label htmlFor="storeId">Select Store</Label>
                 <Controller name="storeId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger><Landmark className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Choose a store..." /></SelectTrigger>
                    <SelectContent>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                 )} />
                 {errors.storeId && <p className="text-sm text-destructive mt-1">{errors.storeId.message}</p>}
              </div>
               <div>
                <Label htmlFor="areaId">Select Area</Label>
                 <Controller name="areaId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger><MapPin className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Choose an area..." /></SelectTrigger>
                    <SelectContent>{areas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                  </Select>
                 )} />
                 {errors.areaId && <p className="text-sm text-destructive mt-1">{errors.areaId.message}</p>}
              </div>
          </div>
          <div>
            <Label htmlFor="shopId">Select Shop</Label>
            <Controller name="shopId" control={control} render={({ field }) => (
              <Select onValueChange={field.onChange} value={field.value} disabled={!watchAreaId || isShopsLoading}>
                <SelectTrigger>
                  <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                  <SelectValue placeholder={isShopsLoading ? "Loading shops..." : "Choose a shop..."} />
                </SelectTrigger>
                <SelectContent>{shops.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            )} />
            {errors.shopId && <p className="text-sm text-destructive mt-1">{errors.shopId.message}</p>}
          </div>

          <Card className={!watchStoreId ? 'opacity-50 pointer-events-none' : ''}>
            <CardHeader><CardTitle className="text-lg flex items-center justify-between">Order Items <Button type="button" size="sm" onClick={handleAddProduct} disabled={!watchStoreId || isProductsLoading}><PlusCircle className="mr-2 h-4 w-4"/>{isProductsLoading ? "Loading..." : "Add Product"}</Button></CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Unit</TableHead><TableHead>Qty</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {fields.map((field, index) => (
                    <TableRow key={field.id}>
                      <TableCell>
                        <Controller
                            name={`items.${index}.productId`}
                            control={control}
                            render={({field}) => (
                                <Select value={field.value} onValueChange={(v) => handleProductChange(index, v)}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        {products.map(p=><SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                      </TableCell>
                      <TableCell>
                         <Controller
                            name={`items.${index}.pricingUnit`}
                            control={control}
                            render={({field}) => (
                                <Select value={field.value} onValueChange={(v) => handleUnitChange(index, v as any)}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="piece">Piece</SelectItem>
                                        <SelectItem value="box">Box</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        />
                      </TableCell>
                      <TableCell>
                        <Controller
                            name={`items.${index}.quantity`}
                            control={control}
                            render={({field}) => (
                                <Input type="number" {...field} onChange={e=>handleQuantityChange(index, parseInt(e.target.value) || 0)} min={1}/>
                            )}
                        />
                      </TableCell>
                      <TableCell className="text-right font-medium">Rs. {(watch(`items.${index}.totalPrice`) || 0).toFixed(2)}</TableCell>
                      <TableCell><Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4"/></Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || errors.items.root?.message}</p>}
            </CardContent>
          </Card>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <Label>Payment Method</Label>
              <Controller name="paymentType" control={control} render={({ field }) => (
                <RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-4 mt-2">
                  <div className="flex items-center space-x-2"><RadioGroupItem value="full" id="full" /><Label htmlFor="full">Full Payment</Label></div>
                  <div className="flex items-center space-x-2"><RadioGroupItem value="credit" id="credit" /><Label htmlFor="credit">Credit</Label></div>
                </RadioGroup>
              )} />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between items-center"><span className="text-muted-foreground">Discount</span><span className="text-green-600">- Rs. {summary.discount.toFixed(2)}</span></div>
              <div className="flex justify-between items-center font-bold text-lg"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div>
              {watchPaymentType === 'credit' && (
                  <div>
                      <Label htmlFor="amountPaid">Amount Paid Now</Label>
                      <Input id="amountPaid" type="number" {...register('amountPaid')} placeholder="0.00" />
                  </div>
              )}
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin"/> Processing...</> : <><ShoppingCart className="mr-2 h-5 w-5"/> Create Order</>}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}

    