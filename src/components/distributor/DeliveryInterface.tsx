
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
  const [allProductsMasterList, setAllProductsMasterList] = useState<Product[]>([]); // All products from DB
  const [shops, setShops] = useState<Shop[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [productsForSelectedStore, setProductsForSelectedStore] = useState<Product[]>([]); // Products available in selected store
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
  const watchShopId = form.watch("shopId");
  const watchPaymentType = form.watch("paymentType");

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const storesSnapshot = await getDocs(collection(db, "stores"));
        const fetchedStores = storesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
        setStores(fetchedStores);
        // Do not auto-select store if watchStoreId is already set (e.g. by user)
        // This prevents resetting the product list unnecessarily if stores finish loading after store is selected.
        if (fetchedStores.length > 0 && !form.getValues("storeId")) {
           form.setValue("storeId", fetchedStores[0].id);
        }

        const shopsSnapshot = await getDocs(collection(db, "shops"));
        setShops(shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        
        const productsSnapshot = await getDocs(collection(db, "products"));
        const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        setAllProductsMasterList(fetchedProducts);

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch necessary data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, form]); // Removed watchStoreId from here to avoid re-triggering fetch on its change

  useEffect(() => {
    if (watchStoreId && allProductsMasterList.length > 0) {
      const filteredProducts = allProductsMasterList.filter(p => p.assignedStoreId === watchStoreId && p.currentStock > 0);
      setProductsForSelectedStore(filteredProducts);
      // Reset items if store changes and items were from a different store
      const currentItems = form.getValues("items");
      const itemsToKeep = currentItems.filter(item => filteredProducts.some(fp => fp.id === item.productId));
      if (itemsToKeep.length !== currentItems.length) {
        form.setValue("items", itemsToKeep, { shouldValidate: true });
      }

    } else {
      setProductsForSelectedStore([]);
       // if store is cleared, clear items
      if (!watchStoreId) {
        form.setValue("items", [], {shouldValidate: true});
      }
    }
  }, [watchStoreId, allProductsMasterList, form]);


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
    const availableProductsToAdd = productsForSelectedStore.filter(
      p => !watchItems.some(item => item.productId === p.id) && p.currentStock > 0
    );

    if (availableProductsToAdd.length > 0) {
      append({
        productId: "",
        productName: "",
        quantity: 1,
        unitPrice: 0,
        totalPrice: 0
      });
    } else {
      toast({ title: "No More Products", description: "All available products from the selected store have been added or are out of stock.", variant: "default" });
    }
  };

  const handleProductChange = (index: number, productId: string) => {
    const product = productsForSelectedStore.find(p => p.id === productId);
    if (product) {
      const currentItem = watchItems[index];
      const quantity = currentItem.quantity || 1;
      if (quantity > product.currentStock) {
          toast({title: "Stock Alert", description: `Selected quantity for ${product.name} exceeds available stock (${product.currentStock}). Adjusting to max.`, variant: "destructive"});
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
    if (item && item.productId) { // Ensure product is selected
      const product = productsForSelectedStore.find(p => p.id === item.productId);
      if (product) { // product must exist in the selected store's list
        if (quantity > product.currentStock) {
          toast({ title: "Stock Alert", description: `Only ${product.currentStock} units of ${product.name} available. Adjusting quantity.`, variant: "destructive"});
          update(index, { ...item, quantity: product.currentStock, totalPrice: product.currentStock * product.unitPrice });
        } else if (quantity <=0) {
          toast({ title: "Invalid Quantity", description: `Quantity must be positive.`, variant: "destructive"});
          update(index, { ...item, quantity: 1, totalPrice: 1 * product.unitPrice });
        }
        else {
           update(index, { ...item, quantity, totalPrice: quantity * product.unitPrice });
        }
      } else {
        // Product not found or not in selected store, might need to clear/reset this item
         toast({ title: "Error", description: `Product details not found for item ${index + 1}. Please re-select.`, variant: "destructive"});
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

    const currentInventoryForFlow: Record<string, number> = {};
    for (const item of data.items) {
        const product = productsForSelectedStore.find(p => p.id === item.productId); // Check against store-specific list
        if (!product || item.quantity > product.currentStock) {
            toast({ title: "Stock Issue", description: `Not enough stock for ${item.productName} in ${stores.find(s=>s.id === data.storeId)?.name}. Available: ${product?.currentStock || 0}. Required: ${item.quantity}`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        currentInventoryForFlow[item.productId] = product.currentStock;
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
      
      const inventoryUpdateInput = {
        storeId: data.storeId, 
        deliveries: data.items.map(item => ({
          productId: item.productId,
          shopId: data.shopId,
          quantity: item.quantity,
          paymentType: data.paymentType,
          amountPaid: data.paymentType === 'full' ? item.totalPrice : (data.amountPaid && data.items.length === 1 ? data.amountPaid : 0), // This logic for amountPaid per item might need refinement for credit
        })),
        currentInventory: currentInventoryForFlow,
        outstandingAmounts: { [data.shopId]: selectedShop.outstandingAmount || 0 } 
      };
      const inventoryResult = await genAiCalculateInventory(inventoryUpdateInput);
        
      await runTransaction(db, async (transaction) => {
        for (const item of data.items) {
          const productRef = doc(db, "products", item.productId);
          // newStock is specific to this product (which is tied to its assignedStoreId)
          const newStock = inventoryResult.updatedInventory[item.productId]; 
          if (newStock === undefined || newStock < 0) {
            throw new Error(`Calculated invalid stock for ${item.productName}.`);
          }
          // This update assumes Product.currentStock is for the Product.assignedStoreId
          // And Product.assignedStoreId MUST match data.storeId for this to be correct.
          const productDoc = allProductsMasterList.find(p => p.id === item.productId);
          if (productDoc && productDoc.assignedStoreId !== data.storeId) {
            // This scenario should ideally be prevented by filtering productsForSelectedStore correctly
            throw new Error(`Stock update error: Product ${item.productName} is not assigned to the delivery store ${stores.find(s=>s.id === data.storeId)?.name}.`);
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
          storeId: data.storeId, 
          date: Timestamp.now().toDate().toISOString(),
          items: data.items.map(i => ({...i})), 
          paymentType: data.paymentType,
          totalAmount: data.totalAmount,
          amountPaid: data.paymentType === 'full' ? data.totalAmount : (data.amountPaid || 0),
          outstandingAmountForThisDelivery: outstandingForThisDelivery,
          deliveryId: `DEL-${deliveryRecordId.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`
        };
        transaction.set(deliveryDocRef, deliveryDataToSave);
      });

      // Update local master list of products
      setAllProductsMasterList(prevMasterList => prevMasterList.map(p => {
        const newStockLevel = inventoryResult.updatedInventory[p.id];
        if (newStockLevel !== undefined && p.assignedStoreId === data.storeId) { // Only update stock for products from the delivery store
          return { ...p, currentStock: newStockLevel };
        }
        return p;
      }));
      // Update local shops state
      setShops(prevShops => prevShops.map(s => s.id === data.shopId ? { ...s, outstandingAmount: newShopOutstandingAmount } : s));
      
      const finalDeliveryRecord = {
        id: deliveryRecordId,
        deliveryId: `DEL-${deliveryRecordId.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
        ...data,
        distributorId: currentUser.uid,
        distributorName: currentUser.displayName || 'N/A',
        shopName: selectedShop.name,
        date: new Date().toISOString(),
        outstandingAmountForThisDelivery: data.paymentType === 'credit' ? data.totalAmount - (data.amountPaid || 0) : 0,
        amountPaid: data.paymentType === 'full' ? data.totalAmount : (data.amountPaid || 0),
      };
      setGeneratedBill(finalDeliveryRecord as Delivery);
      setIsBillDialogOpen(true);

      toast({ title: "Success", description: "Delivery recorded and bill generated successfully." });
      form.reset({ // Reset form, keeping storeId if it was set, otherwise to defaults
          storeId: data.storeId, 
          shopId: "", 
          items:[], 
          paymentType: "full", 
          totalAmount:0, 
          amountPaid:0
      });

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
              <Label htmlFor="storeId">Deliver From Store</Label>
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
              <Label htmlFor="shopId">Deliver To Shop</Label>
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
              <Button type="button" size="sm" variant="outline" onClick={handleAddProductItem} disabled={!watchStoreId || productsForSelectedStore.length === 0 || productsForSelectedStore.filter(p => !watchItems.some(item => item.productId === p.id)).length === 0}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
              </Button>
            </CardHeader>
            <CardContent>
              {!watchStoreId ? (
                 <p className="text-muted-foreground text-center py-4">Please select a store to see available products.</p>
              ) : fields.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No items added. Select a store and add products.</p>
              ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[35%]">Product</TableHead>
                      <TableHead className="w-[15%] text-right">Store Stock</TableHead>
                      <TableHead className="w-[15%] text-right">Quantity</TableHead>
                      <TableHead className="w-[15%] text-right">Unit Price</TableHead>
                      <TableHead className="w-[15%] text-right">Total</TableHead>
                      <TableHead className="w-[5%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((field, index) => {
                       const selectedProductInfo = productsForSelectedStore.find(p => p.id === watchItems[index]?.productId);
                       const availableProductsForDropdown = productsForSelectedStore.filter( // Products in the selected store
                         p => p.currentStock > 0 && (!watchItems.some((added, i) => i !== index && added.productId === p.id) || p.id === watchItems[index]?.productId)
                       );
                       return (
                        <TableRow key={field.id}>
                          <TableCell>
                            <Select
                              value={watchItems[index]?.productId || ""}
                              onValueChange={(value) => handleProductChange(index, value)}
                              disabled={!watchStoreId}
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
                              disabled={!selectedProductInfo}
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
            <Button type="submit" className="w-full md:w-auto mt-4 md:mt-0 bg-primary hover:bg-primary/90" disabled={isSubmitting || fields.length === 0 || !watchStoreId || !watchShopId}>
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
