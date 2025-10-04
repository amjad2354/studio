
"use client";
import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Loader2, ShoppingCart, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, doc, addDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { PurchaseOrder, PurchaseOrderItem } from '@/types';

interface ProductToOrder {
    productId: string;
    productName: string;
    purchasePricePerCarton: number;
    quantityToOrder: number;
}

interface PurchaseOrderRequestDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  companyId: string;
  companyName: string;
  productsToOrder: ProductToOrder[];
  onPoCreated: () => void;
}

export default function PurchaseOrderRequestDialog({
  isOpen,
  onOpenChange,
  companyId,
  companyName,
  productsToOrder,
  onPoCreated
}: PurchaseOrderRequestDialogProps) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [items, setItems] = useState<ProductToOrder[]>([]);

  useEffect(() => {
    if (isOpen) {
      setItems(JSON.parse(JSON.stringify(productsToOrder))); // Deep copy to allow local edits
    }
  }, [isOpen, productsToOrder]);
  
  const handleQuantityChange = (productId: string, newQuantity: number) => {
    setItems(currentItems => currentItems.map(item => 
      item.productId === productId ? { ...item, quantityToOrder: newQuantity } : item
    ));
  };
  
  const handleRemoveItem = (productId: string) => {
      setItems(currentItems => currentItems.filter(item => item.productId !== productId));
  };

  const totals = React.useMemo(() => 
    items.reduce((acc, item) => {
      acc.totalQty += item.quantityToOrder;
      acc.totalValue += item.quantityToOrder * item.purchasePricePerCarton;
      return acc;
    }, { totalQty: 0, totalValue: 0 }),
    [items]
  );
  
  const handleSubmitPoRequest = async () => {
    if (!currentUser || !companyId || items.length === 0) return;
    setIsSubmitting(true);
    try {
        const poRef = doc(collection(db, 'purchaseOrders'));
        const newPoId = `PO-${poRef.id.slice(0, 8).toUpperCase()}`;

        const poItems: PurchaseOrderItem[] = items.map(item => ({
            productId: item.productId,
            productName: item.productName,
            purchasePricePerBox: 0, // This can be enriched later if needed
            boxesPerCarton: 0, // This can be enriched later if needed
            purchasePricePerCarton: item.purchasePricePerCarton,
            quantityRequiredCartons: item.quantityToOrder,
            netPrice: item.quantityToOrder * item.purchasePricePerCarton,
            isSelected: true,
        }));
        
        const purchaseOrderData: PurchaseOrder = {
            id: poRef.id,
            poId: newPoId,
            companyId: companyId,
            companyName: companyName,
            date: new Date().toISOString(),
            items: poItems,
            totalCartons: totals.totalQty,
            totalAmount: totals.totalValue,
            status: 'pending',
            createdBy: currentUser.uid,
            createdByName: currentUser.displayName || 'Admin',
        };
        await setDoc(poRef, purchaseOrderData);
        toast({ title: "Success!", description: `Purchase Order ${newPoId} created and is now pending.` });
        onPoCreated();
        onOpenChange(false);
    } catch (error) {
        toast({ title: "Error", description: "Failed to create Purchase Order Request.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Purchase Order Request</DialogTitle>
          <DialogDescription>Review and finalize the items for the PO for {companyName}.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="w-40 text-right">Qty (Cartons)</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="w-12">Action</TableHead></TableRow></TableHeader>
            <TableBody>
              {items.map(item => (
                <TableRow key={item.productId}>
                  <TableCell>{item.productName}</TableCell>
                  <TableCell className="text-right">
                    <Input 
                        type="number" 
                        value={item.quantityToOrder} 
                        onChange={(e) => handleQuantityChange(item.productId, parseInt(e.target.value, 10) || 0)}
                        className="h-8 text-center"
                    />
                  </TableCell>
                  <TableCell className="text-right">Rs. {(item.quantityToOrder * item.purchasePricePerCarton).toFixed(2)}</TableCell>
                  <TableCell>
                      <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => handleRemoveItem(item.productId)}><Trash2 className="h-4 w-4"/></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
                <TableRow className="font-bold text-lg bg-muted">
                    <TableCell>Total</TableCell>
                    <TableCell className="text-right">{totals.totalQty}</TableCell>
                    <TableCell className="text-right" colSpan={2}>Rs. {totals.totalValue.toFixed(2)}</TableCell>
                </TableRow>
            </TableFooter>
          </Table>
        </div>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
          <Button onClick={handleSubmitPoRequest} disabled={isSubmitting || items.length === 0}>
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <ShoppingCart className="mr-2 h-4 w-4" />}
            Submit Purchase Request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
