
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, PackageSearch } from 'lucide-react';
import type { Shop, Product, Store, Area, Order } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where, runTransaction, doc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Timestamp } from 'firebase/firestore';


const orderItemSchema = z.object({
  productId: z.string().min(1, "Product must be selected."),
  productName: z.string(),
  pricingUnit: z.enum(['piece', 'box']),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
  unitPrice: z.number(),
  totalPrice: z.number(),
});

const newOrderSchema = z.object({
  storeId: z.string().min(1, "Please select a store."),
  areaId: z.string().min(1, "Please select an area."),
  shopId: z.string().min(1, "Please select a shop."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
});

type NewOrderFormValues = z.infer<typeof newOrderSchema>;

export default function NewOrderView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [stores, setStores] = useState<Store[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [availableShops, setAvailableShops] = useState<Shop[]>([]);
  const [availableProducts, setAvailableProducts] = useState<Product[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [isLoadingShops, setIsLoadingShops] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { storeId: '', areaId: '', shopId: '', items: [] },
  });
  const { control, watch, setValue, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  
  const watchItems = watch('items');
  const watchStoreId = watch('storeId');
  const watchAreaId = watch('areaId');

  useEffect(() => {
    const fetchMasterData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [storesSnap, areasSnap] = await Promise.all([
          getDocs(collection(db, "stores")),
          getDocs(collection(db, "areas")),
        ]);
        
        setStores(storesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store)));
        setAreas(areasSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Area)));

      } catch (error: any) {
        toast({ title: "Data Loading Error", description: `Could not load stores and areas: ${error.message}`, variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchMasterData();
  }, [currentUser, toast]);

  useEffect(() => {
    setValue('items', []); 
    setAvailableProducts([]);
    if (!watchStoreId) return;

    const fetchProducts = async () => {
        setIsLoadingProducts(true);
        try {
            const productsSnap = await getDocs(query(collection(db, "products"), where("assignedStoreId", "==", watchStoreId)));
            setAvailableProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
        } catch (error) {
            toast({ title: "Product Loading Error", description: "Failed to load products for the selected store.", variant: "destructive"});
        } finally {
            setIsLoadingProducts(false);
        }
    };
    fetchProducts();
  }, [watchStoreId, setValue, toast]);
  
  useEffect(() => {
    setValue('shopId', '');
    setAvailableShops([]);
    if (!watchAreaId) return;

    const fetchShops = async () => {
        setIsLoadingShops(true);
        try {
            const shopsSnap = await getDocs(query(collection(db, "shops"), where("areaId", "==", watchAreaId)));
            setAvailableShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        } catch (error) {
            toast({ title: "Shop Loading Error", description: "Failed to load shops for the selected area.", variant: "destructive"});
        } finally {
            setIsLoadingShops(false);
        }
    };
    fetchShops();
  }, [watchAreaId, setValue, toast]);


  const summary = useMemo(() => {
    const subtotal = watchItems.reduce((acc, item) => acc + (item.totalPrice || 0), 0);
    return { subtotal, totalAmount: subtotal };
  }, [watchItems]);
  
  const handleAddProduct = () => {
      if (availableProducts.length === 0) {
        toast({ title: "No Products Available", description: "Select a store to see its products.", variant: "destructive"});
        return;
      };
      const firstProduct = availableProducts[0];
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
    const product = availableProducts.find(p => p.id === productId);
    if (product) {
        const currentItem = watch(`items.${index}`);
        const newUnitPrice = currentItem.pricingUnit === 'box' ? product.pricePerBox : product.pricePerPiece;
        setValue(`items.${index}.productName`, product.name);
        setValue(`items.${index}.productId`, product.id, { shouldValidate: true });
        setValue(`items.${index}.unitPrice`, newUnitPrice);
        setValue(`items.${index}.totalPrice`, newUnitPrice * currentItem.quantity);
    }
  };

  const handleUnitChange = (index: number, newUnit: 'piece' | 'box') => {
      const currentItem = watch(`items.${index}`);
      const product = availableProducts.find(p => p.id === currentItem.productId);
      if(product) {
          const newUnitPrice = newUnit === 'box' ? product.pricePerBox : product.pricePerPiece;
          setValue(`items.${index}.pricingUnit`, newUnit);
          setValue(`items.${index}.unitPrice`, newUnitPrice);
          setValue(`items.${index}.totalPrice`, newUnitPrice * currentItem.quantity);
      }
  }

  const handleQuantityChange = (index: number, quantityStr: string) => {
      const quantity = parseInt(quantityStr) || 0;
      const currentItem = watch(`items.${index}`);
      setValue(`items.${index}.quantity`, quantity, { shouldValidate: true });
      setValue(`items.${index}.totalPrice`, (currentItem.unitPrice || 0) * quantity);
  }

  const onSubmit = async (data: NewOrderFormValues) => {
    if (!currentUser) {
        toast({title: "Cannot Create Order", description: "You must be logged in.", variant: "destructive"});
        return;
    };
    setIsSubmitting(true);
    
    try {
        const selectedShop = availableShops.find(s => s.id === data.shopId);
        if (!selectedShop) throw new Error("Selected shop not found.");

        await runTransaction(db, async (transaction) => {
            const productUpdates: { ref: any, newStock: number }[] = [];
            
            for (const item of data.items) {
                const productRef = doc(db, "products", item.productId);
                const productDoc = await transaction.get(productRef);
                if (!productDoc.exists()) {
                    throw new Error(`Product with ID ${item.productId} not found.`);
                }
                const productData = productDoc.data() as Product;
                const piecesPerBox = productData.piecesPerBox || 1;
                const piecesRequested = item.pricingUnit === 'box' ? item.quantity * piecesPerBox : item.quantity;
                
                if (productData.currentStock < piecesRequested) {
                    throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} pieces, Requested: ${piecesRequested} pieces`);
                }
                const newStock = productData.currentStock - piecesRequested;
                productUpdates.push({ ref: productRef, newStock });
            }

            // Apply product stock updates
            for (const { ref, newStock } of productUpdates) {
                transaction.update(ref, { currentStock: newStock });
            }

            // Update shop outstanding amount
            const shopRef = doc(db, "shops", selectedShop.id);
            const shopDoc = await transaction.get(shopRef);
            if (!shopDoc.exists()) throw new Error(`Shop with ID ${selectedShop.id} not found.`);
            const shopData = shopDoc.data() as Shop;
            const newOutstandingAmount = (shopData.outstandingAmount || 0) + summary.totalAmount;
            transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });

            // Create the order document
            const orderDocRef = doc(collection(db, "orders"));
            const finalOrder: Omit<Order, 'id'> = {
                orderId: `ORD-${orderDocRef.id.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
                orderBookerId: currentUser.uid,
                orderBookerName: currentUser.displayName || '',
                shopId: selectedShop.id,
                shopName: selectedShop.name,
                storeId: data.storeId,
                date: new Date().toISOString(),
                items: data.items,
                paymentType: 'credit',
                subtotal: summary.subtotal,
                totalAmount: summary.totalAmount,
                amountPaid: 0,
                outstandingAmountForThisOrder: summary.totalAmount,
            };
            transaction.set(orderDocRef, finalOrder);
        });

        toast({title: "Success", description: `Order for ${selectedShop.name} has been created.`});
        form.reset({ storeId: data.storeId, areaId: data.areaId, shopId: '', items: [] });
    } catch (error: any) {
        console.error("Order submission error:", error);
        toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading...</p></div>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><PlusCircle className="mr-2 h-6 w-6 text-primary" /> New Order</CardTitle>
          <CardDescription>Select a store, area, and shop to begin creating an order.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="storeId">1. Select Store</Label>
                <Controller name="storeId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value} >
                    <SelectTrigger id="storeId"><Landmark className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Choose a store..." /></SelectTrigger>
                    <SelectContent>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                )} />
                {errors.storeId && <p className="text-sm text-destructive mt-1">{errors.storeId.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="areaId">2. Select Area</Label>
                <Controller name="areaId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value} >
                    <SelectTrigger id="areaId"><MapPin className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Choose an area..." /></SelectTrigger>
                    <SelectContent>{areas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                  </Select>
                )} />
                {errors.areaId && <p className="text-sm text-destructive mt-1">{errors.areaId.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="shopId" className={!watchAreaId ? 'text-muted-foreground' : ''}>3. Select Shop</Label>
                <Controller name="shopId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value} disabled={!watchAreaId || isLoadingShops}>
                    <SelectTrigger id="shopId">
                        <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                        <SelectValue placeholder={isLoadingShops ? "Loading shops..." : "Choose a shop..."} />
                    </SelectTrigger>
                    <SelectContent>{availableShops.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                )} />
                {errors.shopId && <p className="text-sm text-destructive mt-1">{errors.shopId.message}</p>}
              </div>
          </div>

          <Card className="mt-6 border-dashed">
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                    Order Items
                    <Button type="button" size="sm" onClick={handleAddProduct} disabled={!watchStoreId || isLoadingProducts}>
                        {isLoadingProducts ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <PlusCircle className="mr-2 h-4 w-4"/>}
                        Add Product
                    </Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead className="w-2/5">Product</TableHead><TableHead>Unit</TableHead><TableHead>Qty</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {fields.length === 0 ? (
                        <TableRow><TableCell colSpan={5} className="text-center h-24 text-muted-foreground">
                            <PackageSearch className="mx-auto h-8 w-8 mb-2"/>
                            {watchStoreId ? 'No products in this order yet. Click "Add Product".' : 'Select a store to add products.'}
                        </TableCell></TableRow>
                      ) : (
                        fields.map((field, index) => (
                          <TableRow key={field.id}>
                            <TableCell className="min-w-[200px]">
                              <Controller name={`items.${index}.productId`} control={control} render={({field}) => (
                                <Select value={field.value} onValueChange={(v) => handleProductChange(index, v)}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        {availableProducts.map(p=><SelectItem key={p.id} value={p.id}>{p.name} ({p.currentStock} pcs)</SelectItem>)}
                                    </SelectContent>
                                </Select>
                              )}/>
                            </TableCell>
                            <TableCell className="min-w-[120px]">
                              <Controller name={`items.${index}.pricingUnit`} control={control} render={({field}) => (
                                <Select value={field.value} onValueChange={(v) => handleUnitChange(index, v as any)}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="piece">Piece</SelectItem>
                                        <SelectItem value="box">Box</SelectItem>
                                    </SelectContent>
                                </Select>
                              )}/>
                            </TableCell>
                            <TableCell className="min-w-[100px]">
                                <Input type="number" value={watch(`items.${index}.quantity`)} onChange={e=>handleQuantityChange(index, e.target.value)} min={1}/>
                            </TableCell>
                            <TableCell className="text-right font-medium min-w-[120px]">Rs. {(watch(`items.${index}.totalPrice`) || 0).toFixed(2)}</TableCell>
                            <TableCell><Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4"/></Button></TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
                {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || errors.items.root?.message}</p>}
              </CardContent>
            </Card>
            
            {watchItems.length > 0 && (
              <div className="flex justify-end mt-6">
                <div className="w-full max-w-sm space-y-2">
                  <div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div>
                </div>
              </div>
            )}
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
