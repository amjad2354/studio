
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { useForm, useFieldArray, SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { PlusCircle, Trash2, Truck, DollarSign, Printer, Search, ShoppingBag, Store as StoreIcon, Loader2 } from 'lucide-react';
import type { Product, Shop, Store, DeliveryItem, Delivery, UserProfile } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { calculateOutstandingAmount as genAiCalculateOutstandingAmount } from '@/ai/flows/calculate-outstanding-amount';
import { calculateInventory as genAiCalculateInventory } from '@/ai/flows/calculate-inventory';
import { collection, getDocs, doc, getDoc, addDoc, updateDoc, runTransaction, Timestamp, where, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import BillView from './BillView';

const deliveryItemSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  productName: z.string(),
  quantity: z.coerce.number().int().positive("Quantity must be a positive integer"),
  unitPrice: z.coerce.number(),
  totalPrice: z.coerce.number(),
});

const deliveryFormSchema = z.object({
  storeId: z.string().min(1, "Store selection is required"),
  shopId: z.string().min(1, "Shop selection is required"),
  paymentType: z.enum(['full', 'credit'], { required_error: "Payment type is required" }),
  items: z.array(deliveryItemSchema).min(1, "At least one item must be added to the delivery"),
  totalAmount: z.coerce.number(),
  amountPaid: z.coerce.number().nonnegative("Amount paid cannot be negative").optional(),
}).refine(data => {
    if (data.paymentType === 'credit' && data.amountPaid !== undefined) {
        return data.amountPaid <= data.totalAmount;
    }
    return true;
}, {
    message: "Amount paid cannot exceed total amount for credit payment.",
    path: ["amountPaid"],
});


type DeliveryFormValues = z.infer<typeof deliveryFormSchema>;

