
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
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, PackageSearch, Percent, Printer, Download, BookUser, AlertCircle, Plus, Minus, Edit, Package, Building2, Wallet } from 'lucide-react';
import type { SubDistributor, Product, Store, Area, Order, OrderItem as OrderItemType, UserProfile, Company, TaxStatus } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where, runTransaction, doc, getDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import OrderBillView from '@/components/shared/OrderBillView';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { ScrollArea } from '@/components/ui/scroll-area';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';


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
  sdId: z.string().min(1, "Please select a Sub Distributor."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
  paymentType: z.string().min(1, "Payment type is required"),
  amountPaid: z.coerce.number().min(0).default(0),
  taxStatus: z.enum(['filer', 'non-filer', 'exempted']).default('exempted'),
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
  
  const [allSds, setAllSds] = useState<SubDistributor[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allAreas, setAllAreas] = useState<Area[]>([]);
  const [allCompanies, setAllCompanies] = useState<Company[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [finalizedOrderForBill, setFinalizedOrderForBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  
  const [isProductSelectorOpen, setIsProductSelectorOpen] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  
  const [isSdSelectorOpen, setIsSdSelectorOpen] = useState(false);
  const [sdSearchTerm, setSdSearchTerm] = useState('');
  const [selectedAreaId, setSelectedAreaId] = useState<string>('all');

  const isEditMode = !!orderIdToEdit;

  const form = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { 
      sdId: '', 
      items: [], 
      paymentType: 'credit', 
      amountPaid: 0,
      taxStatus: 'exempted',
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
        const [productsSnap, sdsSnap, usersSnap, orderSnap, areasSnap, companiesSnap] = await Promise.all([
          getDocs(collection(db, "products")),
          getDocs(collection(db, "sds")),
          getDocs(collection(db, "users")),
          getDoc(doc(db, 'orders', orderIdToEdit)),
          getDocs(collection(db, 'areas')),
          getDocs(collection(db, 'companies')),
        ]);

        const fetchedProducts = productsSnap.docs.map(d => ({id: d.id, ...d.data()} as Product)).sort((a,b)=>a.name.localeCompare(b.name));
        setAllProducts(fetchedProducts);
        setAllSds(sdsSnap.docs.map(d => ({id: d.id, ...d.data()} as SubDistributor)));
        setAllUsers(usersSnap.docs.map(d => ({uid: d.id, ...d.data()} as UserProfile)));
        setAllAreas(areasSnap.docs.map(d => ({id: d.id, ...d.data()} as Area)));
        setAllCompanies(companiesSnap.docs.map(c => ({id: c.id, ...c.data()} as Company)));

        if (orderSnap.exists()) {
          const orderData = orderSnap.data() as Order;
          form.reset({
            sdId: orderData.sdId,
            paymentType: orderData.paymentType,
            amountPaid: orderData.amountPaid,
            taxStatus: orderData.taxStatus || 'exempted',
            items: orderData.items.map(item => ({
              productId: item.productId, productName: item.productName, boxQuantity: item.boxQuantity,
              pieceQuantity: item.pieceQuantity, discountType: item.discountType, discountValue: item.discountValue,
            }))
          });
        } else {
          toast({ title: "Error", description: "Order to edit not found.", variant: "destructive" });
          onOrderProcessed();
        }

      } else { // TSO (Order Booker) flow
          
          if (!currentUser.assignedStoreIds || currentUser.assignedStoreIds.length === 0) {
             throw new Error("Your user account is not assigned to any store. Please contact an administrator.");
          }
          
          const assignedCompanyIds = currentUser.assignedCompanyIds?.length ? currentUser.assignedCompanyIds : ['dummy-id-to-prevent-error'];

          const [productsSnap, sdsSnap, areasSnap, companiesSnap] = await Promise.all([
              getDocs(query(collection(db, "products"), where("assignedStoreId", "in", currentUser.assignedStoreIds))),
              getDocs(collection(db, "sds")),
              getDocs(collection(db, 'areas')),
              getDocs(collection(db, "companies")),
          ]);
          
          const fetchedAreas = areasSnap.docs.map(a => ({ id: a.id, ...a.data() } as Area));
          setAllAreas(fetchedAreas);
          
          const fetchedProducts = productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
          fetchedProducts.sort((a,b) => a.name.localeCompare(b.name));
          setAllProducts(fetchedProducts);
          setAllSds(sdsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));
          setAllUsers([currentUser as UserProfile]);
          setAllCompanies(companiesSnap.docs.map(c => ({id: c.id, ...c.data()} as Company)));

          if (isEditMode && orderIdToEdit) {
            const orderDocRef = doc(db, 'orders', orderIdToEdit);
            const orderSnap = await getDoc(orderDocRef);
            if (orderSnap.exists()) {
              const orderData = orderSnap.data() as Order;
              
              const sdInOrder = allSds.find(s => s.id === orderData.sdId);
              if(sdInOrder?.areaId) setSelectedAreaId(sdInOrder.areaId);

              form.reset({
                sdId: orderData.sdId, paymentType: orderData.paymentType, amountPaid: orderData.amountPaid, taxStatus: orderData.taxStatus || 'exempted',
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
    } catch (error: any) {
        toast({ title: "Data Loading Error", description: `Could not load data: ${error.message}`, variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast, isEditMode, orderIdToEdit, isAdminEdit, form, onOrderProcessed]);


  useEffect(() => {
    fetchAndPrepareData();
  }, [fetchAndPrepareData]);

  const availableProducts = allProducts;
  
  const availableSdsForArea = useMemo(() => {
    if (selectedAreaId === 'all') {
      return allSds;
    }
    return allSds.filter(sd => sd.areaId === selectedAreaId);
  }, [allSds, selectedAreaId]);
  
  const filteredModalSds = useMemo(() => {
     return availableSdsForArea.filter(s =>
        s.name.toLowerCase().includes(sdSearchTerm.toLowerCase())
     );
  }, [availableSdsForArea, sdSearchTerm]);


  const summary = useMemo(() => {
    const { items, amountPaid, taxStatus } = watchedFormValues;
  
    let subtotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;
    
    const taxRate = taxStatus === 'filer' ? 0.005 : taxStatus === 'non-filer' ? 0.025 : 0;

    const processedItems = (items || []).map(item => {
        const product = availableProducts.find(p => p.id === item.productId);
        if (!product) {
            return { ...item, itemSubtotal: 0, itemDiscount: 0, taxAmount: 0, itemTotal: 0, pricePerBox: 0, pricePerPiece: 0 };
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
        
        const priceAfterDiscount = itemSubtotal - itemDiscount;
        const taxAmount = priceAfterDiscount * taxRate;
        
        const itemTotal = priceAfterDiscount + taxAmount;
        subtotal += itemSubtotal;
        totalDiscount += itemDiscount;
        totalTax += taxAmount;

        return { ...item, itemSubtotal, itemDiscount, taxAmount, itemTotal, pricePerBox: product.pricePerBox, pricePerPiece: product.pricePerPiece };
    });

    const totalAmount = subtotal - totalDiscount + totalTax;
    const amountPaidNum = Number(amountPaid) || 0;
    const outstandingAmountForThisOrder = totalAmount - amountPaidNum;

    return { processedItems, subtotal, discountAmount: totalDiscount, totalTaxAmount: totalTax, totalAmount, outstandingAmountForThisOrder };
  }, [watchedFormValues, availableProducts]);

  const sdForOrder = allSds.find(s => s.id === watchedFormValues.sdId);

  useEffect(() => {
    if (watchedFormValues.paymentType === 'full_payment') {
      const totalToPay = summary.totalAmount > 0 ? summary.totalAmount : 0;
      const walletBalance = sdForOrder?.walletBalance || 0;
      
      if (walletBalance < totalToPay) {
        setValue('amountPaid', 0);
      } else {
        setValue('amountPaid', totalToPay, { shouldValidate: true });
      }
    }
  }, [watchedFormValues.paymentType, summary.totalAmount, setValue, sdForOrder]);
  
  const handleSelectAndAppend = (product: Product) => {
    append({
        productId: product.id, productName: product.name, boxQuantity: 1, pieceQuantity: 0,
        discountType: 'none', discountValue: 0,
    });
    setIsProductSelectorOpen(false);
  };
  
  const handleCreateOrder = async (data: NewOrderFormValues) => {
    if (!currentUser) throw new Error("User not found.");
    
    const selectedSd = allSds.find(s => s.id === data.sdId);
    if (!selectedSd) throw new Error("Selected Sub Distributor not found.");

    const orderCreator = isAdminEdit ? (allUsers.find(u => u.uid === currentUser.uid) || currentUser) : currentUser;
    const storeForOrder = isAdminEdit ? (allProducts.find(p => p.id === data.items[0]?.productId)?.assignedStoreId) : (currentUser.assignedStoreIds?.[0] || '');
    if (!storeForOrder) throw new Error("Could not determine store for this order.");

    const orderToCreate = await runTransaction(db, async (transaction) => {
      const productRefs = data.items.map(item => doc(db, "products", item.productId));
      const sdRef = doc(db, "sds", selectedSd.id);
      
      const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));
      const sdDoc = await transaction.get(sdRef);

      if (!sdDoc.exists()) throw new Error("Sub Distributor not found in transaction.");
      const sdData = sdDoc.data() as SubDistributor;
      const previousSDBalance = sdData.outstandingAmount || 0;
      let currentWalletBalance = sdData.walletBalance || 0;
      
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

      const orderTotalAmount = summary.totalAmount;
      let amountFromWallet = 0;
      let amountFromCash = Number(data.amountPaid) || 0;

      if (data.paymentType === 'full_payment') {
          amountFromWallet = Math.min(orderTotalAmount, currentWalletBalance);
          if (orderTotalAmount > currentWalletBalance) {
              throw new Error("Full payment selected, but wallet balance is insufficient.");
          }
      } else if (data.paymentType === 'credit') {
          // Auto-deduct from wallet if available
          amountFromWallet = Math.min(orderTotalAmount, currentWalletBalance);
      }
      
      const totalAmountPaid = amountFromWallet + amountFromCash;
      const finalOutstandingForThisOrder = orderTotalAmount - totalAmountPaid;

      const newWalletBalance = currentWalletBalance - amountFromWallet;
      const newOutstandingAmount = previousSDBalance + finalOutstandingForThisOrder;

      transaction.update(sdRef, { 
          outstandingAmount: newOutstandingAmount,
          walletBalance: newWalletBalance
      });

      const orderDocRef = doc(collection(db, "orders"));
      const finalOrder: Omit<Order, 'id'> = {
        orderId: `ORD-${orderDocRef.id.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
        tsoId: orderCreator.uid,
        tsoName: orderCreator.displayName || '',
        sdId: selectedSd.id,
        sdName: selectedSd.name,
        storeId: storeForOrder, 
        date: new Date().toISOString(),
        items: summary.processedItems.map(i => ({
          productId: i.productId, productName: i.productName, boxQuantity: i.boxQuantity,
          pieceQuantity: i.pieceQuantity, pricePerBox: i.pricePerBox, pricePerPiece: i.pricePerPiece,
          totalPrice: i.itemTotal, itemSubtotal: i.itemSubtotal, itemDiscount: i.itemDiscount, taxAmount: i.taxAmount,
          discountType: i.discountType, discountValue: i.discountValue,
          quantity: (i.boxQuantity * (availableProducts.find(p=>p.id===i.productId)?.piecesPerBox || 1)) + i.pieceQuantity,
          pricingUnit: 'piece',
        } as OrderItemType)),
        paymentType: data.paymentType,
        taxStatus: data.taxStatus as TaxStatus,
        subtotal: summary.subtotal,
        discountAmount: summary.discountAmount,
        totalTaxAmount: summary.totalTaxAmount,
        totalAmount: orderTotalAmount,
        amountPaid: totalAmountPaid,
        outstandingAmountForThisOrder: finalOutstandingForThisOrder,
        previousSDBalance: previousSDBalance,
      };
      transaction.set(orderDocRef, finalOrder);
      return {id: orderDocRef.id, ...finalOrder};
    });

    toast({title: "Success", description: `Order for ${selectedSd.name} has been created.`});
    setFinalizedOrderForBill(orderToCreate);
    setIsBillDialogOpen(true);
    form.reset();
  };

  const handleUpdateOrder = async (data: NewOrderFormValues) => {
    if (!orderIdToEdit || !currentUser) throw new Error("Missing data for update.");
  
    await runTransaction(db, async (transaction) => {
      // --- 1. READ all necessary documents first ---
      const orderRef = doc(db, 'orders', orderIdToEdit);
      const originalOrderDoc = await transaction.get(orderRef);
      if (!originalOrderDoc.exists()) throw new Error("Original order not found.");
      const originalOrder = originalOrderDoc.data() as Order;
  
      const sdRef = doc(db, 'sds', originalOrder.sdId);
      const sdDoc = await transaction.get(sdRef);
      if (!sdDoc.exists()) throw new Error("Sub Distributor not found.");
      
      const productIds = new Set([...originalOrder.items.map(i => i.productId), ...data.items.map(i => i.productId)]);
      const productRefs = Array.from(productIds).map(id => doc(db, 'products', id));
      const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));
  
      // --- 2. PREPARE data and perform calculations ---
      const sdData = sdDoc.data() as SubDistributor;
      const productDataMap = new Map(productDocs.map(p => [p.id, p.exists() ? p.data() as Product : null]));
      
      // Calculate changes, but don't write yet
      const stockUpdates: Record<string, number> = {};
  
      // Revert original transaction effects on a temporary copy of data
      let newOutstandingBalance = sdData.outstandingAmount - originalOrder.outstandingAmountForThisOrder;
      
      for (const item of originalOrder.items) {
        const productData = productDataMap.get(item.productId);
        if (productData) {
          const piecesToRevert = (item.boxQuantity * productData.piecesPerBox) + item.pieceQuantity;
          stockUpdates[item.productId] = (stockUpdates[item.productId] || productData.currentStock) + piecesToRevert;
        }
      }
  
      // Apply new transaction effects on the temporary data
      for (const item of data.items) {
        const productData = productDataMap.get(item.productId);
        if (!productData) throw new Error(`Product ${item.productName} not found during update.`);
        
        const currentStock = stockUpdates[item.productId] || productData.currentStock;
        const piecesToDeduct = (item.boxQuantity * productData.piecesPerBox) + item.pieceQuantity;
  
        if (currentStock < piecesToDeduct) {
          throw new Error(`Not enough stock for ${productData.name}. Available: ${currentStock} pieces.`);
        }
        stockUpdates[item.productId] = currentStock - piecesToDeduct;
      }
      
      const newOutstandingForThisOrder = summary.totalAmount - (Number(data.amountPaid) || 0);
      newOutstandingBalance += newOutstandingForThisOrder;
  
      const updatedOrderData: Partial<Order> = {
        date: new Date().toISOString(),
        items: summary.processedItems.map(i => ({
          productId: i.productId, productName: i.productName, boxQuantity: i.boxQuantity,
          pieceQuantity: i.pieceQuantity, pricePerBox: i.pricePerBox, pricePerPiece: i.pricePerPiece,
          totalPrice: i.itemTotal, itemSubtotal: i.itemSubtotal, itemDiscount: i.itemDiscount, taxAmount: i.taxAmount,
          discountType: i.discountType, discountValue: i.discountValue,
          quantity: (i.boxQuantity * (allProducts.find(p => p.id === i.productId)?.piecesPerBox || 1)) + i.pieceQuantity,
          pricingUnit: 'piece',
        } as OrderItemType)),
        paymentType: data.paymentType,
        taxStatus: data.taxStatus as TaxStatus,
        subtotal: summary.subtotal,
        discountAmount: summary.discountAmount,
        totalTaxAmount: summary.totalTaxAmount,
        totalAmount: summary.totalAmount,
        amountPaid: Number(data.amountPaid) || 0,
        outstandingAmountForThisOrder: newOutstandingForThisOrder,
        previousSDBalance: originalOrder.previousSDBalance,
      };
  
      // --- 3. WRITE all changes to the database ---
      transaction.update(sdRef, { outstandingAmount: newOutstandingBalance });
      for (const [productId, newStock] of Object.entries(stockUpdates)) {
        transaction.update(doc(db, 'products', productId), { currentStock: newStock });
      }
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
    const order = finalizedOrderForBill;
    const doc = new jsPDF({ compress: true });
    
    addReportHeader(doc, 'Invoice');
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Bill To:', 14, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(order.sdName || '', 14, 45);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Invoice #:', 140, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(order.orderId || `ORD-${order.id.substring(0, 6).toUpperCase()}`, 160, 40);

    doc.setFont('helvetica', 'bold');
    doc.text('Date:', 140, 45);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(order.date).toLocaleString(), 150, 45);
    
    doc.setFont('helvetica', 'bold');
    doc.text('TSO:', 140, 50);
    doc.setFont('helvetica', 'normal');
    doc.text(order.tsoName || '', 148, 50);

    doc.setFont('helvetica', 'bold');
    doc.text('Tax Status:', 140, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(order.taxStatus.charAt(0).toUpperCase() + order.taxStatus.slice(1), 160, 55);

    (doc as any).autoTable({
      startY: 65,
      head: [['Item', 'Qty (Box/Pc)', 'Subtotal', 'Discount', 'Tax', 'Total']],
      body: order.items.map(item => [
        item.productName,
        `${item.boxQuantity || 0} / ${item.pieceQuantity || 0}`,
        `Rs. ${item.itemSubtotal.toFixed(2)}`,
        `- Rs. ${item.itemDiscount.toFixed(2)}`,
        `+ Rs. ${(item.taxAmount || 0).toFixed(2)}`,
        `Rs. ${(item.totalPrice || 0).toFixed(2)}`
      ]),
      headStyles: getHeadStyles(),
      theme: 'grid',
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } }
    });

    let finalY = (doc as any).lastAutoTable.finalY + 10;
    const rightAlignX = doc.internal.pageSize.getWidth() - 14;

    const totals = [
      { label: 'Subtotal', value: `Rs. ${(order.subtotal || 0).toFixed(2)}` },
      { label: 'Total Discount', value: `- Rs. ${(order.discountAmount || 0).toFixed(2)}` },
      { label: 'Total Tax', value: `+ Rs. ${(order.totalTaxAmount || 0).toFixed(2)}` },
      { label: 'Grand Total', value: `Rs. ${(order.totalAmount || 0).toFixed(2)}`, isBold: true },
      { label: `Amount Paid (${order.paymentType.replace('_', ' ')})`, value: `Rs. ${(order.amountPaid || 0).toFixed(2)}` },
      { label: 'Balance Due', value: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, isBold: true, isRed: true }
    ];

    doc.setFontSize(10);
    totals.forEach(total => {
        if (total.isBold) doc.setFont('helvetica', 'bold');
        if (total.isRed) doc.setTextColor(220, 53, 69);
        
        doc.text(total.label, 140, finalY, { align: 'right' });
        doc.text(total.value, rightAlignX, finalY, { align: 'right' });
        
        if (total.isBold) doc.setFont('helvetica', 'normal');
        if (total.isRed) doc.setTextColor(0, 0, 0);
        
        finalY += 7;
    });

    addReportFooter(doc);
    doc.save(`Bill-${order.orderId || order.id}.pdf`);
  };

  const filteredModalProducts = useMemo(() => 
    availableProducts.filter(p => 
        (p.name.toLowerCase().includes(productSearchTerm.toLowerCase()) || 
         (p.sku || '').toLowerCase().includes(productSearchTerm.toLowerCase())) &&
        (selectedCompanyId === 'all' || p.companyId === selectedCompanyId)
    ), [availableProducts, productSearchTerm, selectedCompanyId]);
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading data...</p></div>;
  }
  
  if (!isAdminEdit && allSds.length === 0) {
    return (
        <Card className="shadow-lg border-orange-500 dark:border-orange-400"><CardHeader><CardTitle className="flex items-center text-orange-600 dark:text-orange-400"><AlertCircle className="mr-2 h-6 w-6" /> No Sub Distributors Found</CardTitle><CardDescription>There are no Sub Distributors yet added in the system.<br/>Please go to "My SDs" to add one, or contact your administrator.</CardDescription></CardHeader></Card>
    );
  }

  const handleSelectSd = (sd: SubDistributor) => {
    setValue('sdId', sd.id, { shouldValidate: true });
    setIsSdSelectorOpen(false);
  }

  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-2xl font-headline flex items-center">
                {isEditMode ? <Edit className="mr-2 h-6 w-6 text-primary" /> : <PlusCircle className="mr-2 h-6 w-6 text-primary" />}
                {isEditMode ? 'Edit Order' : 'New Order'}
              </CardTitle>
              <CardDescription>
                {isAdminEdit ? 'Editing order as an administrator.' : (isEditMode ? `Editing order for ${sdForOrder?.name || ''}` : 'Select a Sub Distributor to begin a new order.')}
              </CardDescription>
            </div>
            <div className="space-y-2">
              <Label>Tax Status</Label>
              <Controller
                name="taxStatus"
                control={control}
                render={({ field }) => (
                  <RadioGroup
                    onValueChange={field.onChange}
                    value={field.value}
                    className="flex space-x-4"
                  >
                    <div className="flex items-center space-x-2"><RadioGroupItem value="filer" id="filer" /><Label htmlFor="filer">Filer (0.5%)</Label></div>
                    <div className="flex items-center space-x-2"><RadioGroupItem value="non-filer" id="non-filer" /><Label htmlFor="non-filer">Non-Filer (2.5%)</Label></div>
                    <div className="flex items-center space-x-2"><RadioGroupItem value="exempted" id="exempted" /><Label htmlFor="exempted">Exempted</Label></div>
                  </RadioGroup>
                )}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {isAdminEdit ? (
                <>
                  <div className="space-y-2">
                    <Label>Order Booker</Label>
                    <Input value={allUsers.find(u => u.uid === currentUser.uid)?.displayName || 'N/A'} disabled leftIcon={BookUser} />
                  </div>
                </>
            ) : currentUser && (
                <>
                <div className="space-y-2">
                  <Label>Your Assigned Store(s)</Label>
                  <Input value={currentUser.assignedStoreNames?.join(', ') || 'N/A'} disabled leftIcon={Landmark} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="areaId">Filter SDs by Area</Label>
                    <Select onValueChange={(v) => { setSelectedAreaId(v); setValue('sdId', ''); }} value={selectedAreaId}>
                      <SelectTrigger id="areaId">
                          <MapPin className="mr-2 h-4 w-4 text-muted-foreground"/>
                          <SelectValue placeholder="Choose an area..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Areas</SelectItem>
                        {allAreas.map((area) => (
                            <SelectItem key={area.id} value={area.id}>{area.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                </div>
                </>
            )}
          </div>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Sub Distributor</Label>
                <Button 
                    type="button" 
                    variant="outline" 
                    className="w-full justify-start text-left font-normal"
                    onClick={() => { setSdSearchTerm(''); setIsSdSelectorOpen(true); }}
                    disabled={isEditMode}
                >
                    <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                    {sdForOrder ? sdForOrder.name : "Click to Select a Sub Distributor"}
                </Button>
                 {errors.sdId && <p className="text-sm text-destructive mt-1">{errors.sdId.message}</p>}
              </div>
              {sdForOrder && (
                  <Card className="bg-muted/50 shadow-inner">
                      <CardHeader className="p-4 flex-row items-center justify-between">
                         <CardTitle className="text-base flex items-center gap-2"><Wallet className="text-green-600"/> Wallet Balance</CardTitle>
                         <p className="text-2xl font-bold text-green-600">Rs. {(sdForOrder.walletBalance || 0).toFixed(2)}</p>
                      </CardHeader>
                  </Card>
              )}
          </div>

          <Card className="mt-6 border-dashed">
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                    Order Items
                    <Button type="button" size="sm" onClick={() => { setProductSearchTerm(''); setSelectedCompanyId('all'); setIsProductSelectorOpen(true); }}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button>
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
                        <TableHead className="text-right">Item Total (+Tax)</TableHead>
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
                        <div className="space-y-2"><div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div><div className="flex justify-between items-center"><span className="text-muted-foreground">Total Discount</span><span className='text-destructive'>- Rs. {summary.discountAmount.toFixed(2)}</span></div><div className="flex justify-between items-center"><span className="text-muted-foreground">Total Tax</span><span className='text-blue-500'>+ Rs. {summary.totalTaxAmount.toFixed(2)}</span></div><div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Grand Total</span><span>Rs. {summary.totalAmount.toFixed(2)}</span></div></div>
                        <div className="space-y-2 border-t pt-4">
                            <Label>Payment</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Controller name="paymentType" control={control} render={({field}) => (
                                    <Select 
                                        onValueChange={(value) => {
                                            const walletBalance = sdForOrder?.walletBalance || 0;
                                            if (value === 'full_payment' && walletBalance <= 0) {
                                                toast({
                                                    title: "Insufficient Wallet Balance",
                                                    description: "Cannot select full payment when wallet balance is zero or less.",
                                                    variant: "destructive",
                                                });
                                                return; // Prevent change
                                            }
                                            field.onChange(value);
                                        }} 
                                        value={field.value}
                                    >
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="credit">Credit</SelectItem>
                                            <SelectItem value="full_payment">Full Payment (from Wallet)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}/>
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
        <div className="p-4 border-b border-t grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input placeholder="Search products by name or SKU..." value={productSearchTerm} onChange={(e) => setProductSearchTerm(e.target.value)}/>
            <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                <SelectTrigger>
                    <Building2 className="mr-2 h-4 w-4 text-muted-foreground"/>
                    <SelectValue placeholder="Filter by company"/>
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Companies</SelectItem>
                    {allCompanies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
            </Select>
        </div>
        <ScrollArea className="h-[60vh]">
          <Table>
            <TableHeader><TableRow><TableHead>Product Name</TableHead><TableHead>Stock (Box/Piece)</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
            <TableBody>
              {filteredModalProducts.length > 0 ? filteredModalProducts.map(p => {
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
              }) : (
                <TableRow><TableCell colSpan={4} className="h-24 text-center">No products found matching your criteria.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </ScrollArea>
      </DialogContent>
    </Dialog>

    <Dialog open={isSdSelectorOpen} onOpenChange={setIsSdSelectorOpen}>
      <DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle className='flex items-center'><ShoppingCart className='mr-2' /> Select a Sub Distributor</DialogTitle></DialogHeader>
        <div className="p-4 border-b border-t"><Input placeholder="Search SDs in this area..." value={sdSearchTerm} onChange={(e) => setSdSearchTerm(e.target.value)}/></div>
        <ScrollArea className="h-[60vh]">
          <div className="p-2 space-y-1">
            {filteredModalSds.length > 0 ? filteredModalSds.map(sd => (
              <button
                key={sd.id}
                onClick={() => handleSelectSd(sd)}
                className="w-full text-left p-3 rounded-md hover:bg-muted transition-colors"
              >
                <p className="font-semibold">{sd.name}</p>
                <p className="text-sm text-muted-foreground">{sd.contactPerson}</p>
              </button>
            )) : (
              <p className="text-center text-muted-foreground p-4">No Sub Distributors found in this area or matching your search.</p>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>

    <Dialog open={isBillDialogOpen} onOpenChange={(open) => { if(!open) setFinalizedOrderForBill(null); setIsBillDialogOpen(open); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Created Successfully</DialogTitle></DialogHeader>
          <ScrollArea className="max-h-[70vh]">
            {finalizedOrderForBill && <OrderBillView order={finalizedOrderForBill} />}
          </ScrollArea>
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
