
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
import { Loader2, PlusCircle, Trash2, ShoppingCart, Landmark, MapPin, PackageSearch, Percent, Printer, Download, BookUser, AlertCircle, Plus, Minus, Edit, Package, Building2, Wallet, CheckCircle } from 'lucide-react';
import type { SubDistributor, Product, Store, Area, Order, OrderItem as OrderItemType, UserProfile, Company, TaxStatus } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, query, getDocs, where, runTransaction, doc, getDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay, endOfDay, isWithinInterval, format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import OrderBillView from '@/components/shared/OrderBillView';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { ScrollArea } from '@/components/ui/scroll-area';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '../ui/checkbox';
import { Badge } from '../ui/badge';


const orderItemSchema = z.object({
  productId: z.string().min(1, "Product must be selected."),
  productName: z.string(),
  productType: z.enum(['TS', 'Non-TS']).optional(),
  boxQuantity: z.coerce.number().int().min(1, "At least one box is required.").default(1),
  focQuantity: z.coerce.number().int().min(0).default(0),
  applyFurtherTax: z.boolean().default(false),
  tradeOfferType: z.enum(['none', 'fixed', 'percentage']).default('none'),
  tradeOfferValue: z.coerce.number().min(0).default(0),
  tradeOfferBasis: z.enum(['SP', 'TP']).optional().default('SP'),
  tradeOfferFixed: z.coerce.number().min(0).default(0),
});

const newOrderSchema = z.object({
  sdId: z.string().min(1, "Please select a Sub Distributor."),
  items: z.array(orderItemSchema).min(1, "Please add at least one item to the order."),
  paymentType: z.string().min(1, "Payment type is required"),
  amountPaid: z.coerce.number().min(0).default(0),
  taxStatus: z.enum(['filer', 'non-filer', 'exempted']).default('exempted'),
});

type NewOrderFormValues = z.infer<typeof newOrderSchema>;
type OrderItemFormValues = z.infer<typeof orderItemSchema>;

interface NewOrderViewProps {
  orderIdToEdit?: string | null;
  onOrderProcessed: (newOrderId?: string, action?: 'edit' | 'view') => void;
  isAdminEdit?: boolean;
}

