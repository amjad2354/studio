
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
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, PackageSearch, Percent, Printer, Download, BookUser, AlertCircle, Plus, Minus } from 'lucide-react';
import type { Shop, Product, Store, Area, Order, DailyAssignment, OrderItem as OrderItemType } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where, runTransaction, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import OrderBillView from '@/components/shared/OrderBillView';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useIsMobile } from '@/hooks/use-mobile';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';


const orderItemSchema = z.object({
  productId: z.string().min(1, "Product must be selected."),
  productName: z.string(),
  boxQuantity: z.coerce.number().int().min(0).default(0),
  pieceQuantity: z.coerce.number().int().min(0).default(0),
  discountType: z.enum(['none', 'fixed', 'per_box', 'per_piece']).default('none'),
  discountValue: z.coerce.number().min(0).default(0),
}).refine(data => data.boxQuantity > 0 || data.pieceQuantity > 0, {
  message: "At least one box or piece is required.",
  path: ["boxQuantity"],
});

const newOrderSchema = z.object({
  shopId: z.string().min(1, "Please select a shop."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
  paymentType: z.string().min(1, "Payment type is required"),
  amountPaid: z.coerce.number().min(0).default(0),
});

type NewOrderFormValues = z.infer<typeof newOrderSchema>;

export default function NewOrderView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  
  const [assignment, setAssignment] = useState<DailyAssignment | null>(null);
  const [availableShops, setAvailableShops] = useState<Shop[]>([]);
  const [availableProducts, setAvailableProducts] = useState<Product[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [newlyCreatedOrder, setNewlyCreatedOrder] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  const [openSheetForIndex, setOpenSheetForIndex] = useState<number | null>(null);
  const [sheetSearchTerm, setSheetSearchTerm] = useState('');

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { 
      shopId: '', 
      items: [], 
      paymentType: 'credit', 
      amountPaid: 0,
    },
  });
  const { control, watch, setValue, getValues, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  
  const watchedFormValues = watch();

  const fetchAssignmentAndData = useCallback(async () => {
    if (!currentUser) {
        setIsLoading(false);
        return;
    }
    setIsLoading(true);
    try {
        const assignmentQuery = query(
            collection(db, "assignments"),
            where("orderBookerId", "==", currentUser.uid)
        );
        const assignmentsSnap = await getDocs(assignmentQuery);
        const allAssignments = assignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment));

        const todaysAssignment = allAssignments.find(a => {
            const todayStart = startOfDay(new Date());
            const todayEnd = endOfDay(new Date());
            const assignmentDate = new Date(a.date);
            return isWithinInterval(assignmentDate, { start: todayStart, end: todayEnd });
        });

        if (!todaysAssignment) {
            setAssignment(null);
            setAvailableShops([]);
            setAvailableProducts([]);
        } else {
            setAssignment(todaysAssignment);
            
            const [productsSnap, shopsSnap] = await Promise.all([
                getDocs(query(collection(db, "products"), where("assignedStoreId", "==", todaysAssignment.storeId))),
                getDocs(query(collection(db, "shops"), where("areaId", "==", todaysAssignment.areaId)))
            ]);

            const fetchedProducts = productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));

            const customSort = (a: Product, b: Product) => {
                const regex = /^(.*?)\s*(\d*\.?\d+)\s*(ml|l|g|kg|ltr)?\s*$/i;

                const matchA = a.name.match(regex);
                const matchB = b.name.match(regex);

                if (matchA && matchB) {
                    const nameA = matchA[1].trim();
                    const nameB = matchB[1].trim();

                    if (nameA.toLowerCase() === nameB.toLowerCase()) {
                        const capacityA = parseFloat(matchA[2]);
                        const capacityB = parseFloat(matchB[2]);
                        return capacityA - capacityB;
                    }
                    return nameA.localeCompare(nameB);
                }
                
                return a.name.localeCompare(b.name);
            };

            fetchedProducts.sort(customSort);
            setAvailableProducts(fetchedProducts);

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


  const summary = useMemo(() => {
    const { items, amountPaid } = watchedFormValues;
  
    let subtotal = 0;
    let totalDiscount = 0;

    const processedItems = items.map(item => {
        const product = availableProducts.find(p => p.id === item.productId);
        if (!product) {
            return { ...item, itemSubtotal: 0, itemDiscount: 0, itemTotal: 0, pricePerBox: 0, pricePerPiece: 0 };
        }
        
        const itemSubtotal = (item.boxQuantity * product.pricePerBox) + (item.pieceQuantity * product.pricePerPiece);
        
        let itemDiscount = 0;
        const discountValueNum = Number(item.discountValue) || 0;

        switch(item.discountType) {
            case 'fixed':
                itemDiscount = discountValueNum;
                break;
            case 'per_box':
                itemDiscount = item.boxQuantity * discountValueNum;
                break;
            case 'per_piece':
                const totalPieces = (item.boxQuantity * product.piecesPerBox) + item.pieceQuantity;
                itemDiscount = totalPieces * discountValueNum;
                break;
            default: // 'none'
                itemDiscount = 0;
        }

        if (itemDiscount > itemSubtotal) {
            itemDiscount = itemSubtotal;
        }
        
        const itemTotal = itemSubtotal - itemDiscount;

        subtotal += itemSubtotal;
        totalDiscount += itemDiscount;

        return { ...item, itemSubtotal, itemDiscount, itemTotal, pricePerBox: product.pricePerBox, pricePerPiece: product.pricePerPiece };
    });

    const totalAmount = subtotal - totalDiscount;
    const amountPaidNum = Number(amountPaid) || 0;
    const outstandingAmountForThisOrder = totalAmount - amountPaidNum;

    return {
        processedItems,
        subtotal,
        discountAmount: totalDiscount,
        totalAmount,
        outstandingAmountForThisOrder,
    };
}, [watchedFormValues, availableProducts]);

  useEffect(() => {
    if (watchedFormValues.paymentType === 'full_payment') {
      setValue('amountPaid', summary.totalAmount > 0 ? summary.totalAmount : 0, { shouldValidate: true });
    }
  }, [watchedFormValues.paymentType, summary.totalAmount, setValue]);

  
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
          discountType: 'none',
          discountValue: 0,
      });
  }

  const handleProductChange = (index: number, productId: string) => {
    const product = availableProducts.find(p => p.id === productId);
    if (product) {
        setValue(`items.${index}.productName`, product.name);
        setValue(`items.${index}.productId`, productId, { shouldValidate: true });
        setValue(`items.${index}.boxQuantity`, 0);
        setValue(`items.${index}.pieceQuantity`, 0);
        setValue(`items.${index}.discountType`, 'none');
        setValue(`items.${index}.discountValue`, 0);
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
        const finalOutstanding = summary.totalAmount - (Number(data.amountPaid) || 0);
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
          items: summary.processedItems.map(i => {
              const productInfo = availableProducts.find(p => p.id === i.productId);
              return {
                  productId: i.productId,
                  productName: i.productName,
                  boxQuantity: i.boxQuantity,
                  pieceQuantity: i.pieceQuantity,
                  pricePerBox: i.pricePerBox,
                  pricePerPiece: i.pricePerPiece,
                  totalPrice: i.itemTotal,
                  itemSubtotal: i.itemSubtotal,
                  itemDiscount: i.itemDiscount,
                  discountType: i.discountType,
                  discountValue: i.discountValue,
                  quantity: (i.boxQuantity * (productInfo?.piecesPerBox || 1)) + i.pieceQuantity,
                  pricingUnit: 'piece', // This might be legacy, but keep for now if bill view depends on it
              } as OrderItemType;
          }),
          paymentType: data.paymentType,
          subtotal: summary.subtotal,
          discountAmount: summary.discountAmount,
          totalAmount: summary.totalAmount,
          amountPaid: Number(data.amountPaid) || 0,
          outstandingAmountForThisOrder: summary.outstandingAmountForThisOrder,
        };
        transaction.set(orderDocRef, finalOrder);
        return {id: orderDocRef.id, ...finalOrder};
      });

      toast({title: "Success", description: `Order for ${selectedShop.name} has been created.`});
      form.reset({ shopId: '', items: [], paymentType: 'credit', amountPaid: 0 });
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

        const pageCount = pdf.internal.getNumberOfPages();
        const date = new Date();
        const footerText1 = `Generated on: ${date.toLocaleString()}`;
        const footerText2 = "This is a system-generated document.";

        for (let i = 1; i <= pageCount; i++) {
            pdf.setPage(i);
            const pageSize = pdf.internal.pageSize;
            const pgWidth = pageSize.getWidth();
            const pgHeight = pageSize.getHeight();
            pdf.setFontSize(8);
            pdf.setTextColor(150);
            pdf.text(footerText1, 14, pgHeight - 10);
            pdf.text(footerText2, pgWidth / 2, pgHeight - 10, { align: 'center' });
        }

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

  if (availableShops.length === 0) {
    return (
        <Card className="shadow-lg border-orange-500 dark:border-orange-400">
            <CardHeader>
                <CardTitle className="flex items-center text-orange-600 dark:text-orange-400"><AlertCircle className="mr-2 h-6 w-6" /> No Shops Found in Area</CardTitle>
                <CardDescription>
                    There are no shops yet added in your assigned area: <strong>{assignment.areaName}</strong>. 
                    <br/>
                    Please go to "My Shops" to add one, or contact your administrator if shops should be available.
                </CardDescription>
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
                    <TableHeader><TableRow>
                        <TableHead className="w-[20%]">Product</TableHead>
                        <TableHead className="w-36 text-center">Box Qty</TableHead>
                        <TableHead className="w-36 text-center">Piece Qty</TableHead>
                        <TableHead className="w-[15%]">Discount</TableHead>
                        <TableHead className="w-36 text-center">Value</TableHead>
                        <TableHead className="text-right">Item Total</TableHead>
                        <TableHead>Action</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {fields.length === 0 ? (
                        <TableRow><TableCell colSpan={7} className="text-center h-24 text-muted-foreground"><PackageSearch className="mx-auto h-8 w-8 mb-2"/>No products in this order yet.</TableCell></TableRow>
                      ) : (
                        fields.map((field, index) => (
                          <TableRow key={field.id} className="align-top">
                            <TableCell>
                                {isMobile ? (
                                    <Controller
                                        name={`items.${index}.productId`}
                                        control={control}
                                        render={({ field }) => {
                                            const selectedProduct = availableProducts.find(p => p.id === field.value);
                                            const filteredProducts = availableProducts.filter(p => 
                                                p.name.toLowerCase().includes(sheetSearchTerm.toLowerCase())
                                            );
                                            return (
                                                <>
                                                    <div className="font-medium mb-2 truncate h-6">{selectedProduct?.name || "Select a product"}</div>
                                                    <Sheet
                                                        open={openSheetForIndex === index}
                                                        onOpenChange={(isOpen) => {
                                                            if (isOpen) {
                                                                setOpenSheetForIndex(index);
                                                                setSheetSearchTerm('');
                                                            } else {
                                                                setOpenSheetForIndex(null);
                                                            }
                                                        }}
                                                    >
                                                        <SheetTrigger asChild>
                                                            <Button variant="outline" size="sm">
                                                                <PackageSearch className="mr-2 h-4 w-4" />
                                                                {selectedProduct ? 'Change' : 'Select'}
                                                            </Button>
                                                        </SheetTrigger>
                                                        <SheetContent side="bottom" className="h-[90vh] flex flex-col p-0">
                                                            <SheetHeader className="p-4 border-b">
                                                                <SheetTitle>Select a Product</SheetTitle>
                                                            </SheetHeader>
                                                            <div className="p-4 border-b">
                                                                <Input
                                                                    placeholder="Search products..."
                                                                    value={sheetSearchTerm}
                                                                    onChange={(e) => setSheetSearchTerm(e.target.value)}
                                                                />
                                                            </div>
                                                            <ScrollArea className="flex-1">
                                                                <div className="p-4 space-y-1">
                                                                    {filteredProducts.map(p => {
                                                                        const stockInBoxes = p.piecesPerBox > 0 ? Math.floor(p.currentStock / p.piecesPerBox) : 0;
                                                                        const stockInPieces = p.piecesPerBox > 0 ? p.currentStock % p.piecesPerBox : p.currentStock;
                                                                        return (
                                                                            <Button
                                                                                key={p.id}
                                                                                variant={field.value === p.id ? "default" : "outline"}
                                                                                className="w-full justify-between h-auto min-h-[4rem] py-2 text-left flex items-center"
                                                                                onClick={() => {
                                                                                    handleProductChange(index, p.id);
                                                                                    field.onChange(p.id);
                                                                                    setOpenSheetForIndex(null);
                                                                                }}
                                                                            >
                                                                                <div className="flex-1 flex flex-col pr-2">
                                                                                    <span className={cn(
                                                                                        "whitespace-normal",
                                                                                        field.value === p.id && "font-bold"
                                                                                    )}>{p.name}</span>
                                                                                    <span className="text-xs text-muted-foreground">
                                                                                        Rs. {p.pricePerPiece} / Rs. {p.pricePerBox}
                                                                                    </span>
                                                                                </div>
                                                                                <span className="text-sm font-semibold whitespace-nowrap">
                                                                                    {stockInBoxes}b, {stockInPieces}p
                                                                                </span>
                                                                            </Button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </ScrollArea>
                                                        </SheetContent>
                                                    </Sheet>
                                                </>
                                            );
                                        }}
                                    />
                                ) : (
                                    <Controller name={`items.${index}.productId`} control={control} render={({field}) => (
                                        <Select value={field.value} onValueChange={(v) => handleProductChange(index, v)}>
                                            <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                                            <SelectContent>
                                            <ScrollArea className="h-72 w-full pr-3">
                                                {availableProducts.map(p=>{
                                                    const stockInBoxes = p.piecesPerBox > 0 ? Math.floor(p.currentStock / p.piecesPerBox) : 0;
                                                    const stockInPieces = p.piecesPerBox > 0 ? p.currentStock % p.piecesPerBox : p.currentStock;
                                                    return <SelectItem key={p.id} value={p.id}>{p.name} ({stockInBoxes}b, {stockInPieces}p)</SelectItem>
                                                })}
                                            </ScrollArea>
                                            </SelectContent>
                                        </Select>
                                    )}/>
                                )}
                                {errors.items?.[index]?.productId && (
                                    <p className="text-sm text-destructive mt-1">{errors.items[index]?.productId?.message}</p>
                                )}
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center justify-center space-x-1">
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.boxQuantity`)) || 0; setValue(`items.${index}.boxQuantity`, Math.max(0, currentVal - 1)); }}>
                                        <Minus className="h-4 w-4" />
                                    </Button>
                                    <Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.boxQuantity`)} />
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.boxQuantity`)) || 0; setValue(`items.${index}.boxQuantity`, currentVal + 1); }}>
                                        <Plus className="h-4 w-4" />
                                    </Button>
                                </div>
                            </TableCell>
                            <TableCell>
                               <div className="flex items-center justify-center space-x-1">
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.pieceQuantity`)) || 0; setValue(`items.${index}.pieceQuantity`, Math.max(0, currentVal - 1)); }}>
                                        <Minus className="h-4 w-4" />
                                    </Button>
                                    <Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.pieceQuantity`)} />
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.pieceQuantity`)) || 0; setValue(`items.${index}.pieceQuantity`, currentVal + 1); }}>
                                        <Plus className="h-4 w-4" />
                                    </Button>
                                </div>
                            </TableCell>
                            <TableCell>
                                <Controller name={`items.${index}.discountType`} control={control} render={({field}) => (
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">None</SelectItem>
                                            <SelectItem value="fixed">Fixed (Rs.)</SelectItem>
                                            <SelectItem value="per_box">Per Box (Rs.)</SelectItem>
                                            <SelectItem value="per_piece">Per Piece (Rs.)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}/>
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center justify-center space-x-1">
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.discountValue`)) || 0; setValue(`items.${index}.discountValue`, Math.max(0, currentVal - 1)); }} disabled={watchedFormValues.items[index].discountType === 'none'}>
                                        <Minus className="h-4 w-4" />
                                    </Button>
                                    <Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.discountValue`)} disabled={watchedFormValues.items[index].discountType === 'none'} />
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.discountValue`)) || 0; setValue(`items.${index}.discountValue`, currentVal + 1); }} disabled={watchedFormValues.items[index].discountType === 'none'}>
                                        <Plus className="h-4 w-4" />
                                    </Button>
                                </div>
                            </TableCell>
                            <TableCell className="text-right font-medium">
                                Rs. {summary.processedItems[index]?.itemTotal.toFixed(2) ?? '0.00'}
                            </TableCell>
                            <TableCell>
                                <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4"/></Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
                {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || errors.items.root?.message}</p>}
              </CardContent>
            </Card>
            
            {watchedFormValues.items.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 mt-6">
                     <div></div>
                     <div className="w-full space-y-4 rounded-lg bg-muted p-4">
                        <div className="space-y-2">
                           <div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div>
                           <div className="flex justify-between items-center"><span className="text-muted-foreground">Total Discount</span><span className='text-destructive'>- Rs. {summary.discountAmount.toFixed(2)}</span></div>
                           <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div>
                        </div>
                        <div className="space-y-2 border-t pt-4">
                            <Label>Payment</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Controller name="paymentType" control={control} render={({field}) => (
                                        <Select onValueChange={field.onChange} value={field.value}>
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="credit">Credit</SelectItem>
                                            <SelectItem value="full_payment">Full Payment</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}/>
                                <Controller name="amountPaid" control={control} render={({field}) => (
                                    <Input type="number" placeholder="Amount Paid" {...field} disabled={watchedFormValues.paymentType === 'full_payment'}/>
                                )} />
                            </div>
                        </div>
                         <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span className="text-red-600">Balance Due</span><span className="text-red-600">Rs. {summary.outstandingAmountForThisOrder.toFixed(2)}</span></div>
                    </div>
                </div>
            )}
        </CardContent>
        <CardFooter>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || watchedFormValues.items.length === 0}>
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