export default function DeliveryInterface() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [allProducts, setAllProducts] = useState<Product[]>([]); // All products from DB
  const [shops, setShops] = useState<Shop[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreProducts, setSelectedStoreProducts] = useState<Product[]>([]); // Products available in selected store (currently all with stock > 0)
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generatedBill, setGeneratedBill] = useState<Delivery | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  const form = useForm<DeliveryFormValues>({
    resolver: zodResolver(deliveryFormSchema),
    defaultValues: {
      storeId: "",
      shopId: "",
      paymentType: "full",
      items: [],
      totalAmount: 0,
      amountPaid: 0,
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchItems = form.watch("items");
  const watchStoreId = form.watch("storeId");
  const watchPaymentType = form.watch("paymentType");

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const storesSnapshot = await getDocs(collection(db, "stores"));
        const fetchedStores = storesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
        setStores(fetchedStores);
        if (fetchedStores.length > 0 && !watchStoreId) {
           form.setValue("storeId", fetchedStores[0].id);
        }

        const shopsSnapshot = await getDocs(collection(db, "shops"));
        setShops(shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        
        const productsSnapshot = await getDocs(collection(db, "products"));
        const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        setAllProducts(fetchedProducts);

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch necessary data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, form, watchStoreId]);

  useEffect(() => {
    if (watchStoreId && allProducts.length > 0) {
      // For now, assume all products can be in any store, filter by stock > 0
      // In a real app, stores would have specific inventories.
      setSelectedStoreProducts(allProducts.filter(p => p.currentStock > 0));
    } else {
      setSelectedStoreProducts([]);
    }
  }, [watchStoreId, allProducts]);


  const calculateTotalAmount = useCallback(() => {
    const total = watchItems.reduce((sum, item) => sum + (item.totalPrice || 0), 0);
    form.setValue("totalAmount", total);
    if (watchPaymentType === 'full') {
      form.setValue("amountPaid", total);
    }
  }, [watchItems, form, watchPaymentType]);

  useEffect(() => {
    calculateTotalAmount();
  }, [watchItems, calculateTotalAmount, watchPaymentType]);

  const handleAddProductItem = () => {
    const availableProductsToAdd = selectedStoreProducts.filter(
      p => !watchItems.some(item => item.productId === p.id) && p.currentStock > 0
    );

    if (availableProductsToAdd.length > 0) {
      // const firstProduct = availableProductsToAdd[0]; // This might add the same product if not careful
      append({ 
        productId: "", 
        productName: "",
        quantity: 1, 
        unitPrice: 0, 
        totalPrice: 0 
      });
    } else {
      toast({ title: "No More Products", description: "All available products from the store have been added or are out of stock.", variant: "default" });
    }
  };

  const handleProductChange = (index: number, productId: string) => {
    const product = allProducts.find(p => p.id === productId); // Use allProducts to find details
    if (product) {
      const currentItem = watchItems[index];
      const quantity = currentItem.quantity || 1;
      if (quantity > product.currentStock) {
          toast({title: "Stock Alert", description: `Selected quantity for ${product.name} exceeds available stock (${product.currentStock}).`, variant: "destructive"});
           update(index, {
            ...currentItem,
            productId: product.id,
            productName: product.name,
            unitPrice: product.price,
            quantity: product.currentStock, // Set to max available
            totalPrice: product.price * product.currentStock,
          });
      } else {
           update(index, {
            ...currentItem,
            productId: product.id,
            productName: product.name,
            unitPrice: product.price,
            totalPrice: product.price * quantity,
          });
      }
    }
  };
  
  const handleQuantityChange = (index: number, quantity: number) => {
    const item = watchItems[index];
    if (item && item.unitPrice) {
      const product = allProducts.find(p => p.id === item.productId);
      if (product && quantity > product.currentStock) {
        toast({ title: "Stock Alert", description: `Only ${product.currentStock} units of ${product.name} available. Adjusting quantity.`, variant: "destructive"});
        update(index, { ...item, quantity: product.currentStock, totalPrice: product.currentStock * item.unitPrice });
      } else if (quantity <=0) {
        toast({ title: "Invalid Quantity", description: `Quantity must be positive.`, variant: "destructive"});
        update(index, { ...item, quantity: 1, totalPrice: 1 * item.unitPrice });
      }
      else {
         update(index, { ...item, quantity, totalPrice: quantity * item.unitPrice });
      }
    }
  };

  const onSubmit: SubmitHandler<DeliveryFormValues> = async (data) => {
    if (!currentUser || !currentUser.uid) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);

    const selectedShop = shops.find(s => s.id === data.shopId);
    if (!selectedShop) {
      toast({ title: "Error", description: "Selected shop not found.", variant: "destructive" });
      setIsSubmitting(false);
      return;
    }

    for (const item of data.items) {
        const product = allProducts.find(p => p.id === item.productId);
        if (!product || item.quantity > product.currentStock) {
            toast({ title: "Stock Issue", description: `Not enough stock for ${item.productName}. Available: ${product?.currentStock || 0}. Required: ${item.quantity}`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
    }


    let deliveryRecordId = "";
    let newShopOutstandingAmount = selectedShop.outstandingAmount || 0;

    try {
      const outstandingAmountInput = {
        shopId: data.shopId,
        distributorId: currentUser.uid,
        amount: data.totalAmount,
        paymentType: data.paymentType,
        previousOutstandingAmount: selectedShop.outstandingAmount || 0,
      };
      const outstandingResult = await genAiCalculateOutstandingAmount(outstandingAmountInput);
      newShopOutstandingAmount = outstandingResult.newOutstandingAmount;

      // Fetch current inventory for products involved in this delivery
      const productIdsInDelivery = data.items.map(item => item.productId);
      const currentInventoryForFlow: Record<string, number> = {};
      for (const pid of productIdsInDelivery) {
        const product = allProducts.find(p => p.id === pid);
        if (product) {
            currentInventoryForFlow[pid] = product.currentStock;
        }
      }
      
      const inventoryUpdateInput = {
        storeId: data.storeId, 
        deliveries: data.items.map(item => ({
          productId: item.productId,
          shopId: data.shopId,
          quantity: item.quantity,
          paymentType: data.paymentType,
          amountPaid: data.paymentType === 'full' ? item.totalPrice : (data.amountPaid && data.items.length === 1 ? data.amountPaid : 0),
        })),
        currentInventory: currentInventoryForFlow, // Use specific products' current stock
        outstandingAmounts: { [data.shopId]: selectedShop.outstandingAmount || 0 } 
      };
      const inventoryResult = await genAiCalculateInventory(inventoryUpdateInput);
        
      await runTransaction(db, async (transaction) => {
        for (const item of data.items) {
          const productRef = doc(db, "products", item.productId);
          const newStock = inventoryResult.updatedInventory[item.productId];
          if (newStock === undefined || newStock < 0) {
            throw new Error(`Calculated invalid stock for ${item.productName}.`);
          }
          transaction.update(productRef, { currentStock: newStock });
        }

        const shopRef = doc(db, "shops", data.shopId);
        transaction.update(shopRef, { outstandingAmount: newShopOutstandingAmount });

        const deliveryDocRef = doc(collection(db, "deliveries"));
        deliveryRecordId = deliveryDocRef.id;
        const outstandingForThisDelivery = data.paymentType === 'credit' ? data.totalAmount - (data.amountPaid || 0) : 0;
        
        const deliveryDataToSave = {
          distributorId: currentUser.uid,
          distributorName: currentUser.displayName || 'N/A',
          shopId: data.shopId,
          shopName: selectedShop.name,
          storeId: data.storeId, // Save storeId
          date: Timestamp.now().toDate().toISOString(),
          items: data.items.map(i => ({...i})), 
          paymentType: data.paymentType,
          totalAmount: data.totalAmount,
          amountPaid: data.paymentType === 'full' ? data.totalAmount : (data.amountPaid || 0),
          outstandingAmountForThisDelivery: outstandingForThisDelivery,
          deliveryId: `DEL-${deliveryRecordId.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}` // Generate a more unique ID
        };
        transaction.set(deliveryDocRef, deliveryDataToSave);
      });


      setAllProducts(prevProducts => prevProducts.map(p => {
        const newStockLevel = inventoryResult.updatedInventory[p.id];
        if (newStockLevel !== undefined) {
          return { ...p, currentStock: newStockLevel };
        }
        return p;
      }));
      setShops(prevShops => prevShops.map(s => s.id === data.shopId ? { ...s, outstandingAmount: newShopOutstandingAmount } : s));
      
      const finalDeliveryRecord = {
        id: deliveryRecordId,
        deliveryId: `DEL-${deliveryRecordId.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
        ...data,
        distributorId: currentUser.uid,
        distributorName: currentUser.displayName || 'N/A',
        shopName: selectedShop.name,
        storeId: data.storeId,
        date: new Date().toISOString(),
        outstandingAmountForThisDelivery: data.paymentType === 'credit' ? data.totalAmount - (data.amountPaid || 0) : 0,
        amountPaid: data.paymentType === 'full' ? data.totalAmount : (data.amountPaid || 0),
      };
      setGeneratedBill(finalDeliveryRecord as Delivery);
      setIsBillDialogOpen(true);

      toast({ title: "Success", description: "Delivery recorded and bill generated successfully." });
      form.reset();

    } catch (error: any) {
      console.error("Error processing delivery:", error);
      toast({ title: "Error", description: `Could not process delivery: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };


  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading delivery interface...</p></div>;
  }
  
  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><Truck className="mr-2 h-6 w-6 text-primary" /> Record New Delivery</CardTitle>
        <CardDescription>Select products, specify quantities, and record delivery details.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <Label htmlFor="storeId">Select Store</Label>
              <Select value={form.watch("storeId")} onValueChange={(value) => form.setValue("storeId", value, {shouldValidate: true})}>
                <SelectTrigger id="storeId">
                  <SelectValue placeholder="Select a store" />
                </SelectTrigger>
                <SelectContent>
                  {stores.map(store => (
                    <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.storeId && <p className="text-sm text-destructive">{form.formState.errors.storeId.message}</p>}
            </div>
            <div>
              <Label htmlFor="shopId">Select Shop</Label>
              <Select value={form.watch("shopId")} onValueChange={(value) => form.setValue("shopId", value, {shouldValidate: true})}>
                <SelectTrigger id="shopId">
                  <SelectValue placeholder="Select a shop" />
                </SelectTrigger>
                <SelectContent>
                  {shops.map(shop => (
                    <SelectItem key={shop.id} value={shop.id}>{shop.name} (Owes: Rs. {shop.outstandingAmount.toFixed(2)})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.shopId && <p className="text-sm text-destructive">{form.formState.errors.shopId.message}</p>}
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg font-headline flex items-center"><ShoppingBag className="mr-2 h-5 w-5"/>Delivery Items</CardTitle>
              <Button type="button" size="sm" variant="outline" onClick={handleAddProductItem} disabled={selectedStoreProducts.length === 0 || selectedStoreProducts.filter(p => !watchItems.some(item => item.productId === p.id)).length === 0}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
              </Button>
            </CardHeader>
            <CardContent>
              {fields.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No items added to this delivery yet.</p>
              ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[35%]">Product</TableHead>
                      <TableHead className="w-[15%] text-right">Stock</TableHead>
                      <TableHead className="w-[15%] text-right">Quantity</TableHead>
                      <TableHead className="w-[15%] text-right">Unit Price</TableHead>
                      <TableHead className="w-[15%] text-right">Total</TableHead>
                      <TableHead className="w-[5%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((field, index) => {
                       const selectedProductInfo = allProducts.find(p => p.id === watchItems[index]?.productId);
                       const availableProductsForDropdown = selectedStoreProducts.filter(
                         p => p.currentStock > 0 && (!watchItems.some((added, i) => i !== index && added.productId === p.id) || p.id === watchItems[index]?.productId)
                       );
                       return (
                        <TableRow key={field.id}>
                          <TableCell>
                            <Select
                              value={watchItems[index]?.productId || ""}
                              onValueChange={(value) => handleProductChange(index, value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select product" />
                              </SelectTrigger>
                              <SelectContent>
                                {availableProductsForDropdown.map(p => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                             {form.formState.errors.items?.[index]?.productId && <p className="text-sm text-destructive">{form.formState.errors.items[index]?.productId?.message}</p>}
                          </TableCell>
                           <TableCell className="text-right">{selectedProductInfo?.currentStock ?? 'N/A'}</TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="1"
                              max={selectedProductInfo?.currentStock}
                              {...form.register(`items.${index}.quantity` as const)}
                              onChange={(e) => handleQuantityChange(index, parseInt(e.target.value) || 0)}
                              className="text-right"
                            />
                            {form.formState.errors.items?.[index]?.quantity && <p className="text-sm text-destructive">{form.formState.errors.items[index]?.quantity?.message}</p>}
                          </TableCell>
                          <TableCell className="text-right">Rs. {watchItems[index]?.unitPrice.toFixed(2) || '0.00'}</TableCell>
                          <TableCell className="text-right">Rs. {watchItems[index]?.totalPrice.toFixed(2) || '0.00'}</TableCell>
                          <TableCell>
                            <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                       );
                    })}
                  </TableBody>
                </Table>
              </div>
              )}
               {form.formState.errors.items && typeof form.formState.errors.items !== 'object' && <p className="text-sm text-destructive mt-2">{form.formState.errors.items.message}</p>}
               {form.formState.errors.items?.root && <p className="text-sm text-destructive mt-2">{form.formState.errors.items.root.message}</p>}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
            <div>
              <Label htmlFor="paymentType">Payment Type</Label>
              <Select value={form.watch("paymentType")} onValueChange={(value: 'full' | 'credit') => form.setValue("paymentType", value, {shouldValidate: true})}>
                <SelectTrigger id="paymentType">
                  <SelectValue placeholder="Select payment type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">Full Payment</SelectItem>
                  <SelectItem value="credit">Credit</SelectItem>
                </SelectContent>
              </Select>
               {form.formState.errors.paymentType && <p className="text-sm text-destructive">{form.formState.errors.paymentType.message}</p>}
            </div>
            {form.watch("paymentType") === 'credit' && (
              <div>
                <Label htmlFor="amountPaid">Amount Paid (if any)</Label>
                <Input 
                  id="amountPaid" 
                  type="number" 
                  step="0.01" 
                  min="0"
                  placeholder="0.00"
                  {...form.register("amountPaid")} 
                />
                {form.formState.errors.amountPaid && <p className="text-sm text-destructive">{form.formState.errors.amountPaid.message}</p>}
              </div>
            )}
          </div>
           {form.formState.errors.root && <p className="text-sm text-destructive mt-2">{form.formState.errors.root.message}</p>}


          <CardFooter className="flex flex-col md:flex-row items-center justify-between p-0 pt-6">
            <div className="text-2xl font-bold font-headline">
              Total: Rs. {form.watch("totalAmount").toFixed(2)}
            </div>
            <Button type="submit" className="w-full md:w-auto mt-4 md:mt-0 bg-primary hover:bg-primary/90" disabled={isSubmitting || fields.length === 0}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : <DollarSign className="mr-2 h-5 w-5" />}
              {isSubmitting ? 'Processing...' : 'Record Delivery & Generate Bill'}
            </Button>
          </CardFooter>
        </form>
      </CardContent>
    </Card>

    <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Generated Bill</DialogTitle>
          </DialogHeader>
          {generatedBill && <BillView delivery={generatedBill} />}
          <DialogFooter>
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90 no-print">
              <Printer className="mr-2 h-4 w-4" /> Print Bill
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="no-print">Close</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
