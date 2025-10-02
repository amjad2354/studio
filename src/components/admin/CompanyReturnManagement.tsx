
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, where, doc, runTransaction, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Company, Product, Store, CompanyReturn, CompanyReturnItem } from '@/types';
import { Loader2, PlusCircle, Trash2, Building, Package, Landmark, Search, RefreshCw } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

const returnItemSchema = z.object({
  productId: z.string().min(1, "Product is required."),
  productName: z.string(),
  boxQuantity: z.coerce.number().int().min(1, "At least one box must be returned.").default(0),
  purchasePrice: z.coerce.number().default(0),
  stockType: z.enum(['Damage', 'Expire', 'Fresh'], { required_error: "Stock type is required."}),
});

const companyReturnSchema = z.object({
  companyId: z.string().min(1, "Company is required."),
  storeId: z.string().min(1, "Store is required."),
  items: z.array(returnItemSchema).min(1, "At least one item is required."),
});

type CompanyReturnFormValues = z.infer<typeof companyReturnSchema>;

export default function CompanyReturnManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [manualTotalReturnValue, setManualTotalReturnValue] = useState(0);

  const form = useForm<CompanyReturnFormValues>({
    resolver: zodResolver(companyReturnSchema),
    defaultValues: {
      companyId: "",
      storeId: "",
      items: [],
    },
  });
  const { control, watch, setValue, getValues, handleSubmit, formState: { errors } } = form;
  const { fields, append, remove, update } = useFieldArray({ control, name: "items" });
  
  const watchedCompanyId = watch('companyId');
  const watchedItems = watch('items');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [companiesSnap, productsSnap, storesSnap] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'stores')),
      ]);
      setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
      setProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
      setStores(storesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Store)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const availableProducts = useMemo(() => {
    return products.filter(p => p.companyId === watchedCompanyId);
  }, [products, watchedCompanyId]);

  const filteredModalProducts = useMemo(() => {
    return availableProducts.filter(p =>
      p.name.toLowerCase().includes(productSearchTerm.toLowerCase()) ||
      (p.sku || '').toLowerCase().includes(productSearchTerm.toLowerCase())
    );
  }, [availableProducts, productSearchTerm]);
  
  const calculateTotalValue = useCallback((items: any[]) => {
      return items.reduce((acc, item) => {
          const product = products.find(p => p.id === item.productId);
          if (!product) return acc;
          const totalBoxes = Number(item.boxQuantity) || 0;
          return acc + (totalBoxes * (product.purchasePrice || 0));
      }, 0);
  }, [products]);
  
  const totalReturnValue = useMemo(() => {
    return calculateTotalValue(watchedItems);
  }, [watchedItems, calculateTotalValue]);

  useEffect(() => {
      setManualTotalReturnValue(totalReturnValue);
  }, [totalReturnValue]);
  
  const handleRefreshTotal = () => {
      const currentItems = getValues('items');
      const refreshedTotal = calculateTotalValue(currentItems);
      setManualTotalReturnValue(refreshedTotal);
      toast({ title: "Total Refreshed", description: "The total return value has been recalculated." });
  };
  
  const handleSelectProduct = (product: Product) => {
    if (getValues('items').some(item => item.productId === product.id)) {
      toast({ title: "Product already added.", variant: "destructive" });
      return;
    }
    append({ 
        productId: product.id, 
        productName: product.name, 
        boxQuantity: 1,
        purchasePrice: product.purchasePrice || 0,
        stockType: 'Fresh',
    });
    setIsDialogOpen(false);
  };

  const onSubmit = async (data: CompanyReturnFormValues) => {
    const finalTotalReturnValue = calculateTotalValue(data.items);
    if (finalTotalReturnValue <= 0) {
      toast({ title: "No return value", description: "Total must be greater than zero.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
        await runTransaction(db, async (transaction) => {
            const companyRef = doc(db, "companies", data.companyId);
            const companyDoc = await transaction.get(companyRef);
            
            const company = companies.find(c => c.id === data.companyId);
            const store = stores.find(s => s.id === data.storeId);
            if (!company || !store) throw new Error("Company or store not found.");

            for (const item of data.items) {
                const productRef = doc(db, "products", item.productId);
                const productDoc = await transaction.get(productRef);
                if (!productDoc.exists()) throw new Error(`Product ${item.productName} not found.`);
                const productData = productDoc.data() as Product;

                const boxesToReturn = item.boxQuantity;
                if (boxesToReturn > productData.currentStock) {
                    throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} boxes.`);
                }
                transaction.update(productRef, { currentStock: productData.currentStock - boxesToReturn });
            }
            
            const returnDocRef = doc(collection(db, "companyReturns"));
            const newReturn: Omit<CompanyReturn, 'id'> = {
                returnId: `CRTN-${returnDocRef.id.slice(0, 6).toUpperCase()}`,
                date: new Date().toISOString(),
                companyId: data.companyId,
                companyName: company.name,
                storeId: data.storeId,
                storeName: store.name,
                items: data.items.map(i => {
                    const product = products.find(p=>p.id===i.productId);
                    return {
                        ...i, 
                        cartonQuantity: product ? Math.floor(i.boxQuantity / (product.boxesPerCarton || 1)) : 0,
                        totalBoxes: i.boxQuantity,
                        stockType: i.stockType,
                    }
                }),
                totalReturnValue: finalTotalReturnValue,
                recordedById: currentUser!.uid,
                recordedByName: currentUser!.displayName || 'Admin',
            };
            transaction.set(returnDocRef, newReturn);
        });

        toast({ title: "Success", description: `Return processed. Rs. ${finalTotalReturnValue.toFixed(2)} should be debited from the company's ledger.` });
        form.reset();
    } catch (error: any) {
        toast({ title: "Transaction Failed", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  if (isLoading) {
    return <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
  }

  return (
    <>
      <form onSubmit={handleSubmit(onSubmit)}>
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl font-headline flex items-center"><Building className="mr-2 h-5 w-5 text-primary" /> Returns to Company</CardTitle>
            <CardDescription>Process returns of products from your inventory back to the supplier company.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Controller name="companyId" control={control} render={({ field }) => (
                <Select onValueChange={(value) => { field.onChange(value); setValue("items", []); }} value={field.value}>
                  <SelectTrigger><Building className="mr-2 h-4 w-4" /><SelectValue placeholder="Select Company" /></SelectTrigger>
                  <SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              )} />
              <Controller name="storeId" control={control} render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger><Landmark className="mr-2 h-4 w-4" /><SelectValue placeholder="Return from Store" /></SelectTrigger>
                  <SelectContent>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              )} />
            </div>
             {errors.companyId && <p className="text-sm text-destructive">{errors.companyId.message}</p>}
             {errors.storeId && <p className="text-sm text-destructive">{errors.storeId.message}</p>}

            <Card className="border-dashed">
              <CardHeader className="flex flex-row justify-between items-center">
                <CardTitle className="text-lg">Items to Return</CardTitle>
                <Button type="button" size="sm" onClick={() => setIsDialogOpen(true)} disabled={!watchedCompanyId}><PlusCircle className="mr-2 h-4 w-4"/>Add Product</Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Stock</TableHead><TableHead>Boxes to Return</TableHead><TableHead>Stock Type</TableHead><TableHead className="text-right">Return Value</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {fields.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center h-24">No products added for return.</TableCell></TableRow>
                    ) : (
                      fields.map((field, index) => {
                        const product = products.find(p => p.id === field.productId);
                        const boxQty = Number(watchedItems[index]?.boxQuantity) || 0;
                        const returnValue = boxQty * (field.purchasePrice || 0);
                        return (
                          <TableRow key={field.id}>
                            <TableCell>{field.productName}</TableCell>
                            <TableCell>{product?.currentStock || 0} Boxes</TableCell>
                            <TableCell>
                              <Input 
                                type="number" 
                                {...form.register(`items.${index}.boxQuantity`)}
                              />
                            </TableCell>
                            <TableCell>
                                <Controller
                                    name={`items.${index}.stockType`}
                                    control={control}
                                    render={({ field }) => (
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Fresh">Fresh</SelectItem>
                                                <SelectItem value="Damage">Damage</SelectItem>
                                                <SelectItem value="Expire">Expire</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    )}
                                />
                            </TableCell>
                            <TableCell className="text-right font-semibold">Rs. {returnValue.toFixed(2)}</TableCell>
                            <TableCell><Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
                 {errors.items && <p className="text-sm text-destructive mt-2">{errors.items.message || errors.items.root?.message}</p>}
              </CardContent>
            </Card>
          </CardContent>
          <CardFooter className="flex justify-between items-center">
             <div className="text-lg font-bold flex items-center gap-2">
                Total Return Value:
                <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={handleRefreshTotal}><RefreshCw className="h-4 w-4" /></Button>
                <span className="text-destructive">Rs. {manualTotalReturnValue.toFixed(2)}</span>
            </div>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin mr-2"/> : null} Process Return
            </Button>
          </CardFooter>
        </Card>
      </form>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader><DialogTitle>Select Product to Return</DialogTitle></DialogHeader>
          <div className="p-4 border-y"><Input placeholder="Search products..." value={productSearchTerm} onChange={e => setProductSearchTerm(e.target.value)} leftIcon={Search} /></div>
          <ScrollArea className="h-[60vh]">
            <Table>
              <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Stock</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
              <TableBody>
                {filteredModalProducts.map(p => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name} <span className="text-muted-foreground text-xs">({p.sku})</span></TableCell>
                    <TableCell>{p.currentStock} Boxes</TableCell>
                    <TableCell><Button size="sm" onClick={() => handleSelectProduct(p)} disabled={p.currentStock <= 0}>Select</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