const numberToWords = (num: number): string => {
    if (num === 0) return "Zero";

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const thousands = ['', 'Thousand', 'Million', 'Billion'];

    const numToWords = (n: number): string => {
        if (n < 10) return ones[n];
        if (n < 20) return teens[n - 10];
        if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
        if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + numToWords(n % 100) : '');
        return '';
    };

    const numStr = Math.floor(num).toString();
    const chunks = [];
    for (let i = numStr.length; i > 0; i -= 3) {
        chunks.push(numStr.substring(Math.max(0, i - 3), i));
    }

    if (chunks.length === 0) return '';
    if (chunks.length > thousands.length) return 'Number is too large to convert.';

    let words = chunks.map((chunk, i) => {
        if (chunk === '000') return '';
        return numToWords(parseInt(chunk)) + (i > 0 ? ' ' + thousands[i] : '');
    }).filter(Boolean).reverse().join(' ');

    return `Rupees ${words} Only`;
};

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
  const [isSuccessDialogOpen, setIsSuccessDialogOpen] = useState(false);
  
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
  const { fields, append, remove, update } = useFieldArray({ control, name: "items" });
  
  const watchedFormValues = watch();
  const watchedSdId = watch('sdId');
  const watchedItems = watch('items');

  const fetchAndPrepareData = useCallback(async () => {
    if (!currentUser) {
        setIsLoading(false);
        return;
    }
    setIsLoading(true);
    try {
      if (isAdminEdit && orderIdToEdit) {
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
              productId: item.productId, productName: item.productName, productType: item.productType, boxQuantity: item.boxQuantity,
              focQuantity: item.focQuantity || 0,
              applyFurtherTax: item.applyFurtherTax || false,
              tradeOfferType: item.tradeOfferType || 'none',
              tradeOfferValue: item.tradeOfferValue || 0,
              tradeOfferBasis: item.tradeOfferBasis || 'SP',
              tradeOfferFixed: item.tradeOfferFixed || 0,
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
                  productId: item.productId, productName: item.productName, productType: item.productType, boxQuantity: item.boxQuantity,
                  focQuantity: item.focQuantity || 0,
                  applyFurtherTax: item.applyFurtherTax || false,
                  tradeOfferType: item.tradeOfferType || 'none',
                  tradeOfferValue: item.tradeOfferValue || 0,
                  tradeOfferBasis: item.tradeOfferBasis || 'SP',
                  tradeOfferFixed: item.tradeOfferFixed || 0,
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

  const sdForOrder = useMemo(() => allSds.find(s => s.id === watchedSdId), [allSds, watchedSdId]);
  
  useEffect(() => {
    if (sdForOrder) {
        const isNonStrn = sdForOrder.strnStatus === 'NON STRN';
        const currentItems = getValues('items');
        
        const updatedItems = currentItems.map(item => ({
            ...item,
            applyFurtherTax: isNonStrn
        }));
        
        setValue('items', updatedItems, { shouldDirty: true, shouldValidate: true });
    }
}, [sdForOrder, getValues, setValue]);

  
  const summary = useMemo(() => {
    const { items, taxStatus } = watchedFormValues;

    const processedItems = (items || []).map(item => {
        const product = availableProducts.find(p => p.id === item.productId);
        if (!product) return null;
        
        const salePricePerBox = (product.purchasePrice || 0) + ((product.purchasePrice || 0) * (product.salePricePercentage / 100));
        const packSize = product.boxesPerCarton;
        const totalBoxes = item.boxQuantity;
        const totalCartons = packSize > 0 ? totalBoxes / packSize : 0;

        const distPriceExclGst = salePricePerBox * totalBoxes;
        
        const gst18PerBox = product.basePrice * 0.18;
        const furtherTax4PerBox = item.applyFurtherTax ? product.basePrice * 0.04 : 0;
        
        const totalGst = (gst18PerBox * totalBoxes) + (furtherTax4PerBox * totalBoxes);
        const grossValue = distPriceExclGst + totalGst;

        const taxRate = taxStatus === 'filer' ? 0.005 : taxStatus === 'non-filer' ? 0.025 : 0;
        const advanceTax = grossValue * taxRate;
        
        let tradeOfferValue = 0;
        const tradeOfferInputValue = Number(item.tradeOfferValue) || 0;
        if (item.tradeOfferType === 'fixed') {
            tradeOfferValue = tradeOfferInputValue * totalBoxes;
        } else if (item.tradeOfferType === 'percentage') {
            const basisPrice = item.tradeOfferBasis === 'TP' ? product.tradePrice : salePricePerBox;
            tradeOfferValue = (basisPrice * (tradeOfferInputValue / 100)) * totalBoxes;
        }
        tradeOfferValue += Number(item.tradeOfferFixed) || 0;

        const netAmount = grossValue + advanceTax - tradeOfferValue;

        return {
            ...item,
            packSize,
            totalBoxes,
            totalCartons: parseFloat(totalCartons.toFixed(2)),
            distPriceExclGst,
            gst18: gst18PerBox * totalBoxes,
            furtherTax4: furtherTax4PerBox * totalBoxes,
            totalGst,
            grossValue,
            advanceTax,
            netAmount,
            retailPrice: product.retailPrice,
            tradeOfferValue,
            cartonQuantity: parseFloat(totalCartons.toFixed(2)),
            boxQuantity: item.boxQuantity,
            pieceQuantity: 0,
            pricePerCarton: product.tradePrice,
            pricePerBox: product.pricePerBox,
            totalPrice: netAmount,
            taxAmount: totalGst + advanceTax,
            itemSubtotal: distPriceExclGst,
            itemDiscount: tradeOfferValue,
            discountType: item.tradeOfferType,
            discountValue: item.tradeOfferValue,
            gst18PerBox,
            furtherTax4PerBox,
        };
    }).filter(Boolean) as (OrderItemType & { tradeOfferValue: number; gst18PerBox: number; furtherTax4PerBox: number; })[];

    const totals = processedItems.reduce((acc, item) => {
        acc.subtotal += item.distPriceExclGst;
        acc.totalGst += item.totalGst;
        acc.grossValue += item.grossValue;
        acc.advanceTax += item.advanceTax;
        acc.totalDiscount += item.tradeOfferValue || 0;
        acc.netAmount += item.netAmount;
        return acc;
    }, { subtotal: 0, totalGst: 0, grossValue: 0, advanceTax: 0, totalDiscount: 0, netAmount: 0 });
    
    const amountPaidNum = Number(watchedFormValues.amountPaid) || 0;
    const outstandingAmountForThisOrder = totals.netAmount - amountPaidNum;

    return { ...totals, processedItems, outstandingAmountForThisOrder };
}, [watchedFormValues, availableProducts]);

  useEffect(() => {
    if (watchedFormValues.paymentType === 'full_payment') {
      const totalToPay = summary.netAmount > 0 ? summary.netAmount : 0;
      const walletBalance = sdForOrder?.walletBalance || 0;
      
      if (walletBalance < totalToPay) {
        setValue('amountPaid', 0);
      } else {
        setValue('amountPaid', totalToPay, { shouldValidate: true });
      }
    } else if (watchedFormValues.paymentType === 'credit') {
        const walletBalance = sdForOrder?.walletBalance || 0;
        const totalToPay = summary.netAmount > 0 ? summary.netAmount : 0;
        const amountFromWallet = Math.min(walletBalance, totalToPay);
        setValue('amountPaid', amountFromWallet, { shouldValidate: true });
    } else {
        setValue('amountPaid', 0);
    }
}, [watchedFormValues.paymentType, summary.netAmount, setValue, sdForOrder]);
  
  const handleSelectAndAppend = (product: Product) => {
    const currentSdId = getValues('sdId');
    if (!currentSdId) {
        toast({
            title: "Please select a Sub Distributor first",
            variant: "destructive"
        });
        return;
    }

    const currentSd = allSds.find(s => s.id === currentSdId);
    const isNonStrn = currentSd?.strnStatus === 'NON STRN';
    const currentItems = getValues("items");
    const isAlreadyAdded = currentItems.some(item => item.productId === product.id);

    if (isAlreadyAdded) {
      toast({
        title: "Product Already Added",
        description: `${product.name} is already in the order. You can adjust the quantity there.`,
        variant: "destructive"
      });
      return; 
    }

    append({
      productId: product.id,
      productName: product.name,
      productType: product.productType,
      boxQuantity: 1,
      focQuantity: 0,
      applyFurtherTax: isNonStrn,
      tradeOfferType: 'none',
      tradeOfferValue: 0,
      tradeOfferBasis: 'SP',
      tradeOfferFixed: 0,
    });
    setIsProductSelectorOpen(false);
  };
  
  const handleCreateOrder = async (data: NewOrderFormValues) => {
    if (!currentUser) throw new Error("User not found.");

    const sd = allSds.find(s => s.id === data.sdId);
    if (!sd) throw new Error("Selected Sub Distributor not found.");

    const storeForOrder = allProducts.find(p => p.id === data.items[0]?.productId)?.assignedStoreId;
    if (!storeForOrder) throw new Error("Could not determine store for this order. Ensure products are assigned to stores.");

    const orderToCreate = await runTransaction(db, async (transaction) => {
        const productRefs = data.items.map(item => doc(db, "products", item.productId));
        const sdRef = doc(db, "sds", sd.id);

        const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));
        const sdDoc = await transaction.get(sdRef);
        if (!sdDoc.exists()) throw new Error("Sub Distributor not found in transaction.");
        
        const sdData = sdDoc.data() as SubDistributor;
        const previousSDBalance = sdData.outstandingAmount || 0;
        let currentWalletBalance = sdData.walletBalance || 0;

        for (let i = 0; i < data.items.length; i++) {
            const item = data.items[i];
            const productDoc = productDocs[i];
            if (!productDoc.exists()) throw new Error(`Product ${item.productName} not found.`);
            const productData = productDoc.data() as Product;
            const boxesToDeduct = item.boxQuantity;
            if (productData.currentStock < boxesToDeduct) {
                throw new Error(`Not enough stock for ${productData.name}. Available: ${Math.floor(productData.currentStock / productData.boxesPerCarton)} cartons.`);
            }
            transaction.update(productRefs[i], { currentStock: productData.currentStock - boxesToDeduct });
        }

        const totalOrderAmount = summary.netAmount;
        let amountPaidFromWallet = 0;

        if (data.paymentType === 'credit') {
            amountPaidFromWallet = Math.min(currentWalletBalance, totalOrderAmount);
        } else if (data.paymentType === 'full_payment') {
            if (currentWalletBalance < totalOrderAmount) {
                throw new Error(`Insufficient wallet balance for full payment. Required: Rs. ${totalOrderAmount.toFixed(2)}, Available: Rs. ${currentWalletBalance.toFixed(2)}`);
            }
            amountPaidFromWallet = totalOrderAmount;
        }

        const outstandingForThisOrder = totalOrderAmount - amountPaidFromWallet;
        const newOutstanding = previousSDBalance + outstandingForThisOrder;
        const newWalletBalance = currentWalletBalance - amountPaidFromWallet;
        
        transaction.update(sdRef, { outstandingAmount: newOutstanding, walletBalance: newWalletBalance });
        
        const orderDocRef = doc(collection(db, "orders"));
        const finalOrder: Omit<Order, 'id'> = {
            orderId: `ORD-${orderDocRef.id.substring(0, 6).toUpperCase()}`,
            tsoId: currentUser.uid,
            tsoName: currentUser.displayName || '',
            sdId: sd.id,
            sdName: sd.name,
            storeId: storeForOrder,
            date: new Date().toISOString(),
            items: summary.processedItems,
            paymentType: data.paymentType,
            taxStatus: data.taxStatus,
            subtotal: summary.subtotal,
            discountAmount: summary.totalDiscount,
            totalTaxAmount: summary.totalGst + summary.advanceTax,
            totalAmount: totalOrderAmount,
            amountPaid: amountPaidFromWallet,
            outstandingAmountForThisOrder: outstandingForThisOrder,
            previousSDBalance: previousSDBalance,
            walletBalanceAfter: newWalletBalance,
        };
        transaction.set(orderDocRef, finalOrder);
        return { id: orderDocRef.id, ...finalOrder };
    });

    toast({ title: "Success", description: `Order for ${sd.name} has been created.` });
    setFinalizedOrderForBill(orderToCreate);
    setIsSuccessDialogOpen(true);
    form.reset();
};

  const handleUpdateOrder = async (data: NewOrderFormValues) => {
    if (!orderIdToEdit || !currentUser) throw new Error("Missing data for update.");

    const updatedOrder = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'orders', orderIdToEdit);
        const originalOrderDoc = await transaction.get(orderRef);
        if (!originalOrderDoc.exists()) throw new Error("Original order not found.");
        const originalOrder = originalOrderDoc.data() as Order;

        const sdRef = doc(db, 'sds', originalOrder.sdId);
        const sdDoc = await transaction.get(sdRef);
        if (!sdDoc.exists()) throw new Error("Sub Distributor not found.");
        let sdData = sdDoc.data() as SubDistributor;

        const productIds = new Set([...originalOrder.items.map(i => i.productId), ...data.items.map(i => i.productId)]);
        const productRefs = Array.from(productIds).map(id => ({ id, ref: doc(db, 'products', id) }));
        const productDocs = await Promise.all(productRefs.map(p => transaction.get(p.ref)));
        const productDataMap = new Map(productDocs.map((p, i) => [productRefs[i].id, p.exists() ? p.data() as Product : null]));

        // 1. Revert original transaction's impact on SD and stock
        let currentOutstanding = sdData.outstandingAmount - originalOrder.outstandingAmountForThisOrder;
        let currentWalletBalance = (sdData.walletBalance || 0) + originalOrder.amountPaid;

        for (const item of originalOrder.items) {
            const productRef = doc(db, 'products', item.productId);
            const productData = productDataMap.get(item.productId);
            if (productData) {
                const stockToRevert = item.boxQuantity || 0;
                const newStock = (productData.currentStock || 0) + stockToRevert;
                transaction.update(productRef, { currentStock: newStock });
            }
        }
        
        // 2. Apply new transaction's impact on SD and stock
        const totalOrderAmount = summary.netAmount;
        let amountPaidFromWallet = 0;

        if (data.paymentType === 'credit') {
            amountPaidFromWallet = Math.min(currentWalletBalance, totalOrderAmount);
        } else if (data.paymentType === 'full_payment') {
            if (currentWalletBalance < totalOrderAmount) {
                 throw new Error("Insufficient wallet balance for this updated order.");
            }
            amountPaidFromWallet = totalOrderAmount;
        }
        
        const newOutstandingForThisOrder = totalOrderAmount - amountPaidFromWallet;
        currentOutstanding += newOutstandingForThisOrder;
        currentWalletBalance -= amountPaidFromWallet;

        for (const item of summary.processedItems) {
            const productRef = doc(db, 'products', item.productId);
            const productDocForUpdate = await transaction.get(productRef); 
            if (!productDocForUpdate.exists()) throw new Error(`Product ${item.productName} not found during update.`);

            const productData = productDocForUpdate.data() as Product;
            const stockToDeduct = item.boxQuantity || 0;
            if (productData.currentStock < stockToDeduct) {
                throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} boxes.`);
            }
            const newStock = productData.currentStock - stockToDeduct;
            transaction.update(productRef, { currentStock: newStock });
        }

        // 3. Commit all writes to the database
        transaction.update(sdRef, { outstandingAmount: currentOutstanding, walletBalance: currentWalletBalance });

        const finalUpdatedOrder: Omit<Order, 'id'> = {
            ...originalOrder,
            items: summary.processedItems,
            paymentType: data.paymentType,
            taxStatus: data.taxStatus,
            subtotal: summary.subtotal,
            discountAmount: summary.totalDiscount,
            totalTaxAmount: summary.totalGst + summary.advanceTax,
            totalAmount: totalOrderAmount,
            amountPaid: amountPaidFromWallet,
            outstandingAmountForThisOrder: newOutstandingForThisOrder,
            walletBalanceAfter: currentWalletBalance,
        };
        transaction.update(orderRef, finalUpdatedOrder);
        
        return {id: orderIdToEdit, ...finalUpdatedOrder };
    });

    toast({ title: 'Success', description: 'Order updated successfully.' });
    setFinalizedOrderForBill(updatedOrder);
    setIsSuccessDialogOpen(true);
    form.reset();
  };


  const onSubmit = async (data: NewOrderFormValues) => {
    setIsSubmitting(true);
    try {
      if (isEditMode) {
        await handleUpdateOrder(data);
      } else {
        await handleCreateOrder(data);
      }
    } catch (error: any) {
      toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  };
  
 const handleDownloadPdf = async () => {
    if (!finalizedOrderForBill) return;
    const order = finalizedOrderForBill;
    
    const sdDoc = await getDoc(doc(db, 'sds', order.sdId));
    const sdDetails = sdDoc.exists() ? sdDoc.data() as SubDistributor : null;

    const pdfDoc = new jsPDF({ compress: true, orientation: 'landscape' });
    
    // -- Header --
    pdfDoc.setFontSize(8);
    pdfDoc.text(`Printed Date & Time : ${format(new Date(), 'dd-MM-yyyy HH:mm')}`, 14, 15);
    pdfDoc.setFontSize(14);
    pdfDoc.setFont('helvetica', 'bold');
    pdfDoc.text('KM Company Pvt Ltd-Rwp/ISB-Sole', 14, 22);

    // -- Two Column Info --
    pdfDoc.setFontSize(8);
    pdfDoc.setFont('helvetica', 'normal');
    const leftColX = 14;
    const rightColX = pdfDoc.internal.pageSize.getWidth() / 2;
    let startY = 30;

    // Left Column
    const leftColumn = [
        `Sole Address: 84794333`,
        `Sole Cell #: 0315-5991902, 0333-5005112`,
        `N.T.N No: 84794333`,
        `Sales Tax #: 3277876301265`,
        `CNIC: 82102-9887778-9`,
    ];
    leftColumn.forEach(line => {
        pdfDoc.text(line, leftColX, startY);
        startY += 4;
    });

    // Right Column
    startY = 30;
    const rightColumn = [
        `M/S: ${order.sdId}-${order.sdName}`,
        `SD Address: ${sdDetails?.location || 'N/A'}`,
        `Town: ${sdDetails?.areaName || 'N/A'}`,
        `STRN Status: ${sdDetails?.strnStatus || 'N/A'}`,
        `SD Cell #: ${sdDetails?.contactPhone || 'N/A'}`,
    ];
    rightColumn.forEach(line => {
        pdfDoc.text(line, rightColX, startY);
        startY += 4;
    });
    
    // Invoice details in right column, after a space
    startY += 8; // Two-line space
    const invoiceDetails = [
        `Invoice #: ${order.orderId}`,
        `Order Date/Day: ${format(new Date(order.date), 'dd MMMM yyyy / eeee')}`,
        `Delivery Date: ${format(new Date(order.date), 'dd MMMM yyyy / eeee')}`,
    ];
    invoiceDetails.forEach(line => {
        pdfDoc.text(line, rightColX, startY);
        startY += 4;
    });

    // -- SD Tax Info Section --
    let tableStartY = 30 + Math.max(leftColumn.length * 4, (rightColumn.length + invoiceDetails.length + 2) * 4) + 4;
    pdfDoc.setDrawColor(0);
    pdfDoc.rect(leftColX, tableStartY - 2, pdfDoc.internal.pageSize.getWidth() - (leftColX * 2), 8); // Box
    
    const sdTaxInfo = [
        `N.T.N NO: ${sdDetails?.ntnNumber || 'N/A'}`,
        `Sales Tax #: ${sdDetails?.salesTaxNumber || 'N/A'}`,
        `Customer Status: ${sdDetails?.customerStatus || 'N/A'}`,
        `CNIC: ${sdDetails?.cnic || 'N/A'}`,
    ];
    let currentX = leftColX + 2;
    sdTaxInfo.forEach(line => {
        pdfDoc.text(line, currentX, tableStartY + 2.5);
        currentX += 60;
    });
    tableStartY += 10;
    
    // -- Main Items Table --
    (pdfDoc as any).autoTable({
        startY: tableStartY,
        head: [['S.No', 'SKU Code', 'SKU Description', 'Pack Size', 'Qty Boxes', 'Total Cartons', 'F.O.C Qty', 'Dist. Price Excl Gst', 'GST 18%', 'Further 4%', 'Total GST', 'Gross Value', 'Advance Tax', 'Trade Offer (Per Box)', 'Trader Offer (Fixed)', 'Net Amount', 'Retail Price']],
        body: order.items.map((item, index) => [
            index + 1,
            allProducts.find(p=>p.id === item.productId)?.sku || '',
            item.productName,
            item.packSize || 0,
            item.totalBoxes || 0,
            item.cartonQuantity || 0,
            item.focQuantity || 0,
            (item.distPriceExclGst || 0).toFixed(2),
            (item.gst18 || 0).toFixed(2),
            (item.furtherTax4 || 0).toFixed(2),
            (item.totalGst || 0).toFixed(2),
            (item.grossValue || 0).toFixed(2),
            (item.advanceTax || 0).toFixed(2),
            item.tradeOfferType !== 'none' ? `${item.tradeOfferValue.toFixed(2)}${item.tradeOfferType === 'percentage' ? '%' : ''}` : '0.00',
            (item.tradeOfferFixed || 0).toFixed(2),
            (item.netAmount || 0).toFixed(2),
            (item.retailPrice || 0).toFixed(2),
        ]),
        foot: [[
            { content: 'Total Items', colSpan: 4, styles: { halign: 'center' } },
            order.items.reduce((sum, i) => sum + (i.totalBoxes || 0), 0),
            order.items.reduce((sum, i) => sum + (i.cartonQuantity || 0), 0),
            '',
            order.items.reduce((sum, i) => sum + (i.distPriceExclGst || 0), 0).toFixed(2),
            '', '',
            order.items.reduce((sum, i) => sum + (i.totalGst || 0), 0).toFixed(2),
            order.items.reduce((sum, i) => sum + (i.grossValue || 0), 0).toFixed(2),
            order.items.reduce((sum, i) => sum + (i.advanceTax || 0), 0).toFixed(2),
            '',
            order.items.reduce((sum, i) => sum + (i.tradeOfferFixed || 0), 0).toFixed(2),
            order.items.reduce((sum, i) => sum + (i.netAmount || 0), 0).toFixed(2),
            ''
        ]],
        theme: 'grid',
        headStyles: { ...getHeadStyles(), fontSize: 6, cellPadding: 1, lineWidth: 0.1, lineColor: [0,0,0] },
        bodyStyles: { fontSize: 6, cellPadding: 1, halign: 'center', lineWidth: 0.1, lineColor: [0,0,0] },
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0], fontSize: 6, cellPadding: 1, halign: 'center', lineWidth: 0.1, lineColor: [0,0,0] },
        columnStyles: { 2: { cellWidth: 30 } }
    });

    let finalY = (pdfDoc as any).lastAutoTable.finalY + 5;
    
    // -- Discount Details Section --
    pdfDoc.setFontSize(8);
    pdfDoc.setFont('helvetica', 'bold');
    pdfDoc.text("Discount Details", leftColX, finalY);
    pdfDoc.setFont('helvetica', 'normal');
    pdfDoc.setDrawColor(0);
    pdfDoc.rect(leftColX, finalY + 1, 80, 8); // Box around details
    
    pdfDoc.text("Trade Offer:", leftColX + 2, finalY + 4);
    pdfDoc.text(`${(order.discountAmount || 0).toFixed(2)}`, leftColX + 78, finalY + 4, { align: 'right' });
    
    pdfDoc.text("Special To/Disc:", leftColX + 2, finalY + 7);
    pdfDoc.text("0.00", leftColX + 78, finalY + 7, { align: 'right' });
    
    finalY += 12;

    // -- Footer --
    const balanceAmount = order.totalAmount - order.amountPaid;
    pdfDoc.setFontSize(8);
    pdfDoc.text(`Rupees in Words: ${numberToWords(order.totalAmount)}`, leftColX, finalY);
    pdfDoc.text(`Amount Paid: Rs. ${order.amountPaid.toFixed(2)}`, leftColX, finalY + 4);
    pdfDoc.text(`Balance Amount: Rs. ${balanceAmount.toFixed(2)}`, leftColX, finalY + 8);
    pdfDoc.text(`Bilty No Against Invoice: ________________`, leftColX, finalY + 16);
    pdfDoc.text(`Signature: ________________`, leftColX, finalY + 28);
    
    addReportFooter(pdfDoc);
    pdfDoc.save(`Bill-${order.orderId || order.id}.pdf`);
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
                  <RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4">
                    <div className="flex items-center space-x-2"><RadioGroupItem value="filer" id="filer" /><Label htmlFor="filer">Filer</Label></div>
                    <div className="flex items-center space-x-2"><RadioGroupItem value="non-filer" id="non-filer" /><Label htmlFor="non-filer">Non-Filer</Label></div>
                    <div className="flex items-center space-x-2"><RadioGroupItem value="exempted" id="exempted" /><Label htmlFor="exempted">Exempted</Label></div>
                  </RadioGroup>
                )}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Sub Distributor</Label>
              <Button type="button" variant="outline" className="w-full justify-start text-left font-normal" onClick={() => setIsSdSelectorOpen(true)} disabled={isEditMode}>
                <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/>
                {sdForOrder ? sdForOrder.name : "Click to Select"}
              </Button>
              {errors.sdId && <p className="text-sm text-destructive mt-1">{errors.sdId.message}</p>}
            </div>
            {sdForOrder && (
              <>
                <Card className="bg-muted/50 shadow-inner"><CardHeader className="p-4 flex-row items-center justify-between"><CardTitle className="text-base flex items-center gap-2"><Wallet className="text-green-600"/> Wallet Balance</CardTitle><p className="text-2xl font-bold text-green-600">Rs. {(sdForOrder.walletBalance || 0).toFixed(2)}</p></CardHeader></Card>
                <Card className="bg-muted/50 shadow-inner"><CardHeader className="p-4 flex-row items-center justify-between"><CardTitle className="text-base flex items-center gap-2"><Wallet className="text-red-500"/> Outstanding</CardTitle><p className="text-2xl font-bold text-red-500">Rs. {(sdForOrder.outstandingAmount || 0).toFixed(2)}</p></CardHeader></Card>
              </>
            )}
          </div>

          <Card className="mt-6 border-dashed">
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                    Order Items
                    <Button type="button" size="sm" onClick={() => setIsProductSelectorOpen(true)}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table className="min-w-[1600px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-48">SKU Description</TableHead>
                        <TableHead>Product Type</TableHead>
                        <TableHead>Pack Size</TableHead>
                        <TableHead>Qty Boxes</TableHead>
                        <TableHead>Total Cartons</TableHead>
                        <TableHead>F.O.C Qty</TableHead>
                        <TableHead>Dist. Price Excl GST</TableHead>
                        <TableHead>GST 18%</TableHead>
                        <TableHead>Further 4%</TableHead>
                        <TableHead>Total GST</TableHead>
                        <TableHead>Gross Value</TableHead>
                        <TableHead>Advance Tax</TableHead>
                        <TableHead className="w-72">Trade Offer (Per Box)</TableHead>
                        <TableHead>Trader Offer (Fixed)</TableHead>
                        <TableHead>Net Amount</TableHead>
                        <TableHead>Retail Price/Box</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                       {fields.length === 0 ? (
                        <TableRow><TableCell colSpan={17} className="text-center h-24 text-muted-foreground"><PackageSearch className="mx-auto h-8 w-8 mb-2"/>No products in order.</TableCell></TableRow>
                      ) : (
                        summary.processedItems.map((item, index) => (
                          <TableRow key={fields[index].id}>
                            <TableCell>{item.productName}</TableCell>
                            <TableCell>{item.productType}</TableCell>
                            <TableCell>{item.packSize}</TableCell>
                            <TableCell><Input type="number" {...form.register(`items.${index}.boxQuantity`)} className="w-20 text-center"/></TableCell>
                            <TableCell>{item.totalCartons}</TableCell>
                            <TableCell><Input type="number" {...form.register(`items.${index}.focQuantity`)} className="w-20 text-center"/></TableCell>
                            <TableCell>Rs. {item.distPriceExclGst.toFixed(2)}</TableCell>
                            <TableCell>Rs. {item.gst18.toFixed(2)}</TableCell>
                            <TableCell>
                              <div className="flex items-center justify-center gap-2">
                                Rs. {item.furtherTax4.toFixed(2)}
                                <Controller
                                  name={`items.${index}.applyFurtherTax`}
                                  control={control}
                                  render={({ field }) => ( <Checkbox checked={field.value} onCheckedChange={field.onChange} /> )}
                                />
                              </div>
                            </TableCell>
                            <TableCell>Rs. {item.totalGst.toFixed(2)}</TableCell>
                            <TableCell>Rs. {item.grossValue.toFixed(2)}</TableCell>
                            <TableCell>Rs. {item.advanceTax.toFixed(2)}</TableCell>
                            <TableCell>
                                <div className="flex items-center gap-2">
                                <Controller name={`items.${index}.tradeOfferType`} control={control} render={({field}) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger className="w-[120px]"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">None</SelectItem><SelectItem value="fixed">Fixed/Box</SelectItem><SelectItem value="percentage">%/Box</SelectItem></SelectContent></Select>)}/>
                                <Controller name={`items.${index}.tradeOfferBasis`} control={control} render={({field}) => (
                                  <RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-2">
                                    <div className="flex items-center space-x-1"><RadioGroupItem value="SP" id={`sp-${index}`}/><Label htmlFor={`sp-${index}`}>SP</Label></div>
                                    <div className="flex items-center space-x-1"><RadioGroupItem value="TP" id={`tp-${index}`}/><Label htmlFor={`tp-${index}`}>TP</Label></div>
                                  </RadioGroup>
                                )}/>
                                <Input type="number" step="0.01" {...form.register(`items.${index}.tradeOfferValue`)} className="w-24 text-center" disabled={item.tradeOfferType !== 'percentage'}/>
                                </div>
                            </TableCell>
                            <TableCell><Input type="number" step="0.01" {...form.register(`items.${index}.tradeOfferFixed`)} className="w-24 text-center"/></TableCell>
                            <TableCell className="font-bold">Rs. {item.netAmount.toFixed(2)}</TableCell>
                            <TableCell>Rs. {item.retailPrice.toFixed(2)}</TableCell>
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
            
             {summary.processedItems.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 mt-6">
                     <div></div>
                     <div className="w-full space-y-4 rounded-lg bg-muted p-4">
                        <div className="space-y-2"><div className="flex justify-between items-center"><span className="text-muted-foreground">Subtotal (Dist. Price)</span><span>Rs. {summary.subtotal.toFixed(2)}</span></div><div className="flex justify-between items-center"><span className="text-muted-foreground">Total GST</span><span>+ Rs. {summary.totalGst.toFixed(2)}</span></div><div className="flex justify-between items-center font-semibold"><span >Gross Value</span><span>Rs. {summary.grossValue.toFixed(2)}</span></div><div className="flex justify-between items-center"><span className="text-muted-foreground">Advance Tax</span><span>+ Rs. {summary.advanceTax.toFixed(2)}</span></div><div className="flex justify-between items-center"><span className="text-muted-foreground">Total Trade Offer</span><span className='text-destructive'>- Rs. {summary.totalDiscount.toFixed(2)}</span></div><div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span >Net Amount</span><span>Rs. {summary.netAmount.toFixed(2)}</span></div></div>
                        <div className="space-y-2 border-t pt-4">
                            <Label>Payment</Label>
                            <div className="grid grid-cols-2 gap-2"><Controller name="paymentType" control={control} render={({field}) => (<Select onValueChange={(value) => { if (value === 'full_payment' && (sdForOrder?.walletBalance || 0) <= 0) { toast({ title: "Insufficient Wallet Balance", variant: "destructive" }); return; } field.onChange(value); }} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="credit">Credit</SelectItem><SelectItem value="full_payment">Full Payment (from Wallet)</SelectItem></SelectContent></Select>)}/>
                                <Controller name="amountPaid" control={control} render={({field}) => (<Input type="number" placeholder="Amount Paid" {...field} disabled={watchedFormValues.paymentType === 'full_payment'}/>)} />
                            </div>
                        </div>
                         <div className="flex justify-between items-center font-bold text-lg border-t pt-2"><span className="text-red-600">Balance Due</span><span className="text-red-600">Rs. {summary.outstandingAmountForThisOrder.toFixed(2)}</span></div>
                    </div>
                </div>
            )}
        </CardContent>
        <CardFooter>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || summary.processedItems.length === 0}>
            {isSubmitting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin"/> Processing...</> : (isEditMode ? <><Edit className="mr-2 h-5 w-5"/> Update Order</> : <><ShoppingCart className="mr-2 h-5 w-5"/> Create Order</>)}
          </Button>
        </CardFooter>
      </Card>
    </form>
    
    <Dialog open={isProductSelectorOpen} onOpenChange={setIsProductSelectorOpen}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle className='flex items-center'><Package className='mr-2' /> Select a Product</DialogTitle></DialogHeader><div className="p-4 border-b border-t grid grid-cols-1 md:grid-cols-2 gap-4"><Input placeholder="Search products by name or SKU..." value={productSearchTerm} onChange={(e) => setProductSearchTerm(e.target.value)}/><Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}><SelectTrigger><Building2 className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Filter by company"/></SelectTrigger><SelectContent><SelectItem value="all">All Companies</SelectItem>{allCompanies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div><ScrollArea className="h-[60vh]"><Table><TableHeader><TableRow><TableHead>SKU Description</TableHead><TableHead>Stock (Cartons/Boxes)</TableHead><TableHead className="text-right">Retail Price</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{filteredModalProducts.length > 0 ? filteredModalProducts.map(p => { const stockInCartons = p.boxesPerCarton > 0 ? Math.floor(p.currentStock / p.boxesPerCarton) : 0; const remainingBoxes = p.boxesPerCarton > 0 ? p.currentStock % p.boxesPerCarton : p.currentStock; const isOutOfStock = p.currentStock <= 0; return ( <TableRow key={p.id} className={isOutOfStock ? 'opacity-50' : ''}><TableCell className="font-medium">{p.name}</TableCell><TableCell>{stockInCartons}C, {remainingBoxes}B</TableCell><TableCell className="text-right">Rs. {p.retailPrice}</TableCell><TableCell className="text-right"><Button size="sm" onClick={() => handleSelectAndAppend(p)} disabled={isOutOfStock}>Select</Button></TableCell></TableRow> ) }) : ( <TableRow><TableCell colSpan={4} className="h-24 text-center">No products found.</TableCell></TableRow> )}</TableBody></Table></ScrollArea></DialogContent></Dialog>
    <Dialog open={isSdSelectorOpen} onOpenChange={setIsSdSelectorOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className='flex items-center'>
            <ShoppingCart className='mr-2' /> Select a Sub Distributor
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 border-b border-t">
          <Input 
            placeholder="Search SDs in this area..." 
            value={sdSearchTerm} 
            onChange={(e) => setSdSearchTerm(e.target.value)}
          />
        </div>
        <ScrollArea className="h-[60vh]">
          <div className="p-2 space-y-1">
            {filteredModalSds.length > 0 ? filteredModalSds.map(sd => (
              <button
                key={sd.id}
                onClick={() => handleSelectSd(sd)}
                className="w-full text-left p-3 rounded-md hover:bg-muted transition-colors flex justify-between items-center"
              >
                <div>
                    <p className="font-semibold">{sd.name}</p>
                    <p className="text-sm text-muted-foreground">{sd.contactPerson}</p>
                </div>
                <Badge variant={sd.strnStatus === 'STRN' ? 'default' : 'secondary'}>{sd.strnStatus || 'NON STRN'}</Badge>
              </button>
            )) : (
              <p className="text-center text-muted-foreground p-4">No SDs found.</p>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
    
    <Dialog open={isSuccessDialogOpen} onOpenChange={setIsSuccessDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><CheckCircle className="text-green-500"/> Order {isEditMode ? 'Updated' : 'Created'} Successfully!</DialogTitle>
                <DialogDescription>
                    Order #{finalizedOrderForBill?.orderId} for {finalizedOrderForBill?.sdName} has been processed.
                </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:justify-center">
                <Button variant="outline" onClick={() => { setIsSuccessDialogOpen(false); onOrderProcessed(undefined, 'view'); }}>Open My Orders</Button>
                <Button onClick={() => { setIsSuccessDialogOpen(false); onOrderProcessed(finalizedOrderForBill?.id, 'edit'); }}>Edit Bill</Button>
                <Button onClick={() => { setIsSuccessDialogOpen(false); onOrderProcessed(); }}>Close</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    
    <Dialog open={isBillDialogOpen} onOpenChange={(open) => { if(!open) onOrderProcessed(); setFinalizedOrderForBill(null); setIsBillDialogOpen(open); }}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle></DialogHeader><ScrollArea className="max-h-[70vh]">{finalizedOrderForBill && <OrderBillView order={finalizedOrderForBill} products={allProducts} />}</ScrollArea><DialogFooter className="gap-2 sm:justify-end no-print"><Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700"><Download className="mr-2 h-4 w-4" /> Download PDF</Button><Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90"><Printer className="mr-2 h-4 w-4" /> Print Bill</Button><DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose></DialogFooter></DialogContent></Dialog>
    </>
  );
}







