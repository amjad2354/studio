
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { collection, getDocs, query, where, runTransaction, doc } from 'firebase/firestore';
import { endOfDay, startOfDay, isWithinInterval } from 'date-fns';
import { db } from '@/lib/firebase';
import type { DeliveryMan, DeliveryManAssignment, Order, ReturnedItem, Product, SubDistributor } from '@/types';
import { Loader2, UserSquare, ArrowLeftRight, ShoppingBag, GitCommitVertical } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

type ReturnData = Record<string, Record<string, number>>; // { [orderId]: { [productId]: quantity } }

export default function ReturnManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [deliveryMen, setDeliveryMen] = useState<DeliveryMan[]>([]);
  const [selectedDeliveryManId, setSelectedDeliveryManId] = useState<string>('');
  const [assignments, setAssignments] = useState<DeliveryManAssignment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dialog state
  const [isReturnDialogOpen, setIsReturnDialogOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<DeliveryManAssignment | null>(null);
  const [ordersForAssignment, setOrdersForAssignment] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnData>({});

  const fetchInitialData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [deliveryMenSnap, productsSnap] = await Promise.all([
        getDocs(collection(db, 'deliveryMen')),
        getDocs(collection(db, 'products')),
      ]);
      setDeliveryMen(deliveryMenSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DeliveryMan)));
      setProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useEffect(() => {
    if (!selectedDeliveryManId || !currentUser) {
      setAssignments([]);
      return;
    }
    const fetchAssignments = async () => {
      setIsLoading(true);
      try {
        const q = query(
          collection(db, 'deliveryManAssignments'),
          where('deliveryManId', '==', selectedDeliveryManId)
        );
        const assignmentsSnap = await getDocs(q);
        const fetchedAssignments = assignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DeliveryManAssignment));
        
        fetchedAssignments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        
        setAssignments(fetchedAssignments);
      } catch (error) {
        console.error("Error fetching assignments:", error);
        toast({ title: 'Error', description: 'Could not fetch delivery man assignments.', variant: 'destructive' });
      }
      setIsLoading(false);
    };
    fetchAssignments();
  }, [selectedDeliveryManId, toast, currentUser]);

  const handleOpenReturnDialog = async (assignment: DeliveryManAssignment) => {
    setSelectedAssignment(assignment);
    setIsLoading(true);
    setIsReturnDialogOpen(true);
    setReturns({});

    try {
      const assignmentStartUTC = startOfDay(new Date(assignment.date));
      const assignmentEndUTC = endOfDay(new Date(assignment.date));

      const ordersQuery = query(
        collection(db, 'orders'),
        where('tsoId', 'in', assignment.assignedTsoIds)
      );
      const ordersSnap = await getDocs(ordersQuery);
      
      const filteredOrders = ordersSnap.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Order))
        .filter(order => {
            const orderDateUTC = new Date(order.date);
            return isWithinInterval(orderDateUTC, {start: assignmentStartUTC, end: assignmentEndUTC});
        });

      setOrdersForAssignment(filteredOrders);
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch orders for this assignment.', variant: 'destructive' });
      setIsReturnDialogOpen(false);
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleReturnQuantityChange = (orderId: string, productId: string, value: string) => {
    const quantity = parseInt(value, 10) || 0;
    setReturns(prev => ({
        ...prev,
        [orderId]: {
            ...prev[orderId],
            [productId]: quantity,
        },
    }));
  };

  const calculateMaxReturnable = (orderItem: Order['items'][0], order: Order) => {
    const previouslyReturned = order.returnedItems?.find(ri => ri.productId === orderItem.productId)?.returnedQuantity || 0;
    const totalOrdered = orderItem.totalBoxes || 0;
    return totalOrdered - previouslyReturned;
  };
  
  const handleSubmitReturns = async () => {
    if (!currentUser || !selectedAssignment || totalReturnValue <= 0) {
      toast({ title: 'No Returns', description: 'Please enter a quantity for at least one item to return.', variant: 'default' });
      return;
    }
    
    setIsSubmitting(true);

    try {
      await runTransaction(db, async (transaction) => {
        const docsToRead = {
          products: new Map<string, any>(),
          sds: new Map<string, any>(),
          orders: new Map<string, any>(),
        };

        for (const order of ordersForAssignment) {
          const orderReturns = returns[order.id] || {};
          if (Object.keys(orderReturns).some(productId => orderReturns[productId] > 0)) {
            docsToRead.orders.set(order.id, doc(db, 'orders', order.id));
            docsToRead.sds.set(order.sdId, doc(db, 'sds', order.sdId));
            for (const productId of Object.keys(orderReturns)) {
              if (orderReturns[productId] > 0) {
                docsToRead.products.set(productId, doc(db, 'products', productId));
              }
            }
          }
        }

        const productRefs = Array.from(docsToRead.products.values());
        const sdRefs = Array.from(docsToRead.sds.values());
        const orderRefs = Array.from(docsToRead.orders.values());

        const readProductSnaps = productRefs.length > 0 ? await Promise.all(productRefs.map(ref => transaction.get(ref))) : [];
        const readSdSnaps = sdRefs.length > 0 ? await Promise.all(sdRefs.map(ref => transaction.get(ref))) : [];
        const readOrderSnaps = orderRefs.length > 0 ? await Promise.all(orderRefs.map(ref => transaction.get(ref))) : [];
        
        const readProducts = new Map(Array.from(docsToRead.products.keys()).map((id, i) => [id, readProductSnaps[i]]));
        const readSds = new Map(Array.from(docsToRead.sds.keys()).map((id, i) => [id, readSdSnaps[i]]));
        const readOrders = new Map(Array.from(docsToRead.orders.keys()).map((id, i) => [id, readOrderSnaps[i]]));

        for (const order of ordersForAssignment) {
          const orderReturns = returns[order.id] || {};
          if (!Object.keys(orderReturns).some(productId => orderReturns[productId] > 0)) continue;

          const orderRef = docsToRead.orders.get(order.id);
          const originalOrderSnap = readOrders.get(order.id);
          if (!originalOrderSnap?.exists()) throw new Error(`Order ${order.id} not found.`);
          const originalOrderData = originalOrderSnap.data() as Order;

          const sdRef = docsToRead.sds.get(order.sdId);
          const sdDoc = readSds.get(order.sdId);

          if (!sdDoc || !sdDoc.exists()) throw new Error(`SD ${order.sdId} not found.`);
          const sdData = sdDoc.data() as SubDistributor;
          
          let totalReturnValueForOrder = 0;
          const newReturnedItemsForOrder: ReturnedItem[] = [...(originalOrderData.returnedItems || [])];

          for (const [productId, returnedQuantity] of Object.entries(orderReturns)) {
            if (returnedQuantity <= 0) continue;

            const productDoc = readProducts.get(productId);
            if (!productDoc || !productDoc.exists()) throw new Error(`Product ${productId} not found.`);
            const productData = productDoc.data() as Product;

            const originalOrderItem = originalOrderData.items.find(i => i.productId === productId);
            if (!originalOrderItem) throw new Error(`Product ${productId} not in order ${originalOrderData.orderId}.`);
            
            const maxReturnable = calculateMaxReturnable(originalOrderItem, originalOrderData);
            if (returnedQuantity > maxReturnable) {
              throw new Error(`Cannot return ${returnedQuantity} of ${productData.name}. Max is ${maxReturnable}.`);
            }

            const newStock = (productData.currentStock || 0) + returnedQuantity;
            transaction.update(docsToRead.products.get(productId), { currentStock: newStock });

            if (!originalOrderItem.totalBoxes || originalOrderItem.totalBoxes === 0) {
              throw new Error(`Original order item for ${productData.name} has zero boxes. Cannot calculate return price.`);
            }
            const unitPrice = originalOrderItem.netAmount / originalOrderItem.totalBoxes;

            if (isNaN(unitPrice)) {
                throw new Error(`Net price for product ${productData.name} could not be calculated.`);
            }

            const returnValue = unitPrice * returnedQuantity;
            totalReturnValueForOrder += returnValue;

            const existingReturnIndex = newReturnedItemsForOrder.findIndex(ri => ri.productId === productId);
            if (existingReturnIndex > -1) {
              newReturnedItemsForOrder[existingReturnIndex].returnedQuantity += returnedQuantity;
            } else {
              newReturnedItemsForOrder.push({ productId, returnedQuantity, unitPrice });
            }
          }

          if (totalReturnValueForOrder > 0) {
            const newOutstandingAmount = (sdData.outstandingAmount || 0) - totalReturnValueForOrder;
            transaction.update(sdRef, { outstandingAmount: newOutstandingAmount });
            transaction.update(orderRef, { returnedItems: newReturnedItemsForOrder });
          }
        }
      });

      toast({ title: 'Success', description: 'Returns processed successfully. Stock and SD balances are updated.' });
      setIsReturnDialogOpen(false);
      fetchInitialData();
    } catch (error: any) {
      toast({ title: 'Transaction Failed', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalReturnValue = useMemo(() => {
    return ordersForAssignment.reduce((total, order) => {
        const orderReturns = returns[order.id] || {};
        return total + Object.entries(orderReturns).reduce((orderTotal, [productId, quantity]) => {
            const orderItem = order.items.find(i => i.productId === productId);
            if (!orderItem || !orderItem.totalBoxes) return orderTotal;
            const unitPrice = orderItem.netAmount / orderItem.totalBoxes;
            return orderTotal + (unitPrice * quantity);
        }, 0);
    }, 0);
  }, [returns, ordersForAssignment]);


  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <ArrowLeftRight className="mr-2 h-6 w-6 text-primary" /> Return Management from SD
        </CardTitle>
        <CardDescription>Process returns from delivery men based on their daily assignments and orders.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="max-w-sm">
          <Label>Select Delivery Man</Label>
          <Select onValueChange={setSelectedDeliveryManId} value={selectedDeliveryManId}>
            <SelectTrigger>
              <UserSquare className="mr-2 h-4 w-4 text-muted-foreground" />
              <SelectValue placeholder="Choose a delivery man..." />
            </SelectTrigger>
            <SelectContent>
              {deliveryMen.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {isLoading && selectedDeliveryManId ? (
          <div className="flex justify-center items-center h-40">
            <Loader2 className="animate-spin h-8 w-8 text-primary" />
          </div>
        ) : selectedDeliveryManId && assignments.length === 0 ? (
          <p className="text-center text-muted-foreground py-4">No assignments found for this delivery man.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assignment Date</TableHead>
                <TableHead>Assigned TSOs</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map(a => (
                <TableRow key={a.id}>
                  <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                  <TableCell>{(a.assignedTsoNames || []).join(', ')}</TableCell>
                  <TableCell className="text-right">
                    <Button onClick={() => handleOpenReturnDialog(a)}>Process Returns</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={isReturnDialogOpen} onOpenChange={setIsReturnDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Process Returns for {selectedAssignment?.deliveryManName}</DialogTitle>
            <DialogDescription>
              Assignment Date: {selectedAssignment ? new Date(selectedAssignment.date).toLocaleDateString() : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto p-1">
            {isLoading ? (
                <div className="flex justify-center items-center h-40">
                    <Loader2 className="animate-spin h-8 w-8 text-primary" />
                </div>
            ) : ordersForAssignment.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No orders found for this assignment.</p>
            ) : (
              <Accordion type="multiple" className="w-full">
                {ordersForAssignment.map(order => (
                  <AccordionItem key={order.id} value={order.id}>
                    <AccordionTrigger>
                        <div className='flex items-center gap-2'>
                           <ShoppingBag className='h-4 w-4' />
                           <span>{order.sdName} - Order: {order.orderId}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Product</TableHead>
                                    <TableHead className='text-center'>Ordered (Boxes)</TableHead>
                                    <TableHead className='text-center'>Net Price/Box</TableHead>
                                    <TableHead className='text-center'>Returned Previously</TableHead>
                                    <TableHead className="w-40 text-center">Return Quantity (Boxes)</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {order.items.map(item => {
                                    const maxReturnable = calculateMaxReturnable(item, order);
                                    const previouslyReturned = order.returnedItems?.find(ri => ri.productId === item.productId)?.returnedQuantity || 0;
                                    const unitPrice = item.totalBoxes && item.totalBoxes > 0 ? item.netAmount / item.totalBoxes : 0;

                                    return(
                                        <TableRow key={item.productId}>
                                            <TableCell>{item.productName}</TableCell>
                                            <TableCell className='text-center capitalize'>{item.totalBoxes}</TableCell>
                                            <TableCell className='text-center'>Rs. {unitPrice.toFixed(2)}</TableCell>
                                            <TableCell className='text-center'>{previouslyReturned}</TableCell>
                                            <TableCell>
                                                <Input 
                                                    type="number"
                                                    min={0}
                                                    max={maxReturnable}
                                                    className="text-center"
                                                    value={returns[order.id]?.[item.productId] || ''}
                                                    onChange={(e) => handleReturnQuantityChange(order.id, item.productId, e.target.value)}
                                                    disabled={maxReturnable === 0}
                                                    placeholder="0"
                                                />
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </div>
          <DialogFooter className="sm:justify-between items-center gap-4">
            <div className="text-lg font-bold">
                Total Return Value: <span className="text-destructive">Rs. {totalReturnValue.toFixed(2)}</span>
            </div>
            <div className="flex gap-2">
                <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                <Button onClick={handleSubmitReturns} disabled={isSubmitting || isLoading || totalReturnValue <= 0}>
                    {isSubmitting ? <Loader2 className="animate-spin mr-2" /> : <GitCommitVertical className='mr-2' />}
                    Submit Returns
                </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
