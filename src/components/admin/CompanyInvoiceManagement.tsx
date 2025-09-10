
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
  TableRow
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose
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
  PackageSearch
} from 'lucide-react';
import type {
  Product,
  Store,
  Company
} from '@/types';
import {
  useToast
} from '@/hooks/use-toast';
import {
  collection,
  getDocs,
  doc,
  runTransaction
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

const invoiceItemSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  productName: z.string(),
  cartonQuantity: z.coerce.number().int().min(0).default(0),
  pieceQuantity: z.coerce.number().int().min(0).default(0),
}).refine(data => data.cartonQuantity > 0 || data.pieceQuantity > 0, {
  message: "At least one carton or piece is required.",
  path: ["cartonQuantity"],
});

const companyInvoiceSchema = z.object({
  companyId: z.string().min(1, "Company is required"),
  storeId: z.string().min(1, "Store is required"),
  items: z.array(invoiceItemSchema).min(1, "At least one product is required"),
});

type CompanyInvoiceFormValues = z.infer<typeof companyInvoiceSchema>;

export default function CompanyInvoiceManagement() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isProductSelectorOpen, setIsProductSelectorOpen] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState('');

  const {
    toast
  } = useToast();
  const {
    currentUser
  } = useAuth();

  const form = useForm<CompanyInvoiceFormValues>({
    resolver: zodResolver(companyInvoiceSchema),
    defaultValues: {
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
    formState: {
      errors
    }
  } = form;
  const {
    fields,
    append,
    remove
  } = useFieldArray({
    control,
    name: "items"
  });

  const watchedCompanyId = watch("companyId");

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [productSnapshot, storeSnapshot, companySnapshot] = await Promise.all([
        getDocs(collection(db, "products")),
        getDocs(collection(db, "stores")),
        getDocs(collection(db, "companies"))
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
    } catch (error) {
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
      .filter(p => p.companyId === watchedCompanyId)
      .filter(p => p.name.toLowerCase().includes(productSearchTerm.toLowerCase()));
  }, [products, watchedCompanyId, productSearchTerm]);


  const onSubmit = async (data: CompanyInvoiceFormValues) => {
    setIsSubmitting(true);
    try {
      await runTransaction(db, async (transaction) => {
        for (const item of data.items) {
          const productRef = doc(db, "products", item.productId);
          const productDoc = await transaction.get(productRef);
          if (!productDoc.exists()) {
            throw new Error(`Product "${item.productName}" not found.`);
          }
          const productData = productDoc.data() as Product;
          const piecesPerCarton = productData.piecesPerCarton || 1;
          const stockToAdd = (item.cartonQuantity * piecesPerCarton) + item.pieceQuantity;
          const newStock = productData.currentStock + stockToAdd;
          transaction.update(productRef, {
            currentStock: newStock
          });
        }
      });
      toast({
        title: "Success",
        description: "Stock has been updated successfully from the company invoice."
      });
      setIsDialogOpen(false);
      reset();
      fetchData(); // Refresh product data to show updated stock
    } catch (error: any) {
      toast({
        title: "Error",
        description: `Failed to update stock: ${error.message}`,
        variant: "destructive"
      });
    }
    setIsSubmitting(false);
  };

  const handleSelectProduct = (product: Product) => {
    append({
      productId: product.id,
      productName: product.name,
      cartonQuantity: 1,
      pieceQuantity: 0
    });
    setIsProductSelectorOpen(false);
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
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                        <Button type="button" size="sm" onClick={() => setIsProductSelectorOpen(true)} disabled={!watchedCompanyId}>
                          <PlusCircle className="mr-2 h-4 w-4" /> Add Product
                        </Button>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[40%]">Product</TableHead>
                              <TableHead className="w-36 text-center">Carton Qty</TableHead>
                              <TableHead className="w-36 text-center">Piece Qty</TableHead>
                              <TableHead>Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>{
                            fields.length === 0 ? (
                              <TableRow><TableCell colSpan={4} className="text-center h-24 text-muted-foreground"><PackageSearch className="mx-auto h-8 w-8 mb-2" />No products added.</TableCell></TableRow>
                            ) : (
                              fields.map((field, index) => (
                                <TableRow key={field.id} className="align-top">
                                  <TableCell className="font-medium">{getValues(`items.${index}.productName`)}</TableCell>
                                  <TableCell>
                                    <div className="flex items-center justify-center space-x-1">
                                      <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0"
                                        onClick={() => {
                                          const currentVal = Number(getValues(`items.${index}.cartonQuantity`)) || 0;
                                          setValue(`items.${index}.cartonQuantity`, Math.max(0, currentVal - 1));
                                        }}><Minus className="h-4 w-4" /></Button>
                                      <Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.cartonQuantity`)} />
                                      <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0"
                                        onClick={() => {
                                          const currentVal = Number(getValues(`items.${index}.cartonQuantity`)) || 0;
                                          setValue(`items.${index}.cartonQuantity`, currentVal + 1);
                                        }}><Plus className="h-4 w-4" /></Button>
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex items-center justify-center space-x-1">
                                      <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0"
                                        onClick={() => {
                                          const currentVal = Number(getValues(`items.${index}.pieceQuantity`)) || 0;
                                          setValue(`items.${index}.pieceQuantity`, Math.max(0, currentVal - 1));
                                        }}><Minus className="h-4 w-4" /></Button>
                                      <Input type="number" min="0" className="h-10 text-center font-bold px-1 w-16" {...form.register(`items.${index}.pieceQuantity`)} />
                                      <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0"
                                        onClick={() => {
                                          const currentVal = Number(getValues(`items.${index}.pieceQuantity`)) || 0;
                                          setValue(`items.${index}.pieceQuantity`, currentVal + 1);
                                        }}><Plus className="h-4 w-4" /></Button>
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                                  </TableCell>
                                </TableRow>
                              ))
                            )
                          }</TableBody>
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
        <CardContent>
          <p className="text-muted-foreground">History of company invoices will be shown here.</p>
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
    </>
  );
}
