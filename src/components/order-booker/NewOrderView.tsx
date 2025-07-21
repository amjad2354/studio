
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
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, PackageSearch, Percent, Printer, Download, BookUser, AlertCircle, Plus, Minus, Edit, Package } from 'lucide-react';
import type { Shop, Product, Store, Area, Order, DailyAssignment, OrderItem as OrderItemType, UserProfile } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where, runTransaction, doc, getDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import OrderBillView from '@/components/shared/OrderBillView';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { ScrollArea } from '@/components/ui/scroll-area';


const orderItemSchema = z.object({
  productId: z.string().min(1, "Product must be selected."),
  productName: z.string(),
  boxQuantity: z.coerce.number().int().min(0).default(0),
  pieceQuantity: z.coerce.number().int().min(0).default(0),
  discountType: z.enum(['none', 'fixed', 'per_box']).default('none'),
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

interface NewOrderViewProps {
  orderIdToEdit?: string | null;
  onOrderProcessed: () => void;
  isAdminEdit?: boolean;
}

export default function NewOrderView({ orderIdToEdit, onOrderProcessed, isAdminEdit = false }: NewOrderViewProps) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [assignment, setAssignment] = useState<DailyAssignment | null>(null);
  const [allShops, setAllShops] = useState<Shop[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allAreas, setAllAreas] = useState<Area[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [finalizedOrderForBill, setFinalizedOrderForBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  
  const [isProductSelectorOpen, setIsProductSelectorOpen] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState('');
  
  const [isShopSelectorOpen, setIsShopSelectorOpen] = useState(false);
  const [shopSearchTerm, setShopSearchTerm] = useState('');
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');

  const isEditMode = !!orderIdToEdit;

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

  const fetchAndPrepareData = useCallback(async () => {
    if (!currentUser) {
        setIsLoading(false);
        return;
    }
    setIsLoading(true);
    try {
      if (isAdminEdit && orderIdToEdit) {
        // Admin is editing, fetch all necessary data
        const [productsSnap, shopsSnap, usersSnap, orderSnap, areasSnap] = await Promise.all([
          getDocs(collection(db, "products")),
          getDocs(collection(db, "shops")),
          getDocs(collection(db, "users")),
          getDoc(doc(db, 'orders', orderIdToEdit)),
          getDocs(collection(db, 'areas'))
        ]);

        const fetchedProducts = productsSnap.docs.map(d => ({id: d.id, ...d.data()} as Product)).sort((a,b)=>a.name.localeCompare(b.name));
        setAllProducts(fetchedProducts);
        setAllShops(shopsSnap.docs.map(d => ({id: d.id, ...d.data()} as Shop)));
        setAllUsers(usersSnap.docs.map(d => ({uid: d.id, ...d.data()} as UserProfile)));
        setAllAreas(areasSnap.docs.map(d => ({id: d.id, ...d.data()} as Area)));

        if (orderSnap.exists()) {
          const orderData = orderSnap.data() as Order;
          form.reset({
            shopId: orderData.shopId,
            paymentType: orderData.paymentType,
            amountPaid: orderData.amountPaid,
            items: orderData.items.map(item => ({
              productId: item.productId, productName: item.productName, boxQuantity: item.boxQuantity,
              pieceQuantity: item.pieceQuantity, discountType: item.discountType, discountValue: item.discountValue,
            }))
          });
        } else {
          toast({ title: "Error", description: "Order to edit not found.", variant: "destructive" });
          onOrderProcessed();
        }

      } else { // Order Booker flow
        const assignmentQuery = query(collection(db, "assignments"), where("orderBookerId", "==", currentUser.uid));
        const assignmentsSnap = await getDocs(assignmentQuery);
        const allAssignments = assignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment));

        const todaysAssignment = allAssignments.find(a => isWithinInterval(new Date(), { start: startOfDay(new Date(a.date)), end: endOfDay(new Date(a.date)) }));

        if (!todaysAssignment) {
            setAssignment(null);
        } else {
            setAssignment(todaysAssignment);
            
            const areaIdsToFetch = todaysAssignment.areaIds || [];
            if (areaIdsToFetch.length > 0) {
              setSelectedAreaId(areaIdsToFetch[0]);
            }
            
            const [productsSnap, shopsSnap, areasSnap] = await Promise.all([
                getDocs(query(collection(db, "products"), where("assignedStoreId", "==", todaysAssignment.storeId))),
                getDocs(query(collection(db, "shops"), where("areaId", "in", areaIdsToFetch.length > 0 ? areaIdsToFetch : ["dummy-id-to-prevent-error"])) ),
                getDocs(collection(db, 'areas'))
            ]);

            const fetchedProducts = productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
            fetchedProducts.sort((a,b) => a.name.localeCompare(b.name));
            setAllProducts(fetchedProducts);
            setAllShops(shopsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
            setAllUsers([currentUser as UserProfile]);
            setAllAreas(areasSnap.docs.map(a => ({ id: a.id, ...a.data() } as Area)));


            if (isEditMode && orderIdToEdit) {
              const orderDocRef = doc(db, 'orders', orderIdToEdit);
              const orderSnap = await getDoc(orderDocRef);
              if (orderSnap.exists()) {
                const orderData = orderSnap.data() as Order;
                
                const shopInOrder = allShops.find(s => s.id === orderData.shopId);
                if(shopInOrder?.areaId) setSelectedAreaId(shopInOrder.areaId);

                form.reset({
                  shopId: orderData.shopId, paymentType: orderData.paymentType, amountPaid: orderData.amountPaid,
                  items: orderData.items.map(item => ({
                    productId: item.productId, productName: item.productName, boxQuantity: item.boxQuantity, pieceQuantity: item.pieceQuantity, discountType: item.discountType, discountValue: item.discountValue,
                  }))
                });
              } else {
                toast({ title: "Error", description: "Order to edit not found.", variant: "destructive" });
                onOrderProcessed();
              }
            }
        }
      }
    } catch (error: any) {
        toast({ title: "Data Loading Error", description: `Could not load data: ${error.message}`, variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast, isEditMode, orderIdToEdit, isAdminEdit, form, onOrderProcessed]);


  useEffect(() => {
    fetchAndPrepareData();
  }, [fetchAndPrepareData]);

  const availableProducts = allProducts;
  
  const availableShopsForArea = useMemo(() => {
    if (isAdminEdit) {
      return allShops; // Admins can see all shops
    }
    return allShops.filter(shop => shop.areaId === selectedAreaId);
  }, [allShops, selectedAreaId, isAdminEdit]);
  
  const filteredModalShops = useMemo(() => {
     return availableShopsForArea.filter(s =>
        s.name.toLowerCase().includes(shopSearchTerm.toLowerCase())
     );
  }, [availableShopsForArea, shopSearchTerm]);


  const summary = useMemo(() => {
    const { items, amountPaid } = watchedFormValues;
  
    let subtotal = 0;
    let totalDiscount = 0;

    const processedItems = (items || []).map(item => {
        const product = availableProducts.find(p => p.id === item.productId);
        if (!product) {
            return { ...item, itemSubtotal: 0, itemDiscount: 0, itemTotal: 0, pricePerBox: 0, pricePerPiece: 0 };
        }
        
        const itemSubtotal = (item.boxQuantity * product.pricePerBox) + (item.pieceQuantity * product.pricePerPiece);
        
        let itemDiscount = 0;
        const discountValueNum = Number(item.discountValue) || 0;

        switch(item.discountType) {
            case 'fixed': itemDiscount = discountValueNum; break;
            case 'per_box': itemDiscount = item.boxQuantity * discountValueNum; break;
            default: itemDiscount = 0;
        }

        if (itemDiscount > itemSubtotal) itemDiscount = itemSubtotal;
        
        const itemTotal = itemSubtotal - itemDiscount;
        subtotal += itemSubtotal;
        totalDiscount += itemDiscount;

        return { ...item, itemSubtotal, itemDiscount, itemTotal, pricePerBox: product.pricePerBox, pricePerPiece: product.pricePerPiece };
    });

    const totalAmount = subtotal - totalDiscount;
    const amountPaidNum = Number(amountPaid) || 0;
    const outstandingAmountForThisOrder = totalAmount - amountPaidNum;

    return { processedItems, subtotal, discountAmount: totalDiscount, totalAmount, outstandingAmountForThisOrder };
  }, [watchedFormValues, availableProducts]);

  useEffect(() => {
    if (watchedFormValues.paymentType === 'full_payment') {
      setValue('amountPaid', summary.totalAmount > 0 ? summary.totalAmount : 0, { shouldValidate: true });
    }
  }, [watchedFormValues.paymentType, summary.totalAmount, setValue]);
  
  const handleSelectAndAppend = (product: Product) => {
    append({
        productId: product.id, productName: product.name, boxQuantity: 1, pieceQuantity: 0,
        discountType: 'none', discountValue: 0,
    });
    setIsProductSelectorOpen(false);
  };
  
  const handleCreateOrder = async (data: NewOrderFormValues) => {
    if (!currentUser) throw new Error("User not found.");
    if (!isAdminEdit && !assignment) throw new Error("Assignment not found.");
    
    const selectedShop = allShops.find(s => s.id === data.shopId);
    if (!selectedShop) throw new Error("Selected shop not found.");

    const orderCreator = isAdminEdit ? (allUsers.find(u => u.uid === currentUser.uid) || currentUser) : currentUser;
    const storeForOrder = isAdminEdit ? (allProducts.find(p => p.id === data.items[0]?.productId)?.assignedStoreId) : assignment?.storeId;
    if (!storeForOrder) throw new Error("Could not determine store for this order.");

    const orderToCreate = await runTransaction(db, async (transaction) => {
      const productRefs = data.items.map(item => doc(db, "products", item.productId));
      const shopRef = doc(db, "shops", selectedShop.id);
      
      const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));
      const shopDoc = await transaction.get(shopRef);

      if (!shopDoc.exists()) throw new Error("Shop not found in transaction.");
      const shopData = shopDoc.data() as Shop;
      const previousShopBalance = shopData.outstandingAmount || 0;
      
      const productDataMap = new Map(productDocs.map(p => [p.id, p.data() as Product]));
      
      for (const item of data.items) {
        const productData = productDataMap.get(item.productId);
        const productRef = doc(db, "products", item.productId);
        if (!productData) throw new Error(`Product ${item.productName} not found.`);
        
        const piecesRequested = (item.boxQuantity * productData.piecesPerBox) + item.pieceQuantity;
        if (productData.currentStock < piecesRequested) {
          throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} pieces.`);
        }
        transaction.update(productRef, { currentStock: productData.currentStock - piecesRequested });
      }

      const finalOutstanding = summary.totalAmount - (Number(data.amountPaid) || 0);
      const newOutstandingAmount = previousShopBalance + finalOutstanding;
      transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });

      const orderDocRef = doc(collection(db, "orders"));
      const finalOrder: Omit<Order, 'id'> = {
        orderId: `ORD-${orderDocRef.id.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
        orderBookerId: orderCreator.uid,
        orderBookerName: orderCreator.displayName || '',
        shopId: selectedShop.id,
        shopName: selectedShop.name,
        storeId: storeForOrder, 
        date: assignment ? assignment.date : new Date().toISOString(),
        items: summary.processedItems.map(i => ({
          productId: i.productId, productName: i.productName, boxQuantity: i.boxQuantity,
          pieceQuantity: i.pieceQuantity, pricePerBox: i.pricePerBox, pricePerPiece: i.pricePerPiece,
          totalPrice: i.itemTotal, itemSubtotal: i.itemSubtotal, itemDiscount: i.itemDiscount,
          discountType: i.discountType, discountValue: i.discountValue,
          quantity: (i.boxQuantity * (availableProducts.find(p=>p.id===i.productId)?.piecesPerBox || 1)) + i.pieceQuantity,
          pricingUnit: 'piece',
        } as OrderItemType)),
        paymentType: data.paymentType,
        subtotal: summary.subtotal,
        discountAmount: summary.discountAmount,
        totalAmount: summary.totalAmount,
        amountPaid: Number(data.amountPaid) || 0,
        outstandingAmountForThisOrder: finalOutstanding,
        previousShopBalance: previousShopBalance,
      };
      transaction.set(orderDocRef, finalOrder);
      return {id: orderDocRef.id, ...finalOrder};
    });

    toast({title: "Success", description: `Order for ${selectedShop.name} has been created.`});
    setFinalizedOrderForBill(orderToCreate);
    setIsBillDialogOpen(true);
    form.reset();
  };

  const handleUpdateOrder = async (data: NewOrderFormValues) => {
    if (!orderIdToEdit || !currentUser) throw new Error("Missing data for update.");

    await runTransaction(db, async (transaction) => {
      const orderRef = doc(db, 'orders', orderIdToEdit);
      const originalOrderDoc = await transaction.get(orderRef);
      if (!originalOrderDoc.exists()) throw new Error("Original order not found.");
      const originalOrder = originalOrderDoc.data() as Order;

      const shopRef = doc(db, 'shops', originalOrder.shopId);
      const shopDoc = await transaction.get(shopRef);
      if (!shopDoc.exists()) throw new Error("Shop not found.");
      let shopData = shopDoc.data() as Shop;

      const productIds = new Set([...originalOrder.items.map(i => i.productId), ...data.items.map(i => i.productId)]);
      const productRefs = Array.from(productIds).map(id => doc(db, 'products', id));
      const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));
      const productDataMap = new Map(productDocs.map(p => [p.id, p.exists() ? p.data() as Product : null]));

      // Revert original transaction
      shopData.outstandingAmount -= originalOrder.outstandingAmountForThisOrder;
      for (const item of originalOrder.items) {
        const productData = productDataMap.get(item.productId);
        if(productData) {
          const piecesToRevert = (item.boxQuantity * productData.piecesPerBox) + item.pieceQuantity;
          productData.currentStock += piecesToRevert;
        }
      }
      
      // Apply new transaction
      for (const item of data.items) {
        const productData = productDataMap.get(item.productId);
        if(!productData) throw new Error(`Product ${item.productName} not found during update.`);
        const piecesToDeduct = (item.boxQuantity * productData.piecesPerBox) + item.pieceQuantity;
        if (productData.currentStock < piecesToDeduct) {
          throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} pieces.`);
        }
        productData.currentStock -= piecesToDeduct;
      }
      
      const newOutstandingForThisOrder = summary.totalAmount - (Number(data.amountPaid) || 0);
      shopData.outstandingAmount += newOutstandingForThisOrder;

      // Commit writes
      transaction.update(shopRef, { outstandingAmount: shopData.outstandingAmount });
      productDataMap.forEach((productData, productId) => {
        if(productData) transaction.update(doc(db, 'products', productId), { currentStock: productData.currentStock });
      });

      const updatedOrderData: Partial<Order> = {
        date: originalOrder.date, // Preserve original order date on update
        items: summary.processedItems.map(i => ({
            productId: i.productId, productName: i.productName, boxQuantity: i.boxQuantity,
            pieceQuantity: i.pieceQuantity, pricePerBox: i.pricePerBox, pricePerPiece: i.pricePerPiece,
            totalPrice: i.itemTotal, itemSubtotal: i.itemSubtotal, itemDiscount: i.itemDiscount,
            discountType: i.discountType, discountValue: i.discountValue,
            quantity: (i.boxQuantity * (allProducts.find(p=>p.id===i.productId)?.piecesPerBox||1)) + i.pieceQuantity,
            pricingUnit: 'piece',
        } as OrderItemType)),
        paymentType: data.paymentType,
        subtotal: summary.subtotal,
        discountAmount: summary.discountAmount,
        totalAmount: summary.totalAmount,
        amountPaid: Number(data.amountPaid) || 0,
        outstandingAmountForThisOrder: newOutstandingForThisOrder,
        previousShopBalance: originalOrder.previousShopBalance,
      };
      transaction.update(orderRef, updatedOrderData);
    });

    toast({ title: 'Success', description: 'Order updated successfully.' });
    form.reset();
    onOrderProcessed();
  };

  const onSubmit = async (data: NewOrderFormValues) => {
    setIsSubmitting(true);
    try {
      if (isEditMode) await handleUpdateOrder(data);
      else await handleCreateOrder(data);
    } catch (error: any) {
      console.error("Order submission error:", error);
      toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  };
  
  const handleDownloadPdf = () => {
    if (!finalizedOrderForBill) return;
    const input = document.getElementById(`bill-${finalizedOrderForBill.id}`);
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => { (el as HTMLElement).style.display = 'none'; });
      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
        elementsToHide.forEach(el => { (el as HTMLElement).style.display = ''; });
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgProps = pdf.getImageProperties(imgData);
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save(`Bill-${finalizedOrderForBill.orderId || finalizedOrderForBill.id}.pdf`);
      });
    }
  };

  const filteredModalProducts = useMemo(() => 
    availableProducts.filter(p => 
        p.name.toLowerCase().includes(productSearchTerm.toLowerCase())
    ), [availableProducts, productSearchTerm]);
  
  const shopForOrder = allShops.find(s => s.id === watchedFormValues.shopId);

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading data...</p></div>;
  }
  
  if (!isAdminEdit && !assignment) {
    return (
        <Card className="shadow-lg border-destructive"><CardHeader><CardTitle className="flex items-center"><AlertCircle className="mr-2 h-6 w-6 text-destructive" /> No Assignment Found</CardTitle><CardDescription>You do not have a duty assignment for today. Please contact your administrator.</CardDescription></CardHeader></Card>
    );
  }

  if (!isAdminEdit && allShops.length === 0) {
    return (
        <Card className="shadow-lg border-orange-500 dark:border-orange-400"><CardHeader><CardTitle className="flex items-center text-orange-600 dark:text-orange-400"><AlertCircle className="mr-2 h-6 w-6" /> No Shops Found in Area</CardTitle><CardDescription>There are no shops yet added in your assigned area(s).<br/>Please go to "My Shops" to add one, or contact your administrator if shops should be available.</CardDescription></CardHeader></Card>
    );
  }

  const handleSelectShop = (shop: Shop) => {
    setValue('shopId', shop.id, { shouldValidate: true });
    setIsShopSelectorOpen(false);
  }

  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center">
            {isEditMode ? <Edit className="mr-2 h-6 w-6 text-primary" /> : <PlusCircle className="mr-2 h-6 w-6 text-primary" />}
            {isEditMode ? 'Edit Order' : 'New Order'}
          </CardTitle>
          <CardDescription>
            {isAdminEdit ? 'Editing order as an administrator.' : (isEditMode ? `Editing order for ${shopForOrder?.name || ''}` : 'Your assignment for today is set. Select a shop to begin.')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {isAdminEdit ? (
                <>
                  <div className="space-y-2">
                    <Label>Order Booker</Label>
                    <Input value={allUsers.find(u => u.uid === watchedFormValues.orderBookerId)?.displayName || 'N/A'} disabled leftIcon={BookUser} />
                  </div>
                </>
            ) : assignment && (
                <>
                <div className="space-y-2">
                  <Label>Assigned Store</Label>
                  <Input value={assignment.storeName} disabled leftIcon={Landmark} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="areaId">Select Working Area</Label>
                    <Select onValueChange={(v) => { setSelectedAreaId(v); setValue('shopId', ''); }} value={selectedAreaId} disabled={isEditMode}>
                      <SelectTrigger id="areaId">
                          <MapPin className="mr-2 h-4 w-4 text-muted-foreground"/>
                          <SelectValue placeholder="Choose an area..." />
                      </SelectTrigger>
                      <SelectContent>
                        {assignment.areaIds.map((id, index) => {
                          const area = allAreas.find(a => a.id === id);
                          return (
                            <SelectItem key={id} value={id}>{area?.name || assignment.areaNames?.[index] || id}</SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                </div>
                </>
            )}
          </div>
          <div className="space-y-2">
            <Label>Shop</Label>
            <Button 
                type="button" 
                variant="outline" 
                className="w-full justify-start text-left font-normal"
                onClick={() => { setShopSearchTerm(''); setIsShopSelectorOpen(true); }}
                disabled={(!isAdminEdit && !selectedAreaId) || isEditMode}
            >
                <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                {shopForOrder ? shopForOrder.name : "Click to Select a Shop"}
            </Button>
             {errors.shopId && <p className="text-sm text-destructive mt-1">{errors.shopId.message}</p>}
          </div>

          <Card className="mt-6 border-dashed">
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                    Order Items
                    <Button type="button" size="sm" onClick={() => { setProductSearchTerm(''); setIsProductSelectorOpen(true); }}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button>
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
                            <TableCell className="font-medium">{watchedFormValues.items[index]?.productName}</TableCell>
                            <TableCell>
                                <div className="flex items-center justify-center space-x-1"><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.boxQuantity`)) || 0; setValue(`items.${index}.boxQuantity`, Math.max(0, currentVal - 1)); }}><Minus className="h-4 w-4" /></Button><Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.boxQuantity`)} /><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.boxQuantity`)) || 0; setValue(`items.${index}.boxQuantity`, currentVal + 1); }}><Plus className="h-4 w-4" /></Button></div>
                            </TableCell>
                            <TableCell>
                               <div className="flex items-center justify-center space-x-1"><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.pieceQuantity`)) || 0; setValue(`items.${index}.pieceQuantity`, Math.max(0, currentVal - 1)); }}><Minus className="h-4 w-4" /></Button><Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.pieceQuantity`)} /><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.pieceQuantity`)) || 0; setValue(`items.${index}.pieceQuantity`, currentVal + 1); }}><Plus className="h-4 w-4" /></Button></div>
                            </TableCell>
                            <TableCell>
                                <Controller name={`items.${index}.discountType`} control={control} render={({field}) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">None</SelectItem><SelectItem value="fixed">Fixed (Rs.)</SelectItem><SelectItem value="per_box">Per Box (Rs.)</SelectItem></SelectContent></Select>)}/>
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center justify-center space-x-1"><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.discountValue`)) || 0; setValue(`items.${index}.discountValue`, Math.max(0, currentVal - 1)); }} disabled={watchedFormValues.items[index].discountType === 'none'}><Minus className="h-4 w-4" /></Button><Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.discountValue`)} disabled={watchedFormValues.items[index].discountType === 'none'} /><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => { const currentVal = Number(getValues(`items.${index}.discountValue`)) || 0; setValue(`items.${index}.discountValue`, currentVal + 1); }} disabled={watchedFormValues.items[index].discountType === 'none'}><Plus className="h-4 w-4" /></Button></div>
                            </TableCell>
                            <TableCell className="text-right font-medium">Rs. {summary.processedItems[index]?.itemTotal.toFixed(2) ?? '0.00'}</TableCell>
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
            
            {watchedFormValues.items.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 mt-6">
                     <div></div>
                     <div className="w-full space-y-4 rounded-lg bg-muted p-4">
                        <div className="space-y-2"><div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div><div className="flex justify-between items-center"><span className="text-muted-foreground">Total Discount</span><span className='text-destructive'>- Rs. {summary.discountAmount.toFixed(2)}</span></div><div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div></div>
                        <div className="space-y-2 border-t pt-4">
                            <Label>Payment</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Controller name="paymentType" control={control} render={({field}) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="credit">Credit</SelectItem><SelectItem value="full_payment">Full Payment</SelectItem></SelectContent></Select>)}/>
                                <Controller name="amountPaid" control={control} render={({field}) => (<Input type="number" placeholder="Amount Paid" {...field} disabled={watchedFormValues.paymentType === 'full_payment'}/>)} />
                            </div>
                        </div>
                         <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span className="text-red-600">Balance Due</span><span className="text-red-600">Rs. {summary.outstandingAmountForThisOrder.toFixed(2)}</span></div>
                    </div>
                </div>
            )}
        </CardContent>
        <CardFooter>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || (watchedFormValues.items || []).length === 0}>
            {isSubmitting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin"/> Processing...</> : (isEditMode ? <><Edit className="mr-2 h-5 w-5"/> Update Order</> : <><ShoppingCart className="mr-2 h-5 w-5"/> Create Order</>)}
          </Button>
        </CardFooter>
      </Card>
    </form>
    
    <Dialog open={isProductSelectorOpen} onOpenChange={setIsProductSelectorOpen}>
      <DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle className='flex items-center'><Package className='mr-2' /> Select a Product</DialogTitle></DialogHeader>
        <div className="p-4 border-b border-t"><Input placeholder="Search products..." value={productSearchTerm} onChange={(e) => setProductSearchTerm(e.target.value)}/></div>
        <ScrollArea className="h-[60vh]">
          <Table>
            <TableHeader><TableRow><TableHead>Product Name</TableHead><TableHead>Stock (Box/Piece)</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
            <TableBody>
              {filteredModalProducts.map(p => {
                const stockInBoxes = p.piecesPerBox > 0 ? Math.floor(p.currentStock / p.piecesPerBox) : 0;
                const stockInPieces = p.piecesPerBox > 0 ? p.currentStock % p.piecesPerBox : p.currentStock;
                const isOutOfStock = p.currentStock <= 0;
                return (
                  <TableRow key={p.id} className={isOutOfStock ? 'opacity-50' : ''}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>{stockInBoxes}b, {stockInPieces}p</TableCell>
                    <TableCell className="text-right">Rs. {p.pricePerBox} / {p.pricePerPiece}</TableCell>
                    <TableCell className="text-right"><Button size="sm" onClick={() => handleSelectAndAppend(p)} disabled={isOutOfStock}>Select</Button></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </ScrollArea>
      </DialogContent>
    </Dialog>

    <Dialog open={isShopSelectorOpen} onOpenChange={setIsShopSelectorOpen}>
      <DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle className='flex items-center'><ShoppingCart className='mr-2' /> Select a Shop</DialogTitle></DialogHeader>
        <div className="p-4 border-b border-t"><Input placeholder="Search shops in this area..." value={shopSearchTerm} onChange={(e) => setShopSearchTerm(e.target.value)}/></div>
        <ScrollArea className="h-[60vh]">
          <div className="p-2 space-y-1">
            {filteredModalShops.length > 0 ? filteredModalShops.map(shop => (
              <button
                key={shop.id}
                onClick={() => handleSelectShop(shop)}
                className="w-full text-left p-3 rounded-md hover:bg-muted transition-colors"
              >
                <p className="font-semibold">{shop.name}</p>
                <p className="text-sm text-muted-foreground">{shop.contactPerson}</p>
              </button>
            )) : (
              <p className="text-center text-muted-foreground p-4">No shops found in this area or matching your search.</p>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>

    <Dialog open={isBillDialogOpen} onOpenChange={(open) => { if(!open) setFinalizedOrderForBill(null); setIsBillDialogOpen(open); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Created Successfully</DialogTitle></DialogHeader>
          {finalizedOrderForBill && <OrderBillView order={finalizedOrderForBill} />}
          <DialogFooter className="gap-2 sm:justify-end no-print">
            <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700"><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90"><Printer className="mr-2 h-4 w-4" /> Print Bill</Button>
            <DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
