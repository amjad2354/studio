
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin } from 'lucide-react';
import type { Shop, Product, DailyAssignment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { processOrder } from '@/ai/flows/process-order-flow';
import { startOfDay } from 'date-fns';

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
});
type NewOrderFormValues = z.infer<typeof newOrderSchema>;

export default function NewOrderView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [assignment, setAssignment] = useState<DailyAssignment | null>(null);
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { shopId: '', items: [] },
  });
  const { control, watch, setValue, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  
  const watchItems = watch('items');

  const summary = useMemo(() => {
    const subtotal = watchItems.reduce((acc, item) => acc + (item.totalPrice || 0), 0);
    return { subtotal, totalAmount: subtotal };
  }, [watchItems]);

  useEffect(() => {
    const fetchAssignmentAndData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const todayStr = startOfDay(new Date()).toISOString();
        const assignmentQuery = query(
            collection(db, "assignments"),
            where("orderBookerId", "==", currentUser.uid),
            where("date", "==", todayStr)
        );
        const assignmentSnap = await getDocs(assignmentQuery);

        if (assignmentSnap.empty) {
            toast({ title: "No Assignment Today", description: "You do not have an area and store assigned for today.", variant: "destructive", duration: 7000 });
            setAssignment(null);
            setIsLoading(false);
            return;
        }
        
        const currentAssignment = { id: assignmentSnap.docs[0].id, ...assignmentSnap.docs[0].data()} as DailyAssignment;
        setAssignment(currentAssignment);
        
        const [shopsSnap, productsSnap] = await Promise.all([
          getDocs(query(collection(db, "shops"), where("areaId", "==", currentAssignment.areaId))),
          getDocs(query(collection(db, "products"), where("assignedStoreId", "==", currentAssignment.storeId))),
        ]);
        
        setShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        setProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));

      } catch (error: any) {
        console.error("Error fetching data:", error);
        toast({ title: "Data Loading Error", description: `Could not load required data: ${error.message}`, variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchAssignmentAndData();
  }, [currentUser, toast]);
  
  const handleAddProduct = () => {
      if (products.length === 0) {
        toast({ title: "No Products Available", description: "No products are available from your assigned store.", variant: "destructive"});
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
    if (!currentUser || !assignment) {
        toast({title: "Cannot Create Order", description: "Missing user authentication or daily assignment.", variant: "destructive"});
        return;
    };
    setIsSubmitting(true);
    try {
        const selectedShop = shops.find(s => s.id === data.shopId);
        if (!selectedShop) throw new Error("Shop not found");

        await processOrder({
            items: data.items,
            orderBookerId: currentUser.uid,
            orderBookerName: currentUser.displayName || '',
            shopId: selectedShop.id,
            shopName: selectedShop.name,
            storeId: assignment.storeId,
            subtotal: summary.subtotal,
            totalAmount: summary.totalAmount,
            paymentType: 'credit',
            amountPaid: 0,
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
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading assignment and data...</p></div>;
  }
  
  if (!assignment) {
    return (
        <Card className="shadow-lg">
            <CardHeader>
                <CardTitle className="text-2xl font-headline flex items-center"><PlusCircle className="mr-2 h-6 w-6 text-primary" /> New Order</CardTitle>
            </CardHeader>
            <CardContent className="text-center py-12">
                <p className="text-lg font-semibold text-destructive">No Daily Assignment Found</p>
                <p className="text-muted-foreground mt-2">You cannot create new orders because you have not been assigned a store and area for today.</p>
            </CardContent>
        </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><PlusCircle className="mr-2 h-6 w-6 text-primary" /> New Order</CardTitle>
          <CardDescription className="flex flex-wrap gap-x-6 gap-y-2 pt-2">
            <span className="flex items-center"><Landmark className="mr-2 h-4 w-4 text-muted-foreground"/><strong>Store:</strong> {assignment.storeName}</span>
            <span className="flex items-center"><MapPin className="mr-2 h-4 w-4 text-muted-foreground"/><strong>Area:</strong> {assignment.areaName}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <Label htmlFor="shopId">Select Shop</Label>
            <Controller name="shopId" control={control} render={({ field }) => (
              <Select onValueChange={field.onChange} value={field.value} >
                <SelectTrigger>
                  <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                  <SelectValue placeholder={shops.length > 0 ? "Choose a shop from your area..." : "No shops in your assigned area"} />
                </SelectTrigger>
                <SelectContent>{shops.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            )} />
            {errors.shopId && <p className="text-sm text-destructive mt-1">{errors.shopId.message}</p>}
          </div>

          <Card className="mt-6">
              <CardHeader><CardTitle className="text-lg flex items-center justify-between">Order Items <Button type="button" size="sm" onClick={handleAddProduct}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button></CardTitle></CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Unit</TableHead><TableHead>Qty</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {fields.map((field, index) => (
                        <TableRow key={field.id}>
                          <TableCell className="min-w-[200px]">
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
                          <TableCell className="min-w-[120px]">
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
                          <TableCell className="min-w-[100px]">
                            <Controller
                                name={`items.${index}.quantity`}
                                control={control}
                                render={({field}) => (
                                    <Input type="number" {...field} onChange={e=>handleQuantityChange(index, parseInt(e.target.value) || 0)} min={1}/>
                                )}
                            />
                          </TableCell>
                          <TableCell className="text-right font-medium min-w-[120px]">Rs. {(watch(`items.${index}.totalPrice`) || 0).toFixed(2)}</TableCell>
                          <TableCell><Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4"/></Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || errors.items.root?.message}</p>}
              </CardContent>
            </Card>
            
            <div className="flex justify-end mt-6">
              <div className="w-full max-w-sm space-y-2">
                <div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div>
                <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div>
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
