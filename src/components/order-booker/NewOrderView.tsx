
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, PackageSearch, Percent, Printer, Download, BookUser, AlertCircle } from 'lucide-react';
import type { Shop, Product, Store, Area, Order, DailyAssignment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where, runTransaction, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import OrderBillView from '@/components/shared/OrderBillView';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const orderItemSchema = z.object({
  productId: z.string().min(1, "Product must be selected."),
  productName: z.string(),
  boxQuantity: z.coerce.number().int().min(0),
  pieceQuantity: z.coerce.number().int().min(0),
  pricePerBox: z.number(),
  pricePerPiece: z.number(),
  totalPrice: z.number(),
}).refine(data => data.boxQuantity > 0 || data.pieceQuantity > 0, {
  message: "At least one box or piece is required.",
  path: ["boxQuantity"],
});


const newOrderSchema = z.object({
  shopId: z.string().min(1, "Please select a shop."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
  discountType: z.string().default('none'),
  discountValue: z.coerce.number().min(0).default(0),
  paymentType: z.string().min(1, "Payment type is required"),
  amountPaid: z.coerce.number().min(0).default(0),
});

type NewOrderFormValues = z.infer<typeof newOrderSchema>;

export default function NewOrderView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [assignment, setAssignment] = useState<DailyAssignment | null>(null);
  const [availableShops, setAvailableShops] = useState<Shop[]>([]);
  const [availableProducts, setAvailableProducts] = useState<Product[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [newlyCreatedOrder, setNewlyCreatedOrder] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { shopId: '', items: [], discountType: 'none', discountValue: 0, paymentType: 'credit', amountPaid: 0 },
  });
  const { control, watch, setValue, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  
  const watchItems = watch('items');
  const watchDiscountType = watch('discountType');
  const watchDiscountValue = watch('discountValue');
  const watchPaymentType = watch('paymentType');
  const amountPaid = watch('amountPaid');

  const fetchAssignmentAndData = useCallback(async () => {
    if (!currentUser) {
        setIsLoading(false);
        return;
    }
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
            setAssignment(null);
            toast({ title: "No Assignment", description: "You do not have a duty assignment for today.", variant: "destructive" });
        } else {
            const currentAssignment = { id: assignmentSnap.docs[0].id, ...assignmentSnap.docs[0].data() } as DailyAssignment;
            setAssignment(currentAssignment);
            
            const [productsSnap, shopsSnap] = await Promise.all([
                getDocs(query(collection(db, "products"), where("assignedStoreId", "==", currentAssignment.storeId))),
                getDocs(query(collection(db, "shops"), where("areaId", "==", currentAssignment.areaId)))
            ]);

            setAvailableProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
            setAvailableShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
        }
    } catch (error: any) {
        toast({ title: "Data Loading Error", description: `Could not load assignment data: ${error.message}`, variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchAssignmentAndData();
  }, [fetchAssignmentAndData]);


  // Effect to calculate and update each item's total price when quantities change
  useEffect(() => {
    const subscription = watch((value, { name, type }) => {
      if (type === 'change' && name && (name.startsWith('items') && (name.endsWith('boxQuantity') || name.endsWith('pieceQuantity')))) {
        const changedIndex = parseInt(name.split('.')[1], 10);
        const item = value.items?.[changedIndex];
        if (item) {
          const newTotal = (item.boxQuantity * item.pricePerBox) + (item.pieceQuantity * item.pricePerPiece);
          if (item.totalPrice !== newTotal) {
            setValue(`items.${changedIndex}.totalPrice`, newTotal, { shouldValidate: true });
          }
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, setValue]);


  const summary = useMemo(() => {
    const subtotal = watchItems.reduce((acc, item) => acc + (item.totalPrice || 0), 0);
    
    let discountAmount = 0;
    if (watchDiscountType === 'per_box') {
        const totalBoxes = watchItems.reduce((acc, item) => acc + (item.boxQuantity || 0), 0);
        discountAmount = totalBoxes * (watchDiscountValue || 0);
    } else if (watchDiscountType === 'per_piece') {
        const totalIndividualPieces = watchItems.reduce((acc, item) => {
            const product = availableProducts.find(p => p.id === item.productId);
            if (!product || !product.piecesPerBox) {
                return acc;
            }
            const totalPiecesForItem = ((item.boxQuantity || 0) * product.piecesPerBox) + (item.pieceQuantity || 0);
            return acc + totalPiecesForItem;
        }, 0);
        discountAmount = totalIndividualPieces * (watchDiscountValue || 0);
    }

    const totalAmount = subtotal - discountAmount;
    
    return { subtotal, discountAmount, totalAmount };
  }, [watchItems, watchDiscountType, watchDiscountValue, availableProducts]);

  useEffect(() => {
    if (watchPaymentType === 'full_payment') {
        setValue('amountPaid', summary.totalAmount > 0 ? summary.totalAmount : 0, { shouldValidate: true });
    }
  }, [watchPaymentType, summary.totalAmount, setValue]);
  
  const outstandingAmountForThisOrder = summary.totalAmount - amountPaid;

  const handleAddProduct = () => {
      if (availableProducts.length === 0) {
        toast({ title: "No Products Available", description: "No products found for your assigned store.", variant: "destructive"});
        return;
      };
      append({
          productId: "",
          productName: "",
          boxQuantity: 0,
          pieceQuantity: 0,
          pricePerBox: 0,
          pricePerPiece: 0,
          totalPrice: 0
      });
  }

  const handleProductChange = (index: number, productId: string) => {
    const product = availableProducts.find(p => p.id === productId);
    if (product) {
        setValue(`items.${index}.productName`, product.name);
        setValue(`items.${index}.productId`, product.id, { shouldValidate: true });
        setValue(`items.${index}.pricePerBox`, product.pricePerBox);
        setValue(`items.${index}.pricePerPiece`, product.pricePerPiece);
        setValue(`items.${index}.boxQuantity`, 0);
        setValue(`items.${index}.pieceQuantity`, 0);
    }
  };
  
  const onSubmit = async (data: NewOrderFormValues) => {
    if (!currentUser || !assignment) {
        toast({title: "Cannot Create Order", description: "You must be logged in and have an assignment.", variant: "destructive"});
        return;
    };
    setIsSubmitting(true);
    
    try {
      const selectedShop = availableShops.find(s => s.id === data.shopId);
      if (!selectedShop) throw new Error("Selected shop not found.");
      
      const orderToCreate = await runTransaction(db, async (transaction) => {
        const productRefs = new Map<string, any>();
        for (const item of data.items) {
          productRefs.set(item.productId, doc(db, "products", item.productId));
        }

        const shopRef = doc(db, "shops", selectedShop.id);

        const docsToRead = [shopRef, ...Array.from(productRefs.values())];
        const readDocsSnap = await Promise.all(docsToRead.map(d => transaction.get(d)));
        
        const shopDoc = readDocsSnap[0];
        const productDocs = readDocsSnap.slice(1);

        if (!shopDoc.exists()) throw new Error("Shop not found.");

        const productDataMap = new Map(productDocs.map(p => [p.id, p.data() as Product]));
        
        for (const item of data.items) {
          const productData = productDataMap.get(item.productId);
          const productRef = productRefs.get(item.productId);
          if (!productData || !productRef) throw new Error(`Product ${item.productName} not found.`);
          
          const piecesRequested = (item.boxQuantity * productData.piecesPerBox) + item.pieceQuantity;
          if (productData.currentStock < piecesRequested) {
            throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} pieces.`);
          }
          const newStock = productData.currentStock - piecesRequested;
          transaction.update(productRef, { currentStock: newStock });
        }

        const shopData = shopDoc.data() as Shop;
        const finalOutstanding = summary.totalAmount - data.amountPaid;
        const newOutstandingAmount = (shopData.outstandingAmount || 0) + finalOutstanding;
        transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });

        const orderDocRef = doc(collection(db, "orders"));
        const finalOrder: Omit<Order, 'id'> = {
          orderId: `ORD-${orderDocRef.id.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
          orderBookerId: currentUser.uid,
          orderBookerName: currentUser.displayName || '',
          shopId: selectedShop.id,
          shopName: selectedShop.name,
          storeId: assignment.storeId,
          date: new Date().toISOString(),
          items: data.items.map(i => ({
              ...i,
              pricingUnit: 'piece' // Defaulting here, you may want to refine this
          })),
          paymentType: data.paymentType,
          subtotal: summary.subtotal,
          discountType: data.discountType,
          discountValue: data.discountValue,
          discountAmount: summary.discountAmount,
          totalAmount: summary.totalAmount,
          amountPaid: data.amountPaid,
          outstandingAmountForThisOrder: finalOutstanding,
        };
        transaction.set(orderDocRef, finalOrder);
        return {id: orderDocRef.id, ...finalOrder};
      });

      toast({title: "Success", description: `Order for ${selectedShop.name} has been created.`});
      form.reset({ shopId: '', items: [], discountType: 'none', discountValue: 0, paymentType: 'credit', amountPaid: 0 });
      setNewlyCreatedOrder(orderToCreate);
      setIsBillDialogOpen(true);
    } catch (error: any) {
        console.error("Order submission error:", error);
        toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  }
  
  const handleDownloadPdf = () => {
    if (!newlyCreatedOrder) return;
    const input = document.getElementById(`bill-${newlyCreatedOrder.id}`);
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');
      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
        elementsToHide.forEach(el => (el as HTMLElement).style.display = '');
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgProps = pdf.getImageProperties(imgData);
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save(`Bill-${newlyCreatedOrder.orderId || newlyCreatedOrder.id}.pdf`);
      });
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading assignment...</p></div>;
  }
  
  if (!assignment) {
    return (
        <Card className="shadow-lg border-destructive">
            <CardHeader>
                <CardTitle className="flex items-center"><AlertCircle className="mr-2 h-6 w-6 text-destructive" /> No Assignment Found</CardTitle>
                <CardDescription>You do not have a duty assignment for today. Please contact your administrator.</CardDescription>
            </CardHeader>
        </Card>
    );
  }


  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><PlusCircle className="mr-2 h-6 w-6 text-primary" /> New Order</CardTitle>
          <CardDescription>Your assignment for today is set. Select a shop to begin.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
                <Label>Assigned Store</Label>
                <Input value={assignment.storeName} disabled leftIcon={Landmark} />
            </div>
            <div className="space-y-2">
                <Label>Assigned Area</Label>
                <Input value={assignment.areaName} disabled leftIcon={MapPin}/>
            </div>
            <div className="space-y-2">
                <Label htmlFor="shopId">Select Shop</Label>
                <Controller name="shopId" control={control} render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger id="shopId"><ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Choose a shop..." /></SelectTrigger>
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
                    <Button type="button" size="sm" onClick={handleAddProduct}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead className="w-2/5">Product</TableHead><TableHead>Box Qty</TableHead><TableHead>Piece Qty</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {fields.length === 0 ? (
                        <TableRow><TableCell colSpan={5} className="text-center h-24 text-muted-foreground"><PackageSearch className="mx-auto h-8 w-8 mb-2"/>No products in this order yet.</TableCell></TableRow>
                      ) : (
                        fields.map((field, index) => (
                          <TableRow key={field.id}>
                            <TableCell className="min-w-[200px]">
                              <Controller name={`items.${index}.productId`} control={control} render={({field}) => (
                                <Select value={field.value} onValueChange={(v) => handleProductChange(index, v)}>
                                    <SelectTrigger><SelectValue placeholder="Select a product..." /></SelectTrigger>
                                    <SelectContent>{availableProducts.map(p=>{
                                        const stockInBoxes = p.piecesPerBox > 0 ? Math.floor(p.currentStock / p.piecesPerBox) : 0;
                                        return <SelectItem key={p.id} value={p.id}>{p.name} ({stockInBoxes} boxes)</SelectItem>
                                    })}</SelectContent>
                                </Select>
                              )}/>
                            </TableCell>
                            <TableCell><Input type="number" min={0} placeholder="0" {...form.register(`items.${index}.boxQuantity`)} /></TableCell>
                            <TableCell><Input type="number" min={0} placeholder="0" {...form.register(`items.${index}.pieceQuantity`)} /></TableCell>
                            <TableCell className="text-right font-medium min-w-[120px]">Rs. {watch(`items.${index}.totalPrice`, 0).toFixed(2)}</TableCell>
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 mt-6">
                <div className="space-y-4">
                    <h3 className="text-lg font-semibold">Discount & Payment</h3>
                    <div className="grid grid-cols-2 gap-4">
                        <Controller name="discountType" control={control} render={({field}) => (
                             <Select onValueChange={field.onChange} value={field.value}>
                                <SelectTrigger><Percent className="mr-2 h-4 w-4" /><SelectValue placeholder="Discount Type"/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">No Discount</SelectItem>
                                    <SelectItem value="per_box">Per Box (Rs.)</SelectItem>
                                    <SelectItem value="per_piece">Per Piece (Rs.)</SelectItem>
                                </SelectContent>
                            </Select>
                        )} />
                        <Controller name="discountValue" control={control} render={({field}) => (
                           <Input type="number" placeholder="Discount Value" {...field} disabled={watchDiscountType === 'none'}/>
                        )} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                       <Controller name="paymentType" control={control} render={({field}) => (
                             <Select onValueChange={field.onChange} value={field.value}>
                                <SelectTrigger><SelectValue/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="credit">Credit</SelectItem>
                                    <SelectItem value="full_payment">Full Payment</SelectItem>
                                </SelectContent>
                            </Select>
                        )} />
                       <Controller name="amountPaid" control={control} render={({field}) => (
                           <Input type="number" placeholder="Amount Paid" {...field} disabled={watchPaymentType === 'full_payment'}/>
                        )} />
                    </div>
                </div>

                <div className="w-full space-y-2 rounded-lg bg-muted p-4">
                  <div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between items-center"><span className="text-muted-foreground">Discount</span><span className='text-destructive'>- Rs. {summary.discountAmount.toFixed(2)}</span></div>
                  <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div>
                  <div className="flex justify-between items-center"><span className="text-muted-foreground">Amount Paid</span><span>Rs. {amountPaid.toFixed(2)}</span></div>
                  <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span className="text-red-600">Balance Due</span><span className="text-red-600">Rs. {outstandingAmountForThisOrder.toFixed(2)}</span></div>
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

    <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Created Successfully</DialogTitle>
          </DialogHeader>
          {newlyCreatedOrder && <OrderBillView order={newlyCreatedOrder} />}
          <DialogFooter className="gap-2 sm:justify-end no-print">
            <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700">
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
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
    
