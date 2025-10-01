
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, where, doc, addDoc, orderBy, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Company, Product, PurchaseOrder } from '@/types';
import { Loader2, ShoppingCart, Building2, PackageSearch, PlusCircle, Download, Edit } from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format } from 'date-fns';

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

export default function PurchaseOrderManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [viewingPo, setViewingPo] = useState<PurchaseOrder | null>(null);
  const [isViewPoDialogOpen, setIsViewPoDialogOpen] = useState(false);

  const form = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: {
      companyId: "",
      items: [],
    },
  });

  const { control, watch, setValue, getValues, handleSubmit, formState: { errors }, reset } = form;
  const { fields, replace } = useFieldArray({ control, name: "items" });

  const watchedCompanyId = watch('companyId');
  const watchedItems = watch('items');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [companiesSnap, productsSnap, poSnap] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'products')),
        getDocs(query(collection(db, 'purchaseOrders'), orderBy('date', 'desc'))),
      ]);
      setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
      setProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
      setPurchaseOrders(poSnap.docs.map(d => ({ id: d.id, ...d.data() } as PurchaseOrder)));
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
        toast({ title: "No items selected", description: "Please select products and specify quantities.", variant: 'destructive'});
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
        const newPoId = `PO-${poRef.id.slice(0, 8).toUpperCase()}`;
        const purchaseOrderData: PurchaseOrder = {
            id: poRef.id,
            poId: newPoId,
            companyId: data.companyId,
            companyName: company.name,
            date: new Date().toISOString(),
            items: selectedItems,
            totalCartons: totals.totalCartons,
            totalAmount: totals.totalPrice,
            status: 'pending',
            createdBy: currentUser.uid,
            createdByName: currentUser.displayName || 'Admin',
        };
        await setDoc(poRef, purchaseOrderData);
        toast({ title: "Success!", description: `Purchase Order ${newPoId} created.` });
        
        setIsCreateDialogOpen(false);
        setViewingPo(purchaseOrderData);
        setIsViewPoDialogOpen(true);
        fetchData();
        reset();
    } catch (error: any) {
        toast({ title: 'Error', description: 'Failed to create purchase order.', variant: 'destructive'});
    }
    setIsSubmitting(false);
  };
  
  const handleDownloadPdf = (po: PurchaseOrder | null) => {
    if (!po) return;
    const doc = new jsPDF();
    addReportHeader(doc, `Purchase Order: #${po.poId}`);

    doc.setFontSize(10);
    doc.text(`Company: ${po.companyName}`, 14, 40);
    doc.text(`Date: ${format(new Date(po.date), 'PPP')}`, 14, 45);

    (doc as any).autoTable({
        head: [['S.No', 'Product', 'Qty (Cartons)', 'Price/Carton', 'Net Price']],
        body: po.items.map((item, index) => [
            index + 1,
            item.productName,
            item.quantityRequiredCartons,
            `Rs. ${item.purchasePricePerCarton.toFixed(2)}`,
            `Rs. ${item.netPrice.toFixed(2)}`,
        ]),
        foot: [[
            { content: 'Grand Total', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: po.totalCartons, styles: { fontStyle: 'bold', halign: 'center' } },
            { content: '' },
            { content: `Rs. ${po.totalAmount.toFixed(2)}`, styles: { fontStyle: 'bold' } }
        ]],
        startY: 55,
        headStyles: getHeadStyles(),
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] }
    });
    
    addReportFooter(doc);
    doc.save(`PurchaseOrder_${po.poId}.pdf`);
  };

  const handleEditPo = (po: PurchaseOrder | null) => {
    if (!po) return;
    reset({ companyId: po.companyId, items: [] });
    setIsViewPoDialogOpen(false);
    setIsCreateDialogOpen(true);
  };
  
  return (
    <>
      <Card className="shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xl font-headline flex items-center"><ShoppingCart className="mr-2 h-5 w-5 text-primary" /> Purchase Orders</CardTitle>
            <CardDescription>Create and manage purchase orders for your suppliers.</CardDescription>
          </div>
           <Button onClick={() => setIsCreateDialogOpen(true)}><PlusCircle className="mr-2 h-5 w-5" /> Create New PO</Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>PO ID</TableHead><TableHead>Date</TableHead><TableHead>Company</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Total Amount</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center"><Loader2 className="animate-spin" /></TableCell></TableRow>
              ) : purchaseOrders.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center h-24">No purchase orders found.</TableCell></TableRow>
              ) : (
                purchaseOrders.map(po => (
                  <TableRow key={po.id}>
                    <TableCell className="font-mono">{po.poId}</TableCell>
                    <TableCell>{format(new Date(po.date), 'PP')}</TableCell>
                    <TableCell>{po.companyName}</TableCell>
                    <TableCell><span className="capitalize px-2 py-1 text-xs rounded-full bg-yellow-100 text-yellow-800">{po.status}</span></TableCell>
                    <TableCell className="text-right font-semibold">Rs. {po.totalAmount.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                       <Button variant="outline" size="sm" onClick={() => { setViewingPo(po); setIsViewPoDialogOpen(true); }}>View Details</Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader><DialogTitle>Create Purchase Order</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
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
                    <TableHeader><TableRow><TableHead className="w-12"><Checkbox checked={fields.length > 0 && fields.every(f => f.isSelected)} onCheckedChange={(checked) => {fields.forEach((_, index) => handleItemUpdate(index, getValues(`items.${index}.quantityRequiredCartons`), !!checked))}}/></TableHead><TableHead>Product</TableHead><TableHead className="text-right">PP/Box</TableHead><TableHead className="text-right">Boxes/Carton</TableHead><TableHead className="text-right">PP/Carton</TableHead><TableHead className="w-48 text-center">Qty (Cartons)</TableHead><TableHead className="text-right">Net Price</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {fields.length === 0 ? (<TableRow><TableCell colSpan={7} className="h-48 text-center text-muted-foreground"><PackageSearch className="mx-auto h-10 w-10 mb-2"/>Select a company.</TableCell></TableRow>) : fields.map((field, index) => (
                        <TableRow key={field.id}><TableCell><Controller name={`items.${index}.isSelected`} control={control} render={({ field }) => (<Checkbox checked={field.value} onCheckedChange={(checked) => handleItemUpdate(index, getValues(`items.${index}.quantityRequiredCartons`), !!checked)} />)} /></TableCell><TableCell className="font-medium">{field.productName}</TableCell><TableCell className="text-right">Rs. {field.purchasePricePerBox.toFixed(2)}</TableCell><TableCell className="text-right">{field.boxesPerCarton}</TableCell><TableCell className="text-right font-semibold">Rs. {field.purchasePricePerCarton.toFixed(2)}</TableCell><TableCell><Controller name={`items.${index}.quantityRequiredCartons`} control={control} render={({ field: controllerField }) => (<Input type="number" className="text-center" value={controllerField.value} onChange={(e) => { const qty = parseInt(e.target.value, 10) || 0; handleItemUpdate(index, qty, true); }} /> )}/></TableCell><TableCell className="text-right font-bold">Rs. {watchedItems[index].netPrice.toFixed(2)}</TableCell></TableRow>
                        ))}
                    </TableBody>
                    {fields.length > 0 && (<TableFooter><TableRow className="bg-muted font-bold"><TableCell colSpan={5} className="text-right">Total</TableCell><TableCell className="text-center">{totals.totalCartons}</TableCell><TableCell className="text-right">Rs. {totals.totalPrice.toFixed(2)}</TableCell></TableRow></TableFooter>)}
                    </Table>
                </div>
            </div>
            <DialogFooter>
                <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
                <Button type="submit" disabled={isSubmitting || totals.totalCartons === 0}>{isSubmitting && <Loader2 className="animate-spin mr-2" />} Create Purchase Order</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isViewPoDialogOpen} onOpenChange={setIsViewPoDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
                <DialogTitle>Purchase Order Details</DialogTitle>
                {viewingPo && <DialogDescription>PO ID: {viewingPo.poId} | To: {viewingPo.companyName}</DialogDescription>}
            </DialogHeader>
            {viewingPo && (
                <div className="space-y-4">
                    <Table>
                        <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-center">Qty (Cartons)</TableHead><TableHead className="text-right">Net Price</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {viewingPo.items.map(item => (
                                <TableRow key={item.productId}><TableCell>{item.productName}</TableCell><TableCell className="text-center">{item.quantityRequiredCartons}</TableCell><TableCell className="text-right">Rs. {item.netPrice.toFixed(2)}</TableCell></TableRow>
                            ))}
                        </TableBody>
                        <TableFooter>
                            <TableRow className="font-bold">
                                <TableCell className="text-right">Grand Total</TableCell>
                                <TableCell className="text-center">{viewingPo.totalCartons}</TableCell>
                                <TableCell className="text-right">Rs. {viewingPo.totalAmount.toFixed(2)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                </div>
            )}
            <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => handleDownloadPdf(viewingPo)}><Download className="mr-2"/> Download PDF</Button>
                <Button onClick={() => handleEditPo(viewingPo)}><Edit className="mr-2"/> Edit</Button>
                <DialogClose asChild><Button type="button">Close</Button></DialogClose>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
