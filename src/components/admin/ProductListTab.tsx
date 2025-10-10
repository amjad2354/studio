

"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { useForm, SubmitHandler, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Edit3, PackageSearch, PackagePlus, Package, Loader2, Landmark, Search, Building2, Info, Download, CalendarIcon } from 'lucide-react';
import type { Product, Store, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, doc, updateDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '../ui/scroll-area';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Calendar } from '../ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

const productSchema = z.object({
  name: z.string().min(2, "Product name must be at least 2 characters"),
  tradePrice: z.coerce.number().positive("Trade price must be a positive number"),
  basePrice: z.coerce.number().positive("Base price must be a positive number"),
  purchasePricePerCarton: z.coerce.number().positive("Purchase price per carton must be a positive number"),
  purchasePrice: z.coerce.number().optional(), // This will be calculated
  salePricePercentage: z.coerce.number().min(0, "Percentage must be non-negative"),
  retailPrice: z.coerce.number().positive("Retail price must be a positive number"),
  description: z.string().optional(),
  category: z.string().min(1, "Category is required").optional(),
  sku: z.string().min(1, "SKU is required").optional(),
  unitOfMeasure: z.string().min(1, "Unit of Measure is required").optional(),
  boxesPerCarton: z.coerce.number().int().positive("Boxes per carton must be a positive number"),
  assignedStoreId: z.string().min(1, "An assigned store is required"),
  companyId: z.string().min(1, "A company must be selected"),
  productType: z.enum(['TS', 'Non-TS'], { required_error: "Product type is required" }),
  batchCode: z.string().optional(),
  mfgDate: z.date().optional(),
  expDate: z.date().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

const tsProductsList = [
    "Fruit juices and vegetable juices",
    "Ice Cream.",
    "Aerated waters or beverages.",
    "Syrups and squashes.",
    "Cigarettes",
    "Toilet soap",
    "Detergents",
    "Shampoo",
    "Toothpaste",
    "Shaving cream",
    "Perfumery and cosmetics",
    "Tea",
    "Powder drinks",
    "Milky drinks",
    "Toilet paper and tissue paper",
    "Spices sold in retail packing bearing brand names and trade marks",
    "Shoe polish and shoe cream",
    "Fertilizers",
    "Cement sold in retail packing",
    "Mineral/bottled water",
    "Household electrical goods, including air conditioners, refrigerators, deep freezers, televisions, recorders and players, electric bulbs, tube-lights, electric fans, electric irons, washing machines and telephone sets.",
    "Household gas appliances, including cooking range, ovens, geysers and gas heaters.",
    "Foam or spring mattresses and other foam products for household use.",
    "Paints, distempers, enamels, pigments, colors, varnishes, gums, resins, dyes, glazes, thinners, blacks, cellulose lacquers and polishes sold in retail packing",
    "Lubricating oils, brake fluids, transmission fluid, and other vehicular fluids sold in retail packing.",
    "Storage batteries excluding those sold to automotive manufacturers or assemblers",
    "Tyres and tubes excluding those sold to automotive manufacturers or assemblers",
    "Motorcycles",
    "Auto rickshaws",
    "Biscuits in retail packing with brand name",
    "Tiles",
    "Auto-parts, in retail packing, excluding those sold to automotive manufacturers or assemblers"
];


export default function ProductListTab() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      tradePrice: 0,
      basePrice: 0,
      purchasePricePerCarton: 0,
      purchasePrice: 0,
      salePricePercentage: 0,
      retailPrice: 0,
      description: "",
      category: "",
      sku: "",
      unitOfMeasure: "",
      boxesPerCarton: 1,
      assignedStoreId: "",
      companyId: "",
      productType: "Non-TS",
      batchCode: "",
    },
  });
  
  const watchedPurchasePricePerCarton = form.watch("purchasePricePerCarton");
  const watchedSalePricePercentage = form.watch("salePricePercentage");
  const watchedBoxesPerCarton = form.watch("boxesPerCarton");

  const calculatedPurchasePricePerBox = useMemo(() => {
    const cartonPrice = Number(watchedPurchasePricePerCarton) || 0;
    const boxes = Number(watchedBoxesPerCarton) || 1;
    if (cartonPrice > 0 && boxes > 0) {
      const pricePerBox = cartonPrice / boxes;
      form.setValue("purchasePrice", pricePerBox);
      return pricePerBox;
    }
    form.setValue("purchasePrice", 0);
    return 0;
  }, [watchedPurchasePricePerCarton, watchedBoxesPerCarton, form]);

  const calculatedSalePrice = useMemo(() => {
    const purchase = Number(calculatedPurchasePricePerBox) || 0;
    const percentage = Number(watchedSalePricePercentage) || 0;
    if (purchase > 0) {
      return purchase + (purchase * (percentage / 100));
    }
    return 0;
  }, [calculatedPurchasePricePerBox, watchedSalePricePercentage]);

  const fetchData = async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [productSnapshot, storeSnapshot, companySnapshot] = await Promise.all([
          getDocs(collection(db, "products")),
          getDocs(collection(db, "stores")),
          getDocs(collection(db, "companies"))
      ]);

      const productList = productSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      setProducts(productList);

      const storeList = storeSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
      setStores(storeList);
      
      const companyList = companySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company));
      setCompanies(companyList);

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch products, stores, or companies.", variant: "destructive" });
    }
    setIsLoading(false);
  };
  
  useEffect(() => {
    fetchData();
  }, [toast, currentUser]);

  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (product.sku || '').toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  const grandTotals = useMemo(() => {
    const totals = {
      freshCartons: 0,
      freshBoxes: 0,
      damageCartons: 0,
      damageBoxes: 0,
      expireCartons: 0,
      expireBoxes: 0,
      totalCartons: 0,
      totalBoxes: 0,
      totalValue: 0
    };
  
    filteredProducts.forEach(p => {
      const bpc = p.boxesPerCarton || 1;
      const fresh = p.stock?.fresh || 0;
      const damage = p.stock?.damage || 0;
      const expire = p.stock?.expire || 0;
      
      totals.freshBoxes += fresh;
      totals.freshCartons += Math.floor(fresh / bpc);
      
      totals.damageBoxes += damage;
      totals.damageCartons += Math.floor(damage / bpc);
      
      totals.expireBoxes += expire;
      totals.expireCartons += Math.floor(expire / bpc);
      
      const totalProductStock = fresh + damage + expire;
      totals.totalBoxes += totalProductStock;
      totals.totalCartons += Math.floor(totalProductStock / bpc);

      const totalProductValue = totalProductStock * (p.purchasePrice || 0);
      totals.totalValue += totalProductValue;
    });
  
    return totals;
  }, [filteredProducts]);

  const onSubmit: SubmitHandler<ProductFormValues> = async (data) => {
    setIsSubmitting(true);
    const selectedStore = stores.find(s => s.id === data.assignedStoreId);
    if (!selectedStore) {
        toast({ title: "Error", description: "Selected store not found.", variant: "destructive"});
        setIsSubmitting(false);
        return;
    }
    const selectedCompany = companies.find(c => c.id === data.companyId);
    if (!selectedCompany) {
        toast({ title: "Error", description: "Selected company not found.", variant: "destructive"});
        setIsSubmitting(false);
        return;
    }
    
    const finalPurchasePrice = (data.purchasePricePerCarton / data.boxesPerCarton);

    try {
      if (editingProduct) {
         const productData: Partial<Product> = {
            name: data.name,
            pricePerBox: data.tradePrice,
            tradePrice: data.tradePrice,
            basePrice: data.basePrice,
            purchasePricePerCarton: data.purchasePricePerCarton,
            purchasePrice: finalPurchasePrice,
            salePricePercentage: data.salePricePercentage,
            retailPrice: data.retailPrice,
            description: data.description || '',
            category: data.category || '',
            sku: data.sku || '',
            unitOfMeasure: data.unitOfMeasure || '',
            boxesPerCarton: data.boxesPerCarton,
            stock: editingProduct.stock || { fresh: 0, damage: 0, expire: 0 },
            assignedStoreId: data.assignedStoreId,
            assignedStoreName: selectedStore.name,
            companyId: data.companyId,
            companyName: selectedCompany.name,
            productType: data.productType,
            piecesPerBox: 1, // Assuming 1 piece per box as default
            pricePerPiece: data.tradePrice, // Assuming trade price is per piece
            batchCode: data.batchCode,
            mfgDate: data.mfgDate?.toISOString(),
            expDate: data.expDate?.toISOString(),
        };
        (productData as any).pricePerCarton = data.tradePrice * data.boxesPerCarton;
        
        const productDocRef = doc(db, "products", editingProduct.id);
        await updateDoc(productDocRef, productData as any);
        toast({ title: "Success", description: "Product updated successfully." });
      } else {
        const productData: Omit<Product, 'id' > = {
          name: data.name,
          pricePerBox: data.tradePrice,
          pricePerCarton: data.tradePrice * data.boxesPerCarton,
          tradePrice: data.tradePrice,
          basePrice: data.basePrice,
          purchasePricePerCarton: data.purchasePricePerCarton,
          purchasePrice: finalPurchasePrice,
          salePricePercentage: data.salePricePercentage,
          retailPrice: data.retailPrice,
          currentStock: 0,
          stock: { fresh: 0, damage: 0, expire: 0 },
          description: data.description || '',
          category: data.category || '',
          sku: data.sku || '',
          unitOfMeasure: data.unitOfMeasure || '',
          boxesPerCarton: data.boxesPerCarton,
          assignedStoreId: data.assignedStoreId,
          assignedStoreName: selectedStore.name,
          companyId: data.companyId,
          companyName: selectedCompany.name,
          productType: data.productType,
          piecesPerBox: 1, // Assuming 1 piece per box as default
          pricePerPiece: data.tradePrice, // Assuming trade price is per piece
          batchCode: data.batchCode,
          mfgDate: data.mfgDate?.toISOString(),
          expDate: data.expDate?.toISOString(),
        };
        const q = query(collection(db, "products"), where("sku", "==", productData.sku));
        const existingSku = await getDocs(q);
        if (!existingSku.empty) {
            toast({ title: "Error", description: `Product with SKU "${productData.sku}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        await addDoc(collection(db, "products"), productData);
        toast({ title: "Success", description: "Product added successfully." });
      }
      form.reset();
      setEditingProduct(null);
      setIsDialogOpen(false);
      fetchData(); // Refresh data
    } catch (error) {
      console.error("Error saving product:", error);
      toast({ title: "Error", description: "Could not save product.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    form.reset({
      name: product.name,
      tradePrice: product.tradePrice || 0,
      basePrice: product.basePrice || 0,
      purchasePricePerCarton: product.purchasePricePerCarton || 0,
      purchasePrice: product.purchasePrice || 0,
      salePricePercentage: product.salePricePercentage || 0,
      retailPrice: product.retailPrice || 0,
      description: product.description || "",
      category: product.category || "",
      sku: product.sku || "",
      unitOfMeasure: product.unitOfMeasure || "",
      boxesPerCarton: product.boxesPerCarton || 1,
      assignedStoreId: product.assignedStoreId,
      companyId: product.companyId,
      productType: product.productType || "Non-TS",
      batchCode: product.batchCode || "",
      mfgDate: product.mfgDate ? new Date(product.mfgDate) : undefined,
      expDate: product.expDate ? new Date(product.expDate) : undefined,
    });
    setIsDialogOpen(true);
  };

  const openAddDialog = () => {
    setEditingProduct(null);
    form.reset();
    setIsDialogOpen(true);
  };
  
  const handleDownloadPdf = async () => {
      const doc = new jsPDF('l', 'mm', 'a4');
      await addHeaderWithLogo(doc, 'Full Product List');

      const body = filteredProducts.map((p) => {
          const salePrice = (p.purchasePrice || 0) + ((p.purchasePrice || 0) * ((p.salePricePercentage || 0) / 100));
          const totalStock = (p.stock?.fresh || 0) + (p.stock?.damage || 0) + (p.stock?.expire || 0);
          const totalValue = totalStock * (p.purchasePrice || 0);
          return [
              p.name, p.sku || '-', p.companyName || '-', p.productType || 'Non-TS',
              (p.purchasePrice || 0).toFixed(2), (p.basePrice || 0).toFixed(2), salePrice.toFixed(2),
              (p.tradePrice || 0).toFixed(2), (p.retailPrice || 0).toFixed(2),
              p.stock?.fresh || 0, p.stock?.damage || 0, p.stock?.expire || 0,
              totalStock, totalValue.toFixed(2)
          ];
      });

      (doc as any).autoTable({
          head: [['Name', 'SKU', 'Company', 'Type', 'PP/Box', 'BP/Box', 'SP/Box', 'TP/Box', 'RP/Box', 'Fresh', 'Damage', 'Expire', 'Total Stock', 'Total Value']],
          body: body,
          foot: [[
              { content: 'Grand Total', colSpan: 9, styles: { halign: 'right', fontStyle: 'bold' } },
              { content: grandTotals.freshBoxes, styles: { fontStyle: 'bold' } },
              { content: grandTotals.damageBoxes, styles: { fontStyle: 'bold' } },
              { content: grandTotals.expireBoxes, styles: { fontStyle: 'bold' } },
              { content: grandTotals.totalBoxes, styles: { fontStyle: 'bold' } },
              { content: `Rs. ${grandTotals.totalValue.toFixed(2)}`, styles: { fontStyle: 'bold' } }
          ]],
          startY: 45,
          headStyles: { ...getHeadStyles(), fontSize: 8, halign: 'center' },
          bodyStyles: { fontSize: 7, halign: 'center' },
          footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0], fontSize: 8, halign: 'center' },
          didDrawPage: () => addReportFooter(doc),
      });

      addReportFooter(doc);
      doc.save('Product_List.pdf');
  };

  const formatStock = (totalBoxes: number, boxesPerCarton: number) => {
    if (!totalBoxes || !boxesPerCarton || boxesPerCarton <= 0) {
        return `0 C (${totalBoxes || 0} B)`;
    }
    const cartons = Math.floor(totalBoxes / boxesPerCarton);
    return `${cartons} C (${totalBoxes} B)`;
  };

  const formatGrandTotalStock = (totalCartons: number, totalBoxes: number) => {
    return `${totalCartons} C (${totalBoxes} B)`;
  };
  

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading products and stores...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Package className="mr-2 h-6 w-6 text-primary" /> Product List</CardTitle>
          <CardDescription>Add, edit, or remove products from the system.</CardDescription>
        </div>
        <div className="flex gap-2">
            <Button variant="outline" onClick={handleDownloadPdf} disabled={filteredProducts.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={openAddDialog}>
                  <PlusCircle className="mr-2 h-5 w-5" /> Add New Product
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="font-headline flex items-center"><PackagePlus className="mr-2 h-6 w-6 text-primary"/>{editingProduct ? 'Edit Product' : 'Add New Product'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
                  <div>
                    <Label htmlFor="name">Product Name</Label>
                    <Input id="name" {...form.register("name")} placeholder="e.g., Super Soda" />
                    {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="sku">SKU</Label>
                      <Input id="sku" {...form.register("sku")} placeholder="e.g., SS-001" />
                      {form.formState.errors.sku && <p className="text-sm text-destructive">{form.formState.errors.sku.message}</p>}
                    </div>
                    <div>
                      <Label htmlFor="category">Category</Label>
                      <Input id="category" {...form.register("category")} placeholder="e.g., Beverages" />
                      {form.formState.errors.category && <p className="text-sm text-destructive">{form.formState.errors.category.message}</p>}
                    </div>
                  </div>

                   <div>
                    <Label htmlFor="companyId">Company</Label>
                    <Controller
                      name="companyId"
                      control={form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger id="companyId">
                            <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                            <SelectValue placeholder="Select a company" />
                          </SelectTrigger>
                          <SelectContent>
                            {companies.map(company => (
                              <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {form.formState.errors.companyId && <p className="text-sm text-destructive">{form.formState.errors.companyId.message}</p>}
                  </div>
                  
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                        <Label htmlFor="productType">Product Type</Label>
                        <Dialog>
                            <DialogTrigger asChild>
                                <Button type="button" variant="ghost" size="icon" className="h-5 w-5">
                                    <Info className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Third Schedule (TS) Products List</DialogTitle>
                                    <DialogDescription>
                                        This is a reference list of items that fall under the Third Schedule as per tax regulations.
                                    </DialogDescription>
                                </DialogHeader>
                                <ScrollArea className="h-72 w-full rounded-md border p-4">
                                    <ul className="list-disc pl-5 space-y-2">
                                        {tsProductsList.map((item, index) => <li key={index}>{item}</li>)}
                                    </ul>
                                </ScrollArea>
                                <DialogFooter>
                                    <DialogClose asChild><Button type="button">Close</Button></DialogClose>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>
                    <Controller
                      name="productType"
                      control={form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger id="productType">
                            <Package className="mr-2 h-4 w-4 text-muted-foreground" />
                            <SelectValue placeholder="Select a product type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="TS">TS Product</SelectItem>
                            <SelectItem value="Non-TS">Non-TS Product</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {form.formState.errors.productType && <p className="text-sm text-destructive">{form.formState.errors.productType.message}</p>}
                  </div>

                  <div>
                    <Label htmlFor="assignedStoreId">Assign to Store</Label>
                    <Controller
                      name="assignedStoreId"
                      control={form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger id="assignedStoreId">
                            <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                            <SelectValue placeholder="Select a store" />
                          </SelectTrigger>
                          <SelectContent>
                            {stores.map(store => (
                              <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {form.formState.errors.assignedStoreId && <p className="text-sm text-destructive">{form.formState.errors.assignedStoreId.message}</p>}
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                      <div>
                          <Label htmlFor="boxesPerCarton">Boxes Per Carton</Label>
                          <Input id="boxesPerCarton" type="number" {...form.register("boxesPerCarton")} placeholder="e.g., 12" />
                          {form.formState.errors.boxesPerCarton && <p className="text-sm text-destructive">{form.formState.errors.boxesPerCarton.message}</p>}
                      </div>
                      <div>
                        <Label htmlFor="unitOfMeasure">Unit of Measure</Label>
                        <Input id="unitOfMeasure" {...form.register("unitOfMeasure")} placeholder="e.g., box, pack" />
                        {form.formState.errors.unitOfMeasure && <p className="text-sm text-destructive">{form.formState.errors.unitOfMeasure.message}</p>}
                      </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                     <div>
                        <Label htmlFor="batchCode">Batch Code/No.</Label>
                        <Input id="batchCode" {...form.register("batchCode")} />
                    </div>
                    <div>
                        <Label htmlFor="mfgDate">Mfg. Date</Label>
                        <Controller
                            name="mfgDate"
                            control={form.control}
                            render={({ field }) => (
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !field.value && "text-muted-foreground")}>
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent>
                                </Popover>
                            )}
                        />
                    </div>
                     <div>
                        <Label htmlFor="expDate">Exp. Date</Label>
                         <Controller
                            name="expDate"
                            control={form.control}
                            render={({ field }) => (
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !field.value && "text-muted-foreground")}>
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent>
                                </Popover>
                            )}
                        />
                    </div>
                  </div>

                  <Card className="p-4 bg-muted/50">
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label htmlFor="purchasePricePerCarton">Purchase Price / Carton</Label>
                            <Input id="purchasePricePerCarton" type="number" step="0.01" {...form.register("purchasePricePerCarton")} />
                            {form.formState.errors.purchasePricePerCarton && <p className="text-sm text-destructive">{form.formState.errors.purchasePricePerCarton.message}</p>}
                          </div>
                          <div>
                              <Label htmlFor="purchasePrice">PP/Box</Label>
                              <Input id="purchasePrice" value={calculatedPurchasePricePerBox.toFixed(2)} readOnly className="font-bold bg-background/50" />
                              {form.formState.errors.purchasePrice && <p className="text-sm text-destructive">{form.formState.errors.purchasePrice.message}</p>}
                          </div>
                      </div>
                       <div className="grid grid-cols-2 gap-4">
                        <div>
                            <Label htmlFor="basePrice">BP/Box</Label>
                            <Input id="basePrice" type="number" step="0.01" {...form.register("basePrice")} />
                            {form.formState.errors.basePrice && <p className="text-sm text-destructive">{form.formState.errors.basePrice.message}</p>}
                        </div>
                         <div>
                            <Label htmlFor="salePricePercentage">Add % for Sale Price</Label>
                            <Input id="salePricePercentage" type="number" step="0.01" {...form.register("salePricePercentage")} placeholder="e.g., 10 for 10%" />
                            {form.formState.errors.salePricePercentage && <p className="text-sm text-destructive">{form.formState.errors.salePricePercentage.message}</p>}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                            <Label>SP/Box</Label>
                            <Input value={calculatedSalePrice.toFixed(2)} readOnly className="font-bold bg-background/50" />
                        </div>
                        <div>
                            <Label>Sale Price/Carton</Label>
                            <Input value={(calculatedSalePrice * watchedBoxesPerCarton).toFixed(2)} readOnly className="font-bold bg-background/50" />
                        </div>
                       </div>
                       <div className="grid grid-cols-2 gap-4">
                         <div>
                            <Label htmlFor="tradePrice">TP/Box</Label>
                            <Input id="tradePrice" type="number" step="0.01" {...form.register("tradePrice")} />
                            {form.formState.errors.tradePrice && <p className="text-sm text-destructive">{form.formState.errors.tradePrice.message}</p>}
                        </div>
                        <div>
                            <Label htmlFor="retailPrice">RP/Box</Label>
                            <Input id="retailPrice" type="number" step="0.01" {...form.register("retailPrice")} />
                            {form.formState.errors.retailPrice && <p className="text-sm text-destructive">{form.formState.errors.retailPrice.message}</p>}
                        </div>
                       </div>
                    </div>
                  </Card>
                  
                  <div>
                    <Label htmlFor="description">Description (Optional)</Label>
                    <Textarea id="description" {...form.register("description")} placeholder="Brief description of the product" />
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button type="button" variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button type="submit" disabled={isSubmitting || form.formState.isSubmitting}>
                      {isSubmitting || form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : (editingProduct ? 'Save Changes' : 'Add Product')}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by product name or SKU..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredProducts.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <PackageSearch size={48} className="mx-auto mb-2" />
            <p>{products.length === 0 ? "No products found. Add a new product to get started." : "No products found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU Description</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Batch Code</TableHead>
                <TableHead>Mfg. Date</TableHead>
                <TableHead>Exp. Date</TableHead>
                <TableHead className="text-right">PP/Box</TableHead>
                <TableHead className="text-right">BP/Box</TableHead>
                <TableHead className="text-right">SP/Box</TableHead>
                <TableHead className="text-right">TP/Box</TableHead>
                <TableHead className="text-right">RP/Box</TableHead>
                <TableHead className="text-right">Fresh</TableHead>
                <TableHead className="text-right">Damage</TableHead>
                <TableHead className="text-right">Expire</TableHead>
                <TableHead className="text-right">Total Stock</TableHead>
                <TableHead className="text-right">Total Stock Value</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProducts.map((product) => {
                 const salePrice = (product.purchasePrice || 0) + ((product.purchasePrice || 0) * ((product.salePricePercentage || 0) / 100));
                 const totalStock = (product.stock?.fresh || 0) + (product.stock?.damage || 0) + (product.stock?.expire || 0);
                 const totalValue = totalStock * (product.purchasePrice || 0);
                 
                return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell>{product.sku || '-'}</TableCell>
                      <TableCell>{product.companyName || '-'}</TableCell>
                      <TableCell>{product.productType || 'Non-TS'}</TableCell>
                      <TableCell>{product.batchCode || '-'}</TableCell>
                      <TableCell>{product.mfgDate ? format(new Date(product.mfgDate), 'dd/MM/yy') : '-'}</TableCell>
                      <TableCell>{product.expDate ? format(new Date(product.expDate), 'dd/MM/yy') : '-'}</TableCell>
                      <TableCell className="text-right">Rs. {(product.purchasePrice || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {(product.basePrice || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {salePrice.toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {(product.tradePrice || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {(product.retailPrice || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold text-green-600">{formatStock(product.stock?.fresh || 0, product.boxesPerCarton)}</TableCell>
                      <TableCell className="text-right font-semibold text-orange-500">{formatStock(product.stock?.damage || 0, product.boxesPerCarton)}</TableCell>
                      <TableCell className="text-right font-semibold text-red-600">{formatStock(product.stock?.expire || 0, product.boxesPerCarton)}</TableCell>
                      <TableCell className="text-right font-bold">{formatStock(totalStock, product.boxesPerCarton)}</TableCell>
                      <TableCell className="text-right font-bold">Rs. {totalValue.toFixed(2)}</TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button size="icon" onClick={() => handleEdit(product)} aria-label="Edit product" disabled={isSubmitting}>
                          <Edit3 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                )
              })}
            </TableBody>
            <TableFooter>
                <TableRow className="font-bold bg-muted/50">
                    <TableCell colSpan={12} className="text-right">Grand Totals</TableCell>
                    <TableCell className="text-right">{formatGrandTotalStock(grandTotals.freshCartons, grandTotals.freshBoxes)}</TableCell>
                    <TableCell className="text-right">{formatGrandTotalStock(grandTotals.damageCartons, grandTotals.damageBoxes)}</TableCell>
                    <TableCell className="text-right">{formatGrandTotalStock(grandTotals.expireCartons, grandTotals.expireBoxes)}</TableCell>
                    <TableCell className="text-right">{formatGrandTotalStock(grandTotals.totalCartons, grandTotals.totalBoxes)}</TableCell>
                    <TableCell className="text-right">Rs. {grandTotals.totalValue.toFixed(2)}</TableCell>
                    <TableCell></TableCell>
                </TableRow>
            </TableFooter>
          </Table>
        </div>
        )}
      </CardContent>
    </Card>
  );
}



