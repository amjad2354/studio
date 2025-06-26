
"use client";
import React, { useState, useEffect } from 'react';
import { useForm, useFieldArray, SubmitHandler, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { PlusCircle, Trash2, ShoppingBag, DollarSign, Printer, Store as StoreIcon, Loader2, Download, Percent, MapPin, AlertCircle } from 'lucide-react';
import type { Product, Shop, Order, DailyAssignment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import OrderBillView from './OrderBillView';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import type { ProcessOrderInput } from '@/ai/flows/process-order-flow';
import { startOfDay } from 'date-fns';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

const orderItemSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  productName: z.string(),
  quantity: z.coerce.number().int().positive("Quantity must be a positive integer"),
  pricingUnit: z.enum(['piece', 'box']),
  unitPrice: z.coerce.number(),
  totalPrice: z.coerce.number(),
});

const orderFormSchema = z.object({
  storeId: z.string().min(1, "Store selection is required"),
  shopId: z.string().min(1, "Shop selection is required"),
  paymentType: z.enum(['full', 'credit']),
  items: z.array(orderItemSchema).min(1, "At least one item must be added to the order"),
  subtotal: z.coerce.number(),
  discountType: z.enum(['fixed', 'percentage', 'per_piece', 'per_box']).default('fixed'),
  discountValue: z.coerce.number().nonnegative("Discount value cannot be negative").optional().default(0),
  discount: z.coerce.number(),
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
}).refine(data => {
  if (data.discountType === 'percentage') {
    return (data.discountValue || 0) <= 100;
  }
  return true;
}, {
  message: 'Percentage discount cannot exceed 100.',
  path: ['discountValue'],
}).refine(data => {
  if (data.discountType === 'fixed' && (data.discountValue || 0) > data.subtotal && data.subtotal > 0) {
    return false;
  }
  return true;
}, {
  message: "Fixed discount cannot be greater than subtotal.",
  path: ['discountValue']
});


type OrderFormValues = z.infer<typeof orderFormSchema>;

const StockDisplay = ({ stock, piecesPerBox }: { stock?: number, piecesPerBox?: number }) => {
    if (stock === undefined || piecesPerBox === undefined || piecesPerBox <= 0) {
        return 'N/A';
    }
    const boxes = Math.floor(stock / piecesPerBox);
    const pieces = stock % piecesPerBox;
    return `${boxes}b, ${pieces}p`;
};


