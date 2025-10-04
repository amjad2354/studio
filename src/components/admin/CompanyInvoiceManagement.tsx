
"use client";
import React,
{
  useState,
  useEffect,
  useCallback,
  useMemo
} from 'react';
import {
  useForm,
  useFieldArray,
  Controller
} from 'react-hook-form';
import {
  zodResolver
} from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Button
} from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  PlusCircle,
  Trash2,
  PackagePlus,
  Loader2,
  Landmark,
  Building2,
  Package,
  Plus,
  Minus,
  FileText,
  PackageSearch,
  Search,
  Download,
  Printer,
  RefreshCw,
  FileCheck2
} from 'lucide-react';
import type {
  Product,
  Store,
  Company,
  CompanyInvoiceItem,
  CompanyInvoice,
  PurchaseOrder,
} from '@/types';
import {
  useToast
} from '@/hooks/use-toast';
import {
  collection,
  getDocs,
  doc,
  runTransaction,
  query,
  orderBy,
  addDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  db
} from '@/lib/firebase';
import {
  useAuth
} from '@/hooks/useAuth';
import {
  Label
} from '@/components/ui/label';
import {
  Input
} from '@/components/ui/input';
import {
  ScrollArea
} from '@/components/ui/scroll-area';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from "react-day-picker";
import { startOfMonth, endOfMonth, isWithinInterval, startOfDay, endOfDay, format } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

const invoiceItemSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  productName: z.string(),
  cartonQuantity: z.coerce.number().int().min(1, "Carton quantity must be at least 1").default(1),
  totalBoxes: z.coerce.number().int().default(0),
  pricePerCarton: z.coerce.number().default(0),
  grossValue: z.coerce.number().default(0),
  totalAmount: z.coerce.number().default(0),
});

const companyInvoiceSchema = z.object({
  invoiceNumber: z.string().min(1, "Invoice number is required"),
  companyId: z.string().min(1, "Company is required"),
  storeId: z.string().min(1, "Store is required"),
  items: z.array(invoiceItemSchema).min(1, "At least one product is required"),
});

type CompanyInvoiceFormValues = z.infer<typeof companyInvoiceSchema>;

