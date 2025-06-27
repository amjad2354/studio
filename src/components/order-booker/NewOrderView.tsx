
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
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, Percent } from 'lucide-react';
import type { Shop, Product, Store, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs } from 'firebase/firestore';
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
  shopId: z.string().min(1, "Please select a shop."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
  paymentType: z.enum(['full', 'credit']),
  amountPaid: z.coerce.number().min(0).optional(),
  discountPercentage: z.coerce.number().min(0, "Discount cannot be negative.").max(2, "Discount cannot exceed 2%.").optional(),
});
type NewOrderFormValues = z.infer<typeof newOrderSchema>;

export default function NewOrderView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [allShops, setAllShops] = useState<Shop[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);

  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { shopId: '', items: [], paymentType: 'full', amountPaid: 0, discountPercentage: 0 },
  });
  const { register, control, watch, setValue, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  
  const watchItems = watch('items');
  const watchPaymentType = watch('paymentType');
  const watchDiscount = watch('discountPercentage');

  const summary = useMemo(() => {
    const subtotal = watchItems.reduce((acc, item) => acc + (item.totalPrice || 0), 0);
    const discountAmount = subtotal * ((watchDiscount || 0) / 100);
    const totalAmount = subtotal - discountAmount;
    return { subtotal, totalAmount, discountAmount };
  }, [watchItems, watchDiscount]);

  const filteredShops = useMemo(() => {
    if (!selectedAreaId) return [];
    return allShops.filter(shop => shop.areaId === selectedAreaId);
  }, [allShops, selectedAreaId]);

  const filteredProducts = useMemo(() => {
    if (!selectedStoreId) return [];
    return allProducts.filter(product => product.assignedStoreId === selectedStoreId);
  }, [allProducts, selectedStoreId]);


  useEffect(() => {
    if (watchPaymentType === 'full') {
        setValue('amountPaid', summary.totalAmount);
    }
  }, [watchPaymentType, summary.totalAmount, setValue]);
  

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [shopsSnap, productsSnap, storesSnap, areasSnap] = await Promise.all([
          getDocs(collection(db, "shops")),
          getDocs(collection(db, "products")),
          getDocs(collection(db, "stores")),
          getDocs(collection(db, "areas")),
        ]);
        
        setAllShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        setAllProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
        setStores(storesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store)));
        setAreas(areasSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Area)));

      } catch (error: any) {
        console.error("Error fetching data:", error);
        toast({ title: "Data Loading Error", description: `Could not load required data: ${error.message}`, variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [currentUser, toast]);
  
  const handleAddProduct = () => {
      if (filteredProducts.length === 0) {
        toast({ title: "No Products Available", description: "Please select a store to see available products.", variant: "destructive"});
        return;
      };
      const firstProduct = filteredProducts[0];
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
    const product = filteredProducts.find(p => p.id === productId);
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
      const product = filteredProducts.find(p => p.id === currentItem.productId);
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
    if (!currentUser || !selectedStoreId) {
        toast({title: "Cannot Create Order", description: "Missing user authentication or store selection.", variant: "destructive"});
        return;
    };
    setIsSubmitting(true);
    try {
        const selectedShop = allShops.find(s => s.id === data.shopId);
        if (!selectedShop) throw new Error("Shop not found");

        await processOrder({
            ...data,
            orderBookerId: currentUser.uid,
            orderBookerName: currentUser.displayName || '',
            shopId: selectedShop.id,
            shopName: selectedShop.name,
            storeId: selectedStoreId,
            subtotal: summary.subtotal,
            discountPercentage: data.discountPercentage,
            discountAmount: summary.discountAmount,
            totalAmount: summary.totalAmount,
            amountPaid: data.paymentType === 'full' ? summary.totalAmount : (data.amountPaid || 0),
        });

        toast({title: "Success", description: "Order has been created successfully."});
        form.reset();
        setSelectedAreaId('');
        setSelectedStoreId('');
    } catch (error: any) {
        console.error("Order submission error:", error);
        toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading data...</p></div>;
  }
  
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><PlusCircle className="mr-2 h-6 w-6 text-primary" /> New Order</CardTitle>
          <CardDescription>
            Select a store and area to begin creating an order.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                  <Label>Select Store</Label>
                  <Select onValueChange={setSelectedStoreId} value={selectedStoreId}>
                      <SelectTrigger>
                          <Landmark className="mr-2 h-4 w-4 text-muted-foreground"/>
                          <SelectValue placeholder="Choose a store..." />
                      </SelectTrigger>
                      <SelectContent>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
              </div>
              <div>
                  <Label>Select Area</Label>
                   <Select onValueChange={setSelectedAreaId} value={selectedAreaId}>
                      <SelectTrigger>
                          <MapPin className="mr-2 h-4 w-4 text-muted-foreground"/>
                          <SelectValue placeholder="Choose an area..." />
                      </SelectTrigger>
                      <SelectContent>{areas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                  </Select>
              </div>
              <div>
                <Label htmlFor="shopId">Select Shop</Label>
                <Controller name="shopId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value} disabled={!selectedAreaId}>
                    <SelectTrigger>
                      <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                      <SelectValue placeholder={filteredShops.length > 0 ? "Choose a shop..." : "No shops in area"} />
                    </SelectTrigger>
                    <SelectContent>{filteredShops.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                )} />
                {errors.shopId && <p className="text-sm text-destructive mt-1">{errors.shopId.message}</p>}
              </div>
          </div>

          <Card className="mt-6">
              <CardHeader><CardTitle className="text-lg flex items-center justify-between">Order Items <Button type="button" size="sm" onClick={handleAddProduct} disabled={!selectedStoreId}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button></CardTitle></CardHeader>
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
                                          {filteredProducts.map(p=><SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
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
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
              <div>
                <Label>Payment Method</Label>
                <Controller name="paymentType" control={control} render={({ field }) => (
                  <RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-4 mt-2">
                    <div className="flex items-center space-x-2"><RadioGroupItem value="full" id="full" /><Label htmlFor="full">Full Payment</Label></div>
                    <div className="flex items-center space-x-2"><RadioGroupItem value="credit" id="credit" /><Label htmlFor="credit">Credit</Label></div>
                  </RadioGroup>
                )} />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div>
                
                 <div>
                    <Label htmlFor="discountPercentage">Discount (%)</Label>
                    <div className="relative">
                        <Percent className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/>
                        <Input id="discountPercentage" type="number" step="0.1" {...register('discountPercentage')} placeholder="0" className="pl-8"/>
                    </div>
                    {errors.discountPercentage && <p className="text-sm text-destructive mt-1">{errors.discountPercentage.message}</p>}
                 </div>

                <div className="flex justify-between items-center text-muted-foreground">
                    <span>Discount Amount</span>
                    <span>- Rs. {summary.discountAmount.toFixed(2)}</span>
                </div>
                
                <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div>
                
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