export default function OrderInterface() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [shops, setShops] = useState<Shop[]>([]);
  const [productsForSelectedStore, setProductsForSelectedStore] = useState<Product[]>([]); 
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generatedOrderBill, setGeneratedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  const [assignedArea, setAssignedArea] = useState<{ id: string; name: string } | null>(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);

  const form = useForm<OrderFormValues>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: {
      storeId: currentUser?.assignedStoreId || "",
      shopId: "",
      paymentType: "full",
      items: [],
      subtotal: 0,
      discountType: 'fixed',
      discountValue: 0,
      discount: 0,
      totalAmount: 0,
      amountPaid: 0,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchItems = form.watch("items");
  const watchPaymentType = form.watch("paymentType");
  const watchShopId = form.watch("shopId");
  const watchDiscountType = form.watch("discountType");
  const watchDiscountValue = form.watch("discountValue");

  useEffect(() => {
    const fetchAssignmentAndShops = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      setAssignmentError(null);
      setShops([]); // Reset shops on each fetch
      
      try {
        const todayStr = startOfDay(new Date()).toISOString();
        const assignmentsQuery = query(
            collection(db, "assignments"),
            where("orderBookerId", "==", currentUser.uid),
            where("date", "==", todayStr)
        );
        const assignmentSnap = await getDocs(assignmentsQuery);

        if (assignmentSnap.empty) {
            setAssignmentError("No area assigned for today. Please contact an admin to create orders.");
            setIsLoading(false);
            return;
        }

        const assignment = assignmentSnap.docs[0].data() as DailyAssignment;
        setAssignedArea({ id: assignment.areaId, name: assignment.areaName || 'Unnamed Area' });

        const shopsQuery = query(collection(db, "shops"), where("areaId", "==", assignment.areaId));
        const shopsSnapshot = await getDocs(shopsQuery);
        setShops(shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));

      } catch (error) {
        console.error("Error fetching assignment and shops:", error);
        toast({ title: "Error", description: "Could not fetch your assignment for today.", variant: "destructive" });
        setAssignmentError("An error occurred while fetching your daily assignment.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchAssignmentAndShops();
  }, [currentUser, toast]);

  // Fetch products when the assigned store is available
  useEffect(() => {
    const fetchProductsForStore = async () => {
      const storeId = currentUser?.assignedStoreId;
      if (!storeId) {
        setProductsForSelectedStore([]);
        form.setValue("items", [], { shouldValidate: true });
        return;
      }
      
      setIsLoading(true);
      try {
        const productsQuery = query(collection(db, "products"), where("assignedStoreId", "==", storeId));
        const productsSnapshot = await getDocs(productsQuery);
        const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        setProductsForSelectedStore(fetchedProducts);

        const currentItems = form.getValues("items");
        const validProductIds = new Set(fetchedProducts.map(p => p.id));
        const itemsToKeep = currentItems.filter(item => validProductIds.has(item.productId));
        if (itemsToKeep.length !== currentItems.length) {
            form.setValue("items", itemsToKeep, { shouldValidate: true });
        }

      } catch (error) {
        console.error("Error fetching products for store:", error);
        toast({ title: "Error", description: "Could not fetch products for your assigned store.", variant: "destructive" });
        setProductsForSelectedStore([]);
      } finally {
        setIsLoading(false);
      }
    };

    if (currentUser?.assignedStoreId) {
        form.setValue('storeId', currentUser.assignedStoreId);
        fetchProductsForStore();
    }
  }, [currentUser?.assignedStoreId, toast, form]);


  useEffect(() => {
    const subtotal = watchItems.reduce((sum, item) => sum + (item.totalPrice || 0), 0);
    
    let calculatedDiscount = 0;
    const discountValue = watchDiscountValue || 0;

    if (discountValue > 0 && subtotal > 0) {
      switch (watchDiscountType) {
        case 'fixed':
          calculatedDiscount = discountValue;
          break;
        case 'percentage':
          calculatedDiscount = subtotal * (discountValue / 100);
          break;
        case 'per_piece':
          const totalUnits = watchItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
          calculatedDiscount = discountValue * totalUnits;
          break;
        case 'per_box':
          const totalBoxes = watchItems.reduce((sum, item) => {
              const product = productsForSelectedStore.find(p => p.id === item.productId);
              const piecesPerBox = product?.piecesPerBox;
              if (piecesPerBox && piecesPerBox > 0) {
                  return sum + Math.floor(item.quantity / piecesPerBox);
              }
              return sum;
          }, 0);
          calculatedDiscount = discountValue * totalBoxes;
          break;
        default:
          calculatedDiscount = 0;
      }
    }

    if (calculatedDiscount > subtotal) {
      calculatedDiscount = subtotal;
    }
    
    const totalAmount = subtotal - calculatedDiscount;
    const finalTotal = totalAmount < 0 ? 0 : totalAmount;

    form.setValue('subtotal', subtotal, { shouldValidate: true });
    form.setValue('discount', calculatedDiscount, { shouldValidate: true });
    form.setValue('totalAmount', finalTotal, { shouldValidate: true });

    if (watchPaymentType === 'full') {
      form.setValue('amountPaid', finalTotal, { shouldValidate: true });
    }
  }, [watchItems, watchPaymentType, watchDiscountType, watchDiscountValue, form, productsForSelectedStore]);


  const handleAddProductItem = () => {
    const availableProductsToAdd = productsForSelectedStore.filter(
      p => !watchItems.some(item => item.productId === p.id) && p.currentStock > 0
    );

    if (availableProductsToAdd.length > 0) {
      append({
        productId: "",
        productName: "",
        quantity: 1,
        pricingUnit: 'piece',
        unitPrice: 0,
        totalPrice: 0
      });
    } else {
      toast({ title: "No More Products", description: "All available products from your assigned store have been added or are out of stock.", variant: "default" });
    }
  };

  const onSubmit: SubmitHandler<OrderFormValues> = async (data) => {
    if (!currentUser || !currentUser.uid) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
    if (!data.storeId) {
        toast({ title: "Configuration Error", description: "You do not have an assigned store. Please contact an admin.", variant: "destructive"});
        return;
    }
    setIsSubmitting(true);

    const selectedShop = shops.find(s => s.id === data.shopId);
    if (!selectedShop) {
      toast({ title: "Error", description: "Selected shop not found.", variant: "destructive" });
      setIsSubmitting(false);
      return;
    }

    // Client-side stock check for immediate feedback
    for (const item of data.items) {
        const product = productsForSelectedStore.find(p => p.id === item.productId);
        if (!product) {
            toast({ title: "Error", description: `Product ${item.productName} not found in available products.`, variant: "destructive"});
            setIsSubmitting(false);
            return;
        }
        const piecesPerBox = product.piecesPerBox || 1;
        const requestedPieces = item.pricingUnit === 'box' ? item.quantity * piecesPerBox : item.quantity;
        if (requestedPieces > product.currentStock) {
            toast({ title: "Stock Issue", description: `Not enough stock for ${item.productName}. Available: ${product.currentStock} pieces. Requested: ${requestedPieces} pieces.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
    }

    try {
      const { processOrder } = await import('@/ai/flows/process-order-flow');
      
      const inputForFlow: ProcessOrderInput = {
        orderBookerId: currentUser.uid,
        orderBookerName: currentUser.displayName || 'N/A',
        shopId: data.shopId,
        shopName: selectedShop.name,
        storeId: data.storeId,
        items: data.items,
        paymentType: data.paymentType,
        subtotal: data.subtotal,
        discount: data.discount,
        discountType: data.discountType,
        discountValue: data.discountValue,
        totalAmount: data.totalAmount,
        amountPaid: data.amountPaid || 0,
      };

      const createdOrder = await processOrder(inputForFlow);

      // Optimistically update client state for shop balance
      const newShopOutstandingAmount = (selectedShop.outstandingAmount || 0) + createdOrder.outstandingAmountForThisOrder;
      
      setShops(prevShops => 
        prevShops.map(s => 
          s.id === data.shopId 
            ? { ...s, outstandingAmount: newShopOutstandingAmount } 
            : s
        )
      );

      // Re-fetch products for the current store to get updated stock
      const productsQuery = query(collection(db, "products"), where("assignedStoreId", "==", data.storeId));
      const productsSnapshot = await getDocs(productsQuery);
      const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      setProductsForSelectedStore(fetchedProducts);

      setGeneratedOrderBill(createdOrder);
      setIsBillDialogOpen(true);

      toast({ title: "Success", description: "Order recorded and bill generated successfully." });
      form.reset({
          storeId: data.storeId, 
          shopId: "", 
          items:[], 
          paymentType: "full", 
          subtotal: 0,
          discountType: 'fixed',
          discountValue: 0,
          discount: 0,
          totalAmount:0, 
          amountPaid:0
      });

    } catch (error: any) {
      console.error("Error processing order:", error);
      toast({ title: "Error", description: `Could not process order: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };
  
  const handleDownloadPdf = () => {
    if (!generatedOrderBill) return;
    const input = document.getElementById(`bill-${generatedOrderBill.id}`);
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
        pdf.save(`Bill-${generatedOrderBill.orderId || generatedOrderBill.id}.pdf`);
      });
    }
  };


  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading order interface...</p></div>;
  }
  
  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><ShoppingBag className="mr-2 h-6 w-6 text-primary" /> Create New Order</CardTitle>
        <CardDescription>Select products, specify quantities, and record order details.</CardDescription>
      </CardHeader>
      <CardContent>
        {assignmentError && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Action Required</AlertTitle>
            <AlertDescription>{assignmentError}</AlertDescription>
          </Alert>
        )}
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <Label>Order From Store</Label>
              <div className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-muted px-3 py-2 text-sm">
                <span className="font-medium text-muted-foreground">{currentUser?.assignedStoreName || 'No store assigned'}</span>
                <StoreIcon className="h-4 w-4 text-muted-foreground" />
              </div>
              {form.formState.errors.storeId && <p className="text-sm text-destructive">{form.formState.errors.storeId.message}</p>}
               {!currentUser?.assignedStoreId && !isLoading && (
                  <p className="text-sm text-destructive mt-1">You are not assigned to a store. Please contact an administrator.</p>
              )}
            </div>
             <div>
              <Label>Assigned Area for Today</Label>
              <div className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-muted px-3 py-2 text-sm">
                  <span className="font-medium text-muted-foreground">{assignedArea?.name || (isLoading ? 'Checking...' : 'None')}</span>
                  <MapPin className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
            <div>
              <Label htmlFor="shopId">Order For Shop</Label>
              <Select 
                value={form.watch("shopId")} 
                onValueChange={(value) => form.setValue("shopId", value, {shouldValidate: true})}
                disabled={!!assignmentError || shops.length === 0}
              >
                <SelectTrigger id="shopId">
                  <SelectValue placeholder="Select a shop in your area" />
                </SelectTrigger>
                <SelectContent>
                  {shops.map(shop => (
                    <SelectItem key={shop.id} value={shop.id}>{shop.name} (Owes: Rs. {shop.outstandingAmount.toFixed(2)})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {shops.length === 0 && !assignmentError && !isLoading && (
                  <p className="text-sm text-muted-foreground mt-1">No shops found in your assigned area.</p>
              )}
              {form.formState.errors.shopId && <p className="text-sm text-destructive">{form.formState.errors.shopId.message}</p>}
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg font-headline flex items-center"><ShoppingBag className="mr-2 h-5 w-5"/>Order Items</CardTitle>
              <Button type="button" size="sm" variant="outline" onClick={handleAddProductItem} disabled={!!assignmentError || !currentUser?.assignedStoreId || productsForSelectedStore.filter(p => p.currentStock > 0).length === 0 || productsForSelectedStore.filter(p => !watchItems.some(item => item.productId === p.id) && p.currentStock > 0).length === 0}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
              </Button>
            </CardHeader>
            <CardContent>
              {isLoading && currentUser?.assignedStoreId ? (
                 <div className="flex items-center justify-center h-24"><Loader2 className="w-8 h-8 animate-spin text-primary" /> <p className="ml-2">Loading products...</p></div>
              ) : !currentUser?.assignedStoreId ? (
                 <p className="text-muted-foreground text-center py-4">Please contact an admin to be assigned to a store.</p>
              ) : fields.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No items added. Add products to create an order.</p>
              ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[30%]">Product</TableHead>
                      <TableHead className="w-[15%]">Pricing Unit</TableHead>
                      <TableHead className="w-[10%] text-right">Stock</TableHead>
                      <TableHead className="w-[15%] text-right">Quantity</TableHead>
                      <TableHead className="w-[15%] text-right">Unit Price</TableHead>
                      <TableHead className="w-[10%] text-right">Total</TableHead>
                      <TableHead className="w-[5%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((field, index) => {
                       const selectedProductInfo = productsForSelectedStore.find(p => p.id === watchItems[index]?.productId);
                       const availableProductsForDropdown = productsForSelectedStore.filter(
                         p => p.currentStock > 0 && (!watchItems.some((added, i) => i !== index && added.productId === p.id) || p.id === watchItems[index]?.productId)
                       );

                        const item = watchItems[index];
                        if (!item) return null;

                       return (
                        <TableRow key={field.id}>
                          <TableCell>
                             <Controller
                                control={form.control}
                                name={`items.${index}.productId`}
                                render={({ field: controllerField }) => (
                                    <Select
                                        onValueChange={(value) => {
                                            controllerField.onChange(value);
                                            const product = productsForSelectedStore.find(p => p.id === value);
                                            if (product) {
                                                form.setValue(`items.${index}.productName`, product.name);
                                                form.setValue(`items.${index}.pricingUnit`, 'piece');
                                                form.setValue(`items.${index}.unitPrice`, product.pricePerPiece);
                                                form.setValue(`items.${index}.totalPrice`, (form.getValues(`items.${index}.quantity`) || 1) * product.pricePerPiece);
                                            }
                                        }}
                                        value={controllerField.value}
                                        disabled={!currentUser?.assignedStoreId}
                                    >
                                        <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                                        <SelectContent>
                                            {availableProductsForDropdown.map(p => (
                                                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                             {form.formState.errors.items?.[index]?.productId && <p className="text-sm text-destructive">{form.formState.errors.items[index]?.productId?.message}</p>}
                          </TableCell>
                          <TableCell>
                            <Controller
                                control={form.control}
                                name={`items.${index}.pricingUnit`}
                                render={({ field: controllerField }) => (
                                    <Select
                                        onValueChange={(value: 'piece' | 'box') => {
                                            controllerField.onChange(value);
                                            const product = productsForSelectedStore.find(p => p.id === item.productId);
                                            if (product) {
                                                const newUnitPrice = value === 'box' ? product.pricePerBox : product.pricePerPiece;
                                                form.setValue(`items.${index}.unitPrice`, newUnitPrice);
                                                form.setValue(`items.${index}.totalPrice`, item.quantity * newUnitPrice);
                                            }
                                        }}
                                        value={controllerField.value}
                                        disabled={!item.productId}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="piece">Piece</SelectItem>
                                            <SelectItem value="box">Box</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                          </TableCell>
                           <TableCell className="text-right">
                                <StockDisplay stock={selectedProductInfo?.currentStock} piecesPerBox={selectedProductInfo?.piecesPerBox} />
                           </TableCell>
                          <TableCell>
                            <Controller
                                name={`items.${index}.quantity`}
                                control={form.control}
                                render={({ field: controllerField }) => (
                                    <Input
                                        type="number"
                                        min="1"
                                        className="text-right"
                                        disabled={!selectedProductInfo}
                                        {...controllerField}
                                        onChange={(e) => {
                                            let quantity = Number(e.target.value) || 0;
                                            if (selectedProductInfo) {
                                                const piecesPerBox = selectedProductInfo.piecesPerBox || 1;
                                                const pricingUnit = form.getValues(`items.${index}.pricingUnit`);
                                                const requestedPieces = pricingUnit === 'box' ? quantity * piecesPerBox : quantity;
                                                if (requestedPieces > selectedProductInfo.currentStock) {
                                                    const maxAllowed = Math.floor(selectedProductInfo.currentStock / (pricingUnit === 'box' ? piecesPerBox : 1));
                                                    toast({ title: "Stock Alert", description: `Max ${maxAllowed} ${pricingUnit}s available. Adjusting quantity.`, variant: "destructive" });
                                                    quantity = maxAllowed;
                                                    e.target.value = String(quantity);
                                                }
                                            }
                                            controllerField.onChange(quantity);
                                            const newTotalPrice = quantity * (item.unitPrice || 0);
                                            if (item.totalPrice !== newTotalPrice) {
                                                form.setValue(`items.${index}.totalPrice`, newTotalPrice, { shouldDirty: true });
                                            }
                                        }}
                                    />
                                )}
                            />
                            {form.formState.errors.items?.[index]?.quantity && <p className="text-sm text-destructive">{form.formState.errors.items[index]?.quantity?.message}</p>}
                          </TableCell>
                          <TableCell className="text-right">Rs. {(watchItems[index]?.unitPrice ?? 0).toFixed(2)}</TableCell>
                          <TableCell className="text-right">Rs. {(watchItems[index]?.totalPrice ?? 0).toFixed(2)}</TableCell>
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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
            <div>
              <Label htmlFor="discountType">Discount Type</Label>
               <Controller
                  control={form.control}
                  name="discountType"
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                        <SelectTrigger id="discountType"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="fixed">Fixed (Rs.)</SelectItem>
                            <SelectItem value="percentage">Percentage (%)</SelectItem>
                            <SelectItem value="per_piece">Per Piece (Rs.)</SelectItem>
                            <SelectItem value="per_box">Per Box (Rs.)</SelectItem>
                        </SelectContent>
                    </Select>
                  )}
                />
            </div>
             <div>
                <Label htmlFor="discountValue">Discount Value</Label>
                <div className="relative">
                    <Input 
                        id="discountValue" 
                        type="number" 
                        step={watchDiscountType === 'percentage' ? '0.1' : '0.01'} 
                        min="0"
                        className="pl-8"
                        placeholder="0.00"
                        {...form.register("discountValue")} 
                    />
                    {watchDiscountType === 'percentage' ? (
                        <Percent className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    ) : (
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">Rs.</span>
                    )}
                </div>
                {form.formState.errors.discountValue && <p className="text-sm text-destructive">{form.formState.errors.discountValue.message}</p>}
            </div>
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


          <CardFooter className="flex flex-col md:flex-row items-center justify-between gap-4 p-0 pt-6">
            <div className="w-full md:w-auto text-right space-y-1">
                 <p className="text-muted-foreground">Subtotal: <span className="font-medium">Rs. {form.watch("subtotal").toFixed(2)}</span></p>
                {form.watch("discount") > 0 && (
                    <p className="text-muted-foreground text-green-600">Discount: <span className="font-medium">- Rs. {form.watch("discount").toFixed(2)}</span></p>
                )}
                <p className="text-2xl font-bold font-headline">
                  Total: Rs. {form.watch("totalAmount").toFixed(2)}
                </p>
            </div>
            <Button type="submit" className="w-full md:w-auto bg-primary hover:bg-primary/90" disabled={isSubmitting || !!assignmentError || fields.length === 0 || !currentUser?.assignedStoreId || !watchShopId}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : <DollarSign className="mr-2 h-5 w-5" />}
              {isSubmitting ? 'Processing...' : 'Create Order & Generate Bill'}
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
          {generatedOrderBill && <OrderBillView order={generatedOrderBill} />}
          <DialogFooter className="gap-2 sm:justify-end">
            <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700 no-print">
              <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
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