export default function CompanyInvoiceManagement() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [invoices, setInvoices] = useState<CompanyInvoice[]>([]);
  const [pendingPOs, setPendingPOs] = useState<PurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isProductSelectorOpen, setIsProductSelectorOpen] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<CompanyInvoice | null>(null);
  const [isInvoiceDetailOpen, setIsInvoiceDetailOpen] = useState(false);

  // Filters for invoice history
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [filterCompanyId, setFilterCompanyId] = useState<string>('all');
  const [filterStoreId, setFilterStoreId] = useState<string>('all');
  
  const [manualTotals, setManualTotals] = useState({ cartonQuantity: 0, totalBoxes: 0, grossValue: 0, totalAmount: 0 });


  const {
    toast
  } = useToast();
  const {
    currentUser
  } = useAuth();

  const form = useForm<CompanyInvoiceFormValues>({
    resolver: zodResolver(companyInvoiceSchema),
    defaultValues: {
      invoiceNumber: "",
      companyId: "",
      storeId: "",
      items: [],
    },
  });
  const {
    control,
    watch,
    setValue,
    getValues,
    reset,
    handleSubmit,
    trigger,
    formState: {
      errors
    }
  } = form;
  const {
    fields,
    append,
    remove,
    replace
  } = useFieldArray({
    control,
    name: "items"
  });

  const watchedCompanyId = watch("companyId");
  const watchedItems = watch("items");
  
  const calculateTotals = useCallback((items: CompanyInvoiceItem[]) => {
    return items.reduce((acc, item) => {
        acc.cartonQuantity += Number(item.cartonQuantity) || 0;
        acc.totalBoxes += Number(item.totalBoxes) || 0;
        acc.grossValue += Number(item.grossValue) || 0;
        acc.totalAmount += Number(item.totalAmount) || 0;
        return acc;
    }, { cartonQuantity: 0, totalBoxes: 0, grossValue: 0, totalAmount: 0 });
  }, []);

  useEffect(() => {
    setManualTotals(calculateTotals(watchedItems));
  }, [watchedItems, calculateTotals]);
  
  const handleRefreshTotals = () => {
    const currentItems = getValues('items');
    setManualTotals(calculateTotals(currentItems));
    toast({ title: "Totals Refreshed", description: "The grand total has been recalculated." });
  };


  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [productSnapshot, storeSnapshot, companySnapshot, invoicesSnapshot, poSnapshot] = await Promise.all([
        getDocs(collection(db, "products")),
        getDocs(collection(db, "stores")),
        getDocs(collection(db, "companies")),
        getDocs(query(collection(db, "companyInvoices"), orderBy("date", "desc"))),
        getDocs(query(collection(db, "purchaseOrders"), where("status", "==", "pending")))
      ]);
      setProducts(productSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Product)));
      setStores(storeSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Store)));
      setCompanies(companySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Company)));
      setInvoices(invoicesSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as CompanyInvoice)));
        
      const fetchedPOs = poSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PurchaseOrder));
      // Sort client-side
      fetchedPOs.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setPendingPOs(fetchedPOs);
    } catch (error) {
      console.error("Error in fetchData:", error);
      toast({
        title: "Error",
        description: "Could not fetch required data.",
        variant: "destructive"
      });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredProducts = useMemo(() => {
    return products
      .filter(p => !watchedCompanyId || p.companyId === watchedCompanyId)
      .filter(p => p.name.toLowerCase().includes(productSearchTerm.toLowerCase()));
  }, [products, watchedCompanyId, productSearchTerm]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter(invoice => {
        const invoiceDate = new Date(invoice.date);
        const matchesCompany = filterCompanyId === 'all' || invoice.companyId === filterCompanyId;
        const matchesStore = filterStoreId === 'all' || invoice.storeId === filterStoreId;
        const matchesDate = dateRange?.from && dateRange?.to ? isWithinInterval(invoiceDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;
        return matchesCompany && matchesStore && matchesDate;
    });
  }, [invoices, dateRange, filterCompanyId, filterStoreId]);

  const onSubmit = async (data: CompanyInvoiceFormValues) => {
    if (!currentUser) return;
    const poIdToFulfill = getValues('poId' as any);
    setIsSubmitting(true);
    try {
      await runTransaction(db, async (transaction) => {
        const selectedCompany = companies.find(c => c.id === data.companyId);
        const selectedStore = stores.find(s => s.id === data.storeId);
        if (!selectedCompany || !selectedStore) throw new Error("Company or Store not found.");

        const productRefs = data.items.map(item => doc(db, "products", item.productId));
        const productDocs = await Promise.all(productRefs.map(ref => transaction.get(ref)));
        const finalTotals = calculateTotals(data.items);

        for (let i = 0; i < data.items.length; i++) {
          const item = data.items[i];
          const productDoc = productDocs[i];
          const productRef = productRefs[i];

          if (!productDoc.exists()) {
            throw new Error(`Product "${item.productName}" not found.`);
          }
          const productData = productDoc.data() as Product;
          const stockToAdd = item.totalBoxes;
          
          const existingStock = productData.stock || { fresh: 0, damage: 0, expire: 0 };
          const newStockObject = {
              ...existingStock,
              fresh: (existingStock.fresh || 0) + stockToAdd,
          };
          
          transaction.update(productRef, { 
            stock: newStockObject,
            currentStock: (productData.currentStock || 0) + stockToAdd
          });
        }
        
        const totalAmountForInvoice = finalTotals.totalAmount;

        const newInvoiceRef = doc(collection(db, "companyInvoices"));
        const newInvoice: Omit<CompanyInvoice, 'id'> = {
            invoiceNumber: data.invoiceNumber,
            date: new Date().toISOString(),
            companyId: data.companyId,
            companyName: selectedCompany.name,
            storeId: data.storeId,
            storeName: selectedStore.name,
            items: data.items,
            totalAmount: totalAmountForInvoice,
            recordedById: currentUser.uid,
            recordedByName: currentUser.displayName || 'Admin',
            purchaseOrderId: poIdToFulfill || undefined,
        };
        transaction.set(newInvoiceRef, newInvoice);

        if (poIdToFulfill) {
            const poRef = doc(db, 'purchaseOrders', poIdToFulfill);
            // Update PO with final fulfilled quantities and totals
            transaction.update(poRef, { 
                status: 'fulfilled',
                items: data.items.map(item => ({
                    ...item,
                    isSelected: true, // Mark as selected in the final PO record
                    quantityRequiredCartons: item.cartonQuantity,
                    netPrice: item.totalAmount,
                })),
                totalCartons: finalTotals.cartonQuantity,
                totalAmount: finalTotals.totalAmount,
            });
        }
      });

      toast({
        title: "Success",
        description: "Stock has been updated successfully from the company invoice."
      });
      setIsDialogOpen(false);
      reset();
      fetchData(); // Refresh product data and invoices
    } catch (error: any) {
      toast({
        title: "Error",
        description: `Failed to update stock: ${error.message}`,
        variant: "destructive"
      });
    }
    setIsSubmitting(false);
  };

 const updateItemAndTriggerTotals = useCallback((index: number, newCartonQuantity: number) => {
    const item = getValues(`items.${index}`);
    const product = products.find(p => p.id === item.productId);
    if (!product) return;
    
    const currentQty = Number(newCartonQuantity) || 0;
    const price = Number(product?.purchasePricePerCarton) || 0;
    
    const totalBoxes = currentQty * (product.boxesPerCarton || 1);
    const totalAmount = currentQty * price;
    const grossValue = totalAmount;

    setValue(`items.${index}.cartonQuantity`, currentQty, { shouldValidate: true });
    setValue(`items.${index}.totalBoxes`, totalBoxes, { shouldValidate: true });
    setValue(`items.${index}.pricePerCarton`, price, { shouldValidate: true });
    setValue(`items.${index}.grossValue`, grossValue, { shouldValidate: true });
    setValue(`items.${index}.totalAmount`, totalAmount, { shouldValidate: true });
    trigger('items');
}, [getValues, setValue, products, trigger]);


  const handleSelectProduct = (product: Product) => {
    const currentItems = getValues("items");
    const isAlreadyAdded = currentItems.some(item => item.productId === product.id);

    if (isAlreadyAdded) {
      toast({
        title: "Product Already Added",
        description: `${product.name} is already in the invoice. You can adjust the quantity there.`,
        variant: "destructive"
      });
      return; 
    }
    
    const initialQty = 1;
    const totalBoxes = initialQty * (product.boxesPerCarton || 1);
    const initialPrice = product.purchasePricePerCarton || 0;

    append({
      productId: product.id,
      productName: product.name,
      cartonQuantity: initialQty,
      totalBoxes: totalBoxes,
      pricePerCarton: initialPrice,
      grossValue: initialPrice * initialQty,
      totalAmount: initialPrice * initialQty,
    });
    trigger('items');
    setIsProductSelectorOpen(false);
  };
  
  const handleViewInvoice = (invoice: CompanyInvoice) => {
    setSelectedInvoice(invoice);
    setIsInvoiceDetailOpen(true);
  };

  const handleProcessPO = (po: PurchaseOrder) => {
    reset();
    setValue('poId' as any, po.id);
    setValue('companyId', po.companyId);
    setValue('invoiceNumber', `INV-FROM-${po.poId}`);

    const poItems: CompanyInvoiceItem[] = po.items.map(item => {
        const product = products.find(p => p.id === item.productId);
        const totalBoxes = item.quantityRequiredCartons * (product?.boxesPerCarton || 1);
        return {
            productId: item.productId,
            productName: item.productName,
            cartonQuantity: item.quantityRequiredCartons,
            totalBoxes: totalBoxes,
            pricePerCarton: item.purchasePricePerCarton,
            grossValue: item.netPrice,
            totalAmount: item.netPrice,
        };
    });
    replace(poItems);
    setIsDialogOpen(true);
  }

  const handleDownloadPdf = () => {
    if (!selectedInvoice) return;
    const doc = new jsPDF();
    addReportHeader(doc, `Company Invoice: #${selectedInvoice.invoiceNumber}`);

    doc.setFontSize(10);
    doc.text(`Company: ${selectedInvoice.companyName}`, 14, 40);
    doc.text(`Store: ${selectedInvoice.storeName}`, 14, 45);
    doc.text(`Date: ${format(new Date(selectedInvoice.date), 'PPP')}`, 14, 50);

    (doc as any).autoTable({
        head: [['S.No', 'Product Name', 'Cartons', 'Price/Carton', 'Total Amount']],
        body: selectedInvoice.items.map((item, index) => [
            index + 1,
            item.productName,
            item.cartonQuantity,
            `Rs. ${item.pricePerCarton.toFixed(2)}`,
            `Rs. ${item.totalAmount.toFixed(2)}`,
        ]),
        foot: [[
            { content: 'Grand Total', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: `Rs. ${selectedInvoice.totalAmount.toFixed(2)}`, styles: { fontStyle: 'bold' } }
        ]],
        startY: 55,
        headStyles: getHeadStyles(),
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] }
    });
    
    addReportFooter(doc);
    doc.save(`CompanyInvoice_${selectedInvoice.invoiceNumber}.pdf`);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /><p className="ml-2">Loading...</p></div>;
  }

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-2xl font-headline flex items-center"><FileText className="mr-2 h-6 w-6 text-primary" /> Company Invoices</CardTitle>
            <CardDescription>Receive stock from supplier invoices to update your inventory.</CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) reset(); setIsDialogOpen(open); }}>
            <DialogTrigger asChild>
              <Button>
                <PlusCircle className="mr-2 h-5 w-5" /> Add Company Invoice
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl">
              <DialogHeader>
                <DialogTitle className="font-headline flex items-center"><PackagePlus className="mr-2 h-6 w-6 text-primary" /> New Company Invoice</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit(onSubmit)}>
                <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                     <div>
                      <Label htmlFor="invoiceNumber">Invoice Number</Label>
                       <Input id="invoiceNumber" {...form.register("invoiceNumber")} placeholder="e.g., INV-12345" />
                       {errors.invoiceNumber && <p className="text-sm text-destructive">{errors.invoiceNumber.message}</p>}
                    </div>
                    <div>
                      <Label htmlFor="companyId">Company</Label>
                      <Controller name="companyId" control={control}
                        render={({ field }) => (
                          <Select onValueChange={
                            (value) => {
                              field.onChange(value);
                              setValue("items", []); // Reset items when company changes
                            }}
                            value={field.value}
                          >
                            <SelectTrigger id="companyId">
                              <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                              <SelectValue placeholder="Select a supplier company" />
                            </SelectTrigger>
                            <SelectContent>{
                              companies.map(company => (
                                <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                              ))
                            }</SelectContent>
                          </Select>
                        )} />
                      {errors.companyId && <p className="text-sm text-destructive">{errors.companyId.message}</p>}
                    </div>
                    <div>
                      <Label htmlFor="storeId">Store</Label>
                      <Controller name="storeId" control={control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger id="storeId">
                              <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                              <SelectValue placeholder="Select a store to stock in" />
                            </SelectTrigger>
                            <SelectContent>{
                              stores.map(store => (
                                <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                              ))
                            }</SelectContent>
                          </Select>
                        )} />
                      {errors.storeId && <p className="text-sm text-destructive">{errors.storeId.message}</p>}
                    </div>
                  </div>

                  <Card className="mt-6 border-dashed">
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center justify-between">
                        Invoice Items
                        <Button type="button" size="sm" onClick={() => setIsProductSelectorOpen(true)}>
                          <PlusCircle className="mr-2 h-4 w-4" /> Add Product
                        </Button>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[30%]">Product</TableHead>
                              <TableHead className="w-40 text-center">Carton Qty</TableHead>
                              <TableHead className="text-right">Total Boxes</TableHead>
                              <TableHead className="text-right">PP / Carton</TableHead>
                              <TableHead className="text-right">Total Amount</TableHead>
                              <TableHead>Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>{
                            fields.length === 0 ? (
                              <TableRow><TableCell colSpan={6} className="text-center h-24 text-muted-foreground"><PackageSearch className="mx-auto h-8 w-8 mb-2" />No products added.</TableCell></TableRow>
                            ) : (
                              fields.map((field, index) => (
                                <TableRow key={field.id} className="align-top">
                                  <TableCell className="font-medium">{getValues(`items.${index}.productName`)}</TableCell>
                                  <TableCell>
                                    <div className="flex items-center justify-center space-x-1">
                                      <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0"
                                        onClick={() => {
                                          const currentVal = Number(getValues(`items.${index}.cartonQuantity`)) || 0;
                                          updateItemAndTriggerTotals(index, Math.max(1, currentVal - 1));
                                        }}><Minus className="h-4 w-4" /></Button>
                                       <Controller
                                          name={`items.${index}.cartonQuantity`}
                                          control={control}
                                          render={({ field }) => (
                                              <Input
                                                  type="number"
                                                  min="1"
                                                  className="h-10 text-center font-bold px-1 w-16"
                                                  {...field}
                                                  onChange={(e) => {
                                                      const value = parseInt(e.target.value, 10) || 0;
                                                      field.onChange(value);
                                                      updateItemAndTriggerTotals(index, value);
                                                  }}
                                              />
                                          )}
                                      />
                                      <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0"
                                        onClick={() => {
                                          const currentVal = Number(getValues(`items.${index}.cartonQuantity`)) || 0;
                                          updateItemAndTriggerTotals(index, currentVal + 1);
                                        }}><Plus className="h-4 w-4" /></Button>
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right font-mono">{(getValues(`items.${index}.totalBoxes`) || 0)}</TableCell>
                                  <TableCell className="text-right font-mono">Rs. {(getValues(`items.${index}.pricePerCarton`) || 0).toFixed(2)}</TableCell>
                                  <TableCell className="text-right font-mono font-semibold">Rs. {(getValues(`items.${index}.totalAmount`) || 0).toFixed(2)}</TableCell>
                                  <TableCell>
                                    <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                                  </TableCell>
                                </TableRow>
                              ))
                            )
                          }</TableBody>
                          {fields.length > 0 && (
                            <TableFooter>
                                <TableRow className="bg-muted/50 font-bold">
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            Grand Total
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6"
                                                onClick={handleRefreshTotals}
                                            >
                                                <RefreshCw className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center">{manualTotals.cartonQuantity}</TableCell>
                                    <TableCell className="text-right font-mono">{manualTotals.totalBoxes}</TableCell>
                                    <TableCell></TableCell>
                                    <TableCell className="text-right font-mono">Rs. {manualTotals.totalAmount.toFixed(2)}</TableCell>
                                    <TableCell></TableCell>
                                </TableRow>
                            </TableFooter>
                          )}
                        </Table>
                      </div>
                      {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || errors.items.root?.message}</p>}
                    </CardContent>
                  </Card>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : 'Update Stock'}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg flex items-center"><FileCheck2 className="mr-2 text-blue-500"/>Pending Purchase Orders</CardTitle>
                    <CardDescription>These are approved Purchase Orders waiting to be received as stock.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader><TableRow><TableHead>PO ID</TableHead><TableHead>Date</TableHead><TableHead>Company</TableHead><TableHead className="text-right">Total Amount</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {pendingPOs.length === 0 ? (
                                <TableRow><TableCell colSpan={5} className="h-24 text-center">No pending purchase orders.</TableCell></TableRow>
                            ) : (
                                pendingPOs.map(po => (
                                    <TableRow key={po.id}>
                                        <TableCell className="font-mono">{po.poId}</TableCell>
                                        <TableCell>{format(new Date(po.date), 'PP')}</TableCell>
                                        <TableCell>{po.companyName}</TableCell>
                                        <TableCell className="text-right font-semibold">Rs. {po.totalAmount.toFixed(2)}</TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm" onClick={() => handleProcessPO(po)}>Process Invoice</Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <div>
              <CardTitle className="text-lg">Invoice History</CardTitle>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
                  <div className="space-y-2">
                    <Label>Filter by Company</Label>
                     <Select value={filterCompanyId} onValueChange={setFilterCompanyId}>
                        <SelectTrigger><Building2 className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="All Companies"/></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Companies</SelectItem>
                            {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectContent>
                     </Select>
                  </div>
                   <div className="space-y-2">
                    <Label>Filter by Store</Label>
                     <Select value={filterStoreId} onValueChange={setFilterStoreId}>
                        <SelectTrigger><Landmark className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="All Stores"/></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Stores</SelectItem>
                            {stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                        </SelectContent>
                     </Select>
                  </div>
                   <div className="space-y-2 md:col-span-1">
                    <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
                  </div>
              </div>
              
              <div className="border rounded-lg overflow-hidden mt-4">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Invoice #</TableHead>
                            <TableHead>Company</TableHead>
                            <TableHead className="text-center">Total Cartons</TableHead>
                            <TableHead className="text-right">Total Amount</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredInvoices.length === 0 ? (
                            <TableRow><TableCell colSpan={6} className="h-24 text-center">No invoices found for the selected filters.</TableCell></TableRow>
                        ) : (
                            filteredInvoices.map(invoice => (
                                <TableRow key={invoice.id}>
                                    <TableCell>{new Date(invoice.date).toLocaleDateString()}</TableCell>
                                    <TableCell>{invoice.invoiceNumber}</TableCell>
                                    <TableCell>{invoice.companyName}</TableCell>
                                    <TableCell className="text-center">{invoice.items.reduce((acc, item) => acc + item.cartonQuantity, 0)}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs. {invoice.totalAmount.toFixed(2)}</TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="outline" size="sm" onClick={() => handleViewInvoice(invoice)}>View Details</Button>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
              </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isProductSelectorOpen} onOpenChange={setIsProductSelectorOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader><DialogTitle className='flex items-center'><Package className='mr-2' /> Select a Product</DialogTitle></DialogHeader>
          <div className="p-4 border-b border-t"><Input placeholder="Search products..." value={productSearchTerm} onChange={(e) => setProductSearchTerm(e.target.value)} /></div>
          <ScrollArea className="h-[60vh]">
            <Table>
              <TableBody>{
                filteredProducts.length > 0 ? filteredProducts.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-right"><Button size="sm" onClick={() => handleSelectProduct(p)}>Select</Button></TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={2} className="h-24 text-center">No products found for this company.</TableCell></TableRow>
                )
              }</TableBody>
            </Table>
          </ScrollArea>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isInvoiceDetailOpen} onOpenChange={setIsInvoiceDetailOpen}>
        <DialogContent className="max-w-2xl">
            <DialogHeader>
                <DialogTitle>Invoice Details</DialogTitle>
                {selectedInvoice && (
                    <DialogDescription>
                        Invoice #{selectedInvoice.invoiceNumber} from {selectedInvoice.companyName} to store {selectedInvoice.storeName}.
                    </DialogDescription>
                )}
            </DialogHeader>
            {selectedInvoice && (
                <div className="space-y-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Product</TableHead>
                                <TableHead className="text-center">Cartons</TableHead>
                                <TableHead className="text-right">Total Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {selectedInvoice.items.map(item => (
                                <TableRow key={item.productId}>
                                    <TableCell>{item.productName}</TableCell>
                                    <TableCell className="text-center">{item.cartonQuantity}</TableCell>
                                    <TableCell className="text-right">Rs. {item.totalAmount.toFixed(2)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                        <TableFooter>
                            <TableRow className="font-bold">
                                <TableCell colSpan={2} className="text-right">Grand Total</TableCell>
                                <TableCell className="text-right">Rs. {selectedInvoice.totalAmount.toFixed(2)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                </div>
            )}
             <DialogFooter className="gap-2 sm:justify-between">
                <Button variant="outline" onClick={handleDownloadPdf}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                <DialogClose asChild>
                    <Button type="button" variant="outline">Close</Button>
                </DialogClose>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
