
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, where, doc, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Company, Product } from '@/types';
import { Loader2, ShoppingCart, Building2, PackageSearch } from 'lucide-react';

const purchaseOrderItemSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  purchasePricePerBox: z.number(),
  boxesPerCarton: z.number(),
  purchasePricePerCarton: z.number(),
  quantityRequiredCartons: z.coerce.number().int().min(0).default(0),
  netPrice: z.number(),
  isSelected: z.boolean().default(false),
});

const purchaseOrderSchema = z.object({
  companyId: z.string().min(1, "Please select a company."),
  items: z.array(purchaseOrderItemSchema),
});

type PurchaseOrderFormValues = z.infer<typeof purchaseOrderSchema>;
type PurchaseOrderItemFormValues = z.infer<typeof purchaseOrderItemSchema>;

export default function PurchaseOrderManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: {
      companyId: "",
      items: [],
    },
  });

  const { control, watch, setValue, getValues, handleSubmit, formState: { errors } } = form;
  const { fields, replace } = useFieldArray({ control, name: "items" });

  const watchedCompanyId = watch('companyId');
  const watchedItems = watch('items');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [companiesSnap, productsSnap] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'products')),
      ]);
      setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
      setProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (watchedCompanyId) {
      const companyProducts = products
        .filter(p => p.companyId === watchedCompanyId)
        .map(p => ({
          productId: p.id,
          productName: p.name,
          purchasePricePerBox: p.purchasePrice || 0,
          boxesPerCarton: p.boxesPerCarton || 0,
          purchasePricePerCarton: p.purchasePricePerCarton || 0,
          quantityRequiredCartons: 0,
          netPrice: 0,
          isSelected: false,
        }));
      replace(companyProducts);
    } else {
      replace([]);
    }
  }, [watchedCompanyId, products, replace]);
  
  const handleItemUpdate = (index: number, quantity: number, isSelected?: boolean) => {
    const item = getValues(`items.${index}`);
    const newIsSelected = isSelected === undefined ? item.isSelected : isSelected;
    
    if (!newIsSelected) {
        setValue(`items.${index}.quantityRequiredCartons`, 0);
        setValue(`items.${index}.netPrice`, 0);
        setValue(`items.${index}.isSelected`, false);
    } else {
        const netPrice = quantity * item.purchasePricePerCarton;
        setValue(`items.${index}.quantityRequiredCartons`, quantity);
        setValue(`items.${index}.netPrice`, netPrice);
        setValue(`items.${index}.isSelected`, true);
    }
    // Trigger a re-render to update totals
    setValue('items', [...getValues('items')]);
  };

  const totals = useMemo(() => {
    return watchedItems.reduce((acc, item) => {
      if (item.isSelected) {
        acc.totalCartons += item.quantityRequiredCartons;
        acc.totalPrice += item.netPrice;
      }
      return acc;
    }, { totalCartons: 0, totalPrice: 0 });
  }, [watchedItems]);

  const onSubmit = async (data: PurchaseOrderFormValues) => {
    const selectedItems = data.items.filter(item => item.isSelected && item.quantityRequiredCartons > 0);
    if (selectedItems.length === 0) {
        toast({ title: "No items selected", description: "Please select products and specify quantities to create a purchase order.", variant: 'destructive'});
        return;
    }

    setIsSubmitting(true);
    const company = companies.find(c => c.id === data.companyId);
    if (!currentUser || !company) {
        toast({ title: 'Error', description: 'User or company not found.', variant: 'destructive'});
        setIsSubmitting(false);
        return;
    }

    try {
        const poRef = doc(collection(db, 'purchaseOrders'));
        const purchaseOrderData = {
            poId: `PO-${poRef.id.slice(0, 8).toUpperCase()}`,
            companyId: data.companyId,
            companyName: company.name,
            date: new Date().toISOString(),
            items: selectedItems,
            totalCartons: totals.totalCartons,
            totalAmount: totals.totalPrice,
            status: 'pending',
            createdBy: currentUser.uid,
            createdByName: currentUser.displayName,
        };
        await addDoc(collection(db, "purchaseOrders"), purchaseOrderData);
        toast({ title: "Success!", description: "Purchase Order has been created successfully." });
        form.reset({ companyId: "", items: []});
    } catch (error: any) {
        toast({ title: 'Error', description: 'Failed to create purchase order.', variant: 'destructive'});
    }
    setIsSubmitting(false);
  };
  
  if (isLoading) {
    return <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-xl font-headline flex items-center"><ShoppingCart className="mr-2 h-5 w-5 text-primary" /> Create Purchase Order</CardTitle>
          <CardDescription>Select a company to load their products and create a purchase order.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="max-w-md">
            <Label htmlFor="companyId">Supplier Company</Label>
            <Controller name="companyId" control={control} render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger id="companyId"><Building2 className="mr-2 h-4 w-4" /><SelectValue placeholder="Select Company..." /></SelectTrigger>
                  <SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
            )} />
            {errors.companyId && <p className="text-destructive text-sm mt-1">{errors.companyId.message}</p>}
          </div>

          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                     <Checkbox
                        checked={fields.length > 0 && fields.every(f => f.isSelected)}
                        onCheckedChange={(checked) => {
                            fields.forEach((_, index) => handleItemUpdate(index, getValues(`items.${index}.quantityRequiredCartons`), !!checked))
                        }}
                     />
                  </TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Purchase Price/Box</TableHead>
                  <TableHead className="text-right">Boxes/Carton</TableHead>
                  <TableHead className="text-right">Purchase Price/Carton</TableHead>
                  <TableHead className="w-48 text-center">Qty Required (Cartons)</TableHead>
                  <TableHead className="text-right">Net Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-48 text-center text-muted-foreground"><PackageSearch className="mx-auto h-10 w-10 mb-2"/>No products to display. Please select a company.</TableCell></TableRow>
                ) : fields.map((field, index) => (
                  <TableRow key={field.id}>
                    <TableCell>
                        <Controller name={`items.${index}.isSelected`} control={control} render={({ field }) => (
                           <Checkbox checked={field.value} onCheckedChange={(checked) => handleItemUpdate(index, getValues(`items.${index}.quantityRequiredCartons`), !!checked)} />
                        )} />
                    </TableCell>
                    <TableCell className="font-medium">{field.productName}</TableCell>
                    <TableCell className="text-right">Rs. {field.purchasePricePerBox.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{field.boxesPerCarton}</TableCell>
                    <TableCell className="text-right font-semibold">Rs. {field.purchasePricePerCarton.toFixed(2)}</TableCell>
                    <TableCell>
                        <Controller
                            name={`items.${index}.quantityRequiredCartons`}
                            control={control}
                            render={({ field: controllerField }) => (
                                <Input 
                                    type="number"
                                    className="text-center"
                                    value={controllerField.value}
                                    onChange={(e) => {
                                        const qty = parseInt(e.target.value, 10) || 0;
                                        handleItemUpdate(index, qty, true);
                                    }}
                                />
                            )}
                        />
                    </TableCell>
                    <TableCell className="text-right font-bold">Rs. {watchedItems[index].netPrice.toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
               {fields.length > 0 && (
                 <TableFooter>
                    <TableRow className="bg-muted font-bold">
                        <TableCell colSpan={5} className="text-right">Total</TableCell>
                        <TableCell className="text-center">{totals.totalCartons}</TableCell>
                        <TableCell className="text-right">Rs. {totals.totalPrice.toFixed(2)}</TableCell>
                    </TableRow>
                 </TableFooter>
               )}
            </Table>
          </div>
        </CardContent>
        <CardFooter className="flex justify-end">
          <Button type="submit" disabled={isSubmitting || totals.totalCartons === 0}>
            {isSubmitting && <Loader2 className="animate-spin mr-2" />} Create Purchase Order
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
