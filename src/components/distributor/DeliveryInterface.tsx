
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Trash2, Truck, DollarSign, Printer, Search, ShoppingBag, Store as StoreIcon } from 'lucide-react';
import type { Product, Shop, Store, DeliveryItem, Delivery } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { calculateOutstandingAmount as genAiCalculateOutstandingAmount } from '@/ai/flows/calculate-outstanding-amount';
import { calculateInventory as genAiCalculateInventory } from '@/ai/flows/calculate-inventory';
import { collection, getDocs, doc, getDoc, addDoc, updateDoc, runTransaction, Timestamp, where, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import BillView from './BillView'; // To display the generated bill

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
  amountPaid: z.coerce.number().optional(), // For credit payments
});

type DeliveryFormValues = z.infer<typeof deliveryFormSchema>;

export default function DeliveryInterface() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreProducts, setSelectedStoreProducts] = useState<Product[]>([]);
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

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        // Fetch stores
        const storesSnapshot = await getDocs(collection(db, "stores"));
        const fetchedStores = storesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
        setStores(fetchedStores);
        if (fetchedStores.length > 0 && !watchStoreId) {
           form.setValue("storeId", fetchedStores[0].id); // Auto-select first store
        }

        // Fetch shops (can be filtered by distributor later)
        const shopsSnapshot = await getDocs(collection(db, "shops"));
        setShops(shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        
        // Fetch all products initially
        const productsSnapshot = await getDocs(collection(db, "products"));
        setProducts(productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch necessary data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, form, watchStoreId]);

  // Update available products when store changes
  useEffect(() => {
    if (watchStoreId && products.length > 0) {
      // For now, assume all products can be in any store. 
      // In a real app, stores would have specific inventories.
      setSelectedStoreProducts(products.filter(p => p.currentStock > 0));
    } else {
      setSelectedStoreProducts([]);
    }
  }, [watchStoreId, products]);


  const calculateTotalAmount = useCallback(() => {
    const total = watchItems.reduce((sum, item) => sum + (item.totalPrice || 0), 0);
    form.setValue("totalAmount", total);
  }, [watchItems, form]);

  useEffect(() => {
    calculateTotalAmount();
  }, [watchItems, calculateTotalAmount]);

  const handleAddProductItem = () => {
    if (selectedStoreProducts.length > 0) {
      const firstProduct = selectedStoreProducts[0];
      append({ 
        productId: "", 
        productName: "",
        quantity: 1, 
        unitPrice: 0, 
        totalPrice: 0 
      });
    } else {
      toast({ title: "No Products", description: "No products available in the selected store or to add.", variant: "default" });
    }
  };

  const handleProductChange = (index: number, productId: string) => {
    const product = selectedStoreProducts.find(p => p.id === productId);
    if (product) {
      const currentItem = watchItems[index];
      update(index, {
        ...currentItem,
        productId: product.id,
        productName: product.name,
        unitPrice: product.price,
        totalPrice: product.price * currentItem.quantity,
      });
    }
  };
  
  const handleQuantityChange = (index: number, quantity: number) => {
    const item = watchItems[index];
    if (item && item.unitPrice) {
      const product = selectedStoreProducts.find(p => p.id === item.productId);
      if (product && quantity > product.currentStock) {
        toast({ title: "Stock Alert", description: `Only ${product.currentStock} units of ${product.name} available.`, variant: "destructive"});
        // Reset to max available stock or previous valid quantity. For simplicity, allow invalid state to be caught by submit validation.
        // form.setValue(`items.${index}.quantity`, product.currentStock); 
        // update(index, { ...item, quantity: product.currentStock, totalPrice: product.currentStock * item.unitPrice });
         update(index, { ...item, quantity, totalPrice: quantity * item.unitPrice });
      } else {
         update(index, { ...item, quantity, totalPrice: quantity * item.unitPrice });
      }
    }
  };

  const onSubmit: SubmitHandler<DeliveryFormValues> = async (data) => {
    if (!currentUser) {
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

    try {
      // Use a Firestore transaction to ensure atomicity
      const deliveryId = await runTransaction(db, async (transaction) => {
        // 1. Calculate outstanding amount using GenAI
        const outstandingAmountInput = {
          shopId: data.shopId,
          distributorId: currentUser.uid, // Assuming distributor is current user
          amount: data.totalAmount,
          paymentType: data.paymentType,
          previousOutstandingAmount: selectedShop.outstandingAmount || 0,
        };
        const outstandingResult = await genAiCalculateOutstandingAmount(outstandingAmountInput);
        const newShopOutstandingAmount = outstandingResult.newOutstandingAmount;
        const outstandingForThisDelivery = data.paymentType === 'credit' ? data.totalAmount - (data.amountPaid || 0) : 0;

        // 2. Prepare inventory update data for GenAI
        const inventoryUpdateInput = {
          storeId: data.storeId, // Assuming deliveries are from one store
          deliveries: data.items.map(item => ({
            productId: item.productId,
            shopId: data.shopId,
            quantity: item.quantity,
            paymentType: data.paymentType, // This might be simplified in GenAI context
            amountPaid: data.paymentType === 'full' ? item.totalPrice : (data.amountPaid && data.items.length === 1 ? data.amountPaid : 0), // simplified amount paid per item
          })),
          currentInventory: products.reduce((acc, p) => { acc[p.id] = p.currentStock; return acc; }, {} as Record<string, number>),
          outstandingAmounts: { [data.shopId]: selectedShop.outstandingAmount || 0 } // Pass current outstanding for the shop
        };
        const inventoryResult = await genAiCalculateInventory(inventoryUpdateInput);
        
        // 3. Update product stock in Firestore
        for (const item of data.items) {
          const productRef = doc(db, "products", item.productId);
          const newStock = inventoryResult.updatedInventory[item.productId];
          if (newStock === undefined || newStock < 0) {
            throw new Error(`Calculated invalid stock for ${item.productName}.`);
          }
          transaction.update(productRef, { currentStock: newStock });
        }

        // 4. Update shop's outstanding amount in Firestore
        const shopRef = doc(db, "shops", data.shopId);
        transaction.update(shopRef, { outstandingAmount: newShopOutstandingAmount });

        // 5. Create delivery record
        const deliveryData: Omit<Delivery, 'id' | 'deliveryId' | 'shopName'> = {
          distributorId: currentUser.uid,
          shopId: data.shopId,
          date: Timestamp.now().toDate().toISOString(),
          items: data.items.map(i => ({...i})), // Ensure plain objects
          paymentType: data.paymentType,
          totalAmount: data.totalAmount,
          amountPaid: data.paymentType === 'full' ? data.totalAmount : (data.amountPaid || 0),
          outstandingAmountForThisDelivery: outstandingForThisDelivery,
        };
        const deliveryDocRef = doc(collection(db, "deliveries")); // Auto-generate ID
        transaction.set(deliveryDocRef, deliveryData);
        return deliveryDocRef.id;
      });


      // Post-transaction UI updates
      setProducts(prevProducts => prevProducts.map(p => {
        const deliveredItem = data.items.find(item => item.productId === p.id);
        if (deliveredItem) {
          return { ...p, currentStock: p.currentStock - deliveredItem.quantity };
        }
        return p;
      }));
      setShops(prevShops => prevShops.map(s => s.id === data.shopId ? { ...s, outstandingAmount: newShopOutstandingAmount } : s));
      
      const finalDeliveryRecord = {
        id: deliveryId,
        deliveryId: `DEL-${deliveryId.substring(0, 8).toUpperCase()}`,
        ...data,
        distributorId: currentUser.uid,
        shopName: selectedShop.name,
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
    return <div className="flex items-center justify-center h-64"><Truck className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading delivery interface...</p></div>;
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
              <Select value={form.watch("storeId")} onValueChange={(value) => form.setValue("storeId", value)}>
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
              <Select value={form.watch("shopId")} onValueChange={(value) => form.setValue("shopId", value)}>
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
              <Button type="button" size="sm" variant="outline" onClick={handleAddProductItem} disabled={selectedStoreProducts.length === 0}>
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
                      <TableHead className="w-[40%]">Product</TableHead>
                      <TableHead className="w-[15%] text-right">Stock</TableHead>
                      <TableHead className="w-[15%] text-right">Quantity</TableHead>
                      <TableHead className="w-[15%] text-right">Unit Price</TableHead>
                      <TableHead className="w-[15%] text-right">Total</TableHead>
                      <TableHead className="w-[5%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((field, index) => {
                       const selectedProductInfo = selectedStoreProducts.find(p => p.id === watchItems[index]?.productId);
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
                                {selectedStoreProducts.map(p => (
                                  <SelectItem key={p.id} value={p.id} disabled={watchItems.some((added, i) => i !== index && added.productId === p.id)}>
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                           <TableCell className="text-right">{selectedProductInfo?.currentStock ?? 'N/A'}</TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="1"
                              {...form.register(`items.${index}.quantity` as const)}
                              onChange={(e) => handleQuantityChange(index, parseInt(e.target.value) || 0)}
                              className="text-right"
                            />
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
               {form.formState.errors.items && typeof form.formState.errors.items === 'string' && <p className="text-sm text-destructive mt-2">{form.formState.errors.items}</p>}
               {form.formState.errors.items?.root && <p className="text-sm text-destructive mt-2">{form.formState.errors.items.root.message}</p>}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
            <div>
              <Label htmlFor="paymentType">Payment Type</Label>
              <Select value={form.watch("paymentType")} onValueChange={(value: 'full' | 'credit') => form.setValue("paymentType", value)}>
                <SelectTrigger id="paymentType">
                  <SelectValue placeholder="Select payment type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">Full Payment</SelectItem>
                  <SelectItem value="credit">Credit</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.watch("paymentType") === 'credit' && (
              <div>
                <Label htmlFor="amountPaid">Amount Paid (if any)</Label>
                <Input 
                  id="amountPaid" 
                  type="number" 
                  step="0.01" 
                  placeholder="0.00"
                  {...form.register("amountPaid")} 
                />
              </div>
            )}
          </div>

          <CardFooter className="flex flex-col md:flex-row items-center justify-between p-0 pt-6">
            <div className="text-2xl font-bold font-headline">
              Total: Rs. {form.watch("totalAmount").toFixed(2)}
            </div>
            <Button type="submit" className="w-full md:w-auto mt-4 md:mt-0 bg-primary hover:bg-primary/90" disabled={isSubmitting || fields.length === 0}>
              <DollarSign className="mr-2 h-5 w-5" /> {isSubmitting ? 'Processing...' : 'Record Delivery & Generate Bill'}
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
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90">
              <Printer className="mr-2 h-4 w-4" /> Print Bill
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline">Close</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
