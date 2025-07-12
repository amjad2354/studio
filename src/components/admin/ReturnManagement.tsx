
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
import type { Salesman, SalesmanAssignment, Order, ReturnedItem, Product, Shop } from '@/types';
import { Loader2, UserSquare, ArrowLeftRight, ShoppingBag, GitCommitVertical } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

type ReturnData = Record<string, Record<string, number>>; // { [orderId]: { [productId]: quantity } }

export default function ReturnManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [selectedSalesmanId, setSelectedSalesmanId] = useState<string>('');
  const [assignments, setAssignments] = useState<SalesmanAssignment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dialog state
  const [isReturnDialogOpen, setIsReturnDialogOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<SalesmanAssignment | null>(null);
  const [ordersForAssignment, setOrdersForAssignment] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnData>({});

  const fetchInitialData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [salesmenSnap, productsSnap] = await Promise.all([
        getDocs(collection(db, 'salesmen')),
        getDocs(collection(db, 'products')),
      ]);
      setSalesmen(salesmenSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Salesman)));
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
    if (!selectedSalesmanId || !currentUser) {
      setAssignments([]);
      return;
    }
    const fetchAssignments = async () => {
      setIsLoading(true);
      try {
        const q = query(
          collection(db, 'salesmanAssignments'),
          where('salesmanId', '==', selectedSalesmanId)
        );
        const assignmentsSnap = await getDocs(q);
        const fetchedAssignments = assignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SalesmanAssignment));
        
        fetchedAssignments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        
        setAssignments(fetchedAssignments);
      } catch (error) {
        console.error("Error fetching assignments:", error);
        toast({ title: 'Error', description: 'Could not fetch salesman assignments.', variant: 'destructive' });
      }
      setIsLoading(false);
    };
    fetchAssignments();
  }, [selectedSalesmanId, toast, currentUser]);

  const handleOpenReturnDialog = async (assignment: SalesmanAssignment) => {
    setSelectedAssignment(assignment);
    setIsLoading(true);
    setIsReturnDialogOpen(true);
    setReturns({});

    try {
      const assignmentStartUTC = startOfDay(new Date(assignment.date));
      const assignmentEndUTC = endOfDay(new Date(assignment.date));

      const ordersQuery = query(
        collection(db, 'orders'),
        where('orderBookerId', 'in', assignment.assignedOrderBookerIds)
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
    const productInfo = products.find(p => p.id === orderItem.productId);
    if (!productInfo) return 0;
    const totalOrdered = (orderItem.boxQuantity || 0) * (productInfo.piecesPerBox || 1) + (orderItem.pieceQuantity || 0)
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
          shops: new Map<string, any>(),
          orders: new Map<string, any>(),
        };

        for (const order of ordersForAssignment) {
          const orderReturns = returns[order.id] || {};
          if (Object.keys(orderReturns).some(productId => orderReturns[productId] > 0)) {
            docsToRead.orders.set(order.id, doc(db, 'orders', order.id));
            docsToRead.shops.set(order.shopId, doc(db, 'shops', order.shopId));
            for (const productId of Object.keys(orderReturns)) {
              if (orderReturns[productId] > 0) {
                docsToRead.products.set(productId, doc(db, 'products', productId));
              }
            }
          }
        }

        const productRefs = Array.from(docsToRead.products.values());
        const shopRefs = Array.from(docsToRead.shops.values());
        const orderRefs = Array.from(docsToRead.orders.values());

        const readProductSnaps = productRefs.length > 0 ? await Promise.all(productRefs.map(ref => transaction.get(ref))) : [];
        const readShopSnaps = shopRefs.length > 0 ? await Promise.all(shopRefs.map(ref => transaction.get(ref))) : [];
        const readOrderSnaps = orderRefs.length > 0 ? await Promise.all(orderRefs.map(ref => transaction.get(ref))) : [];
        
        const readProducts = new Map(Array.from(docsToRead.products.keys()).map((id, i) => [id, readProductSnaps[i]]));
        const readShops = new Map(Array.from(docsToRead.shops.keys()).map((id, i) => [id, readShopSnaps[i]]));
        const readOrders = new Map(Array.from(docsToRead.orders.keys()).map((id, i) => [id, readOrderSnaps[i]]));

        for (const order of ordersForAssignment) {
          const orderReturns = returns[order.id] || {};
          if (!Object.keys(orderReturns).some(productId => orderReturns[productId] > 0)) continue;

          const orderRef = docsToRead.orders.get(order.id);
          const originalOrderSnap = readOrders.get(order.id);
          const originalOrderData = originalOrderSnap.data() as Order;

          const shopRef = docsToRead.shops.get(order.shopId);
          const shopDoc = readShops.get(order.shopId);

          if (!shopDoc || !shopDoc.exists()) throw new Error(`Shop ${order.shopId} not found.`);
          const shopData = shopDoc.data() as Shop;
          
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

            const unitPrice = originalOrderItem.pricePerPiece || productData.pricePerPiece;
            if (typeof unitPrice === 'undefined') {
                throw new Error(`Price for product ${productData.name} is not available.`);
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
            const newOutstandingAmount = (shopData.outstandingAmount || 0) - totalReturnValueForOrder;
            transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });
            transaction.update(orderRef, { returnedItems: newReturnedItemsForOrder });
          }
        }
      });

      toast({ title: 'Success', description: 'Returns processed successfully.' });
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
            const productInfo = products.find(p => p.id === productId);
            if (!productInfo) return orderTotal;
            const unitPrice = productInfo.pricePerPiece || 0;
            return orderTotal + (unitPrice * quantity);
        }, 0);
    }, 0);
  }, [returns, ordersForAssignment, products]);


  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <ArrowLeftRight className="mr-2 h-6 w-6 text-primary" /> Return Management
        </CardTitle>
        <CardDescription>Process returns from salesmen after their daily deliveries.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="max-w-sm">
          <Label>Select Salesman</Label>
          <Select onValueChange={setSelectedSalesmanId} value={selectedSalesmanId}>
            <SelectTrigger>
              <UserSquare className="mr-2 h-4 w-4 text-muted-foreground" />
              <SelectValue placeholder="Choose a salesman..." />
            </SelectTrigger>
            <SelectContent>
              {salesmen.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {isLoading && selectedSalesmanId ? (
          <div className="flex justify-center items-center h-40">
            <Loader2 className="animate-spin h-8 w-8 text-primary" />
          </div>
        ) : selectedSalesmanId && assignments.length === 0 ? (
          <p className="text-center text-muted-foreground py-4">No assignments found for this salesman.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assignment Date</TableHead>
                <TableHead>Assigned Order Bookers</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map(a => (
                <TableRow key={a.id}>
                  <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                  <TableCell>{(a.assignedOrderBookerNames || []).join(', ')}</TableCell>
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
            <DialogTitle>Process Returns for {selectedAssignment?.salesmanName}</DialogTitle>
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
                           <span>{order.shopName} - Order: {order.orderId}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Product</TableHead>
                                    <TableHead className='text-center'>Ordered (Pieces)</TableHead>
                                    <TableHead className='text-center'>Returned Previously</TableHead>
                                    <TableHead className="w-40 text-center">Return Quantity (Pieces)</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {order.items.map(item => {
                                    const maxReturnable = calculateMaxReturnable(item, order);
                                    const previouslyReturned = order.returnedItems?.find(ri => ri.productId === item.productId)?.returnedQuantity || 0;
                                    const productInfo = products.find(p=>p.id === item.productId);
                                    if (!productInfo) return null;
                                    const totalOrdered = (item.boxQuantity || 0) * (productInfo.piecesPerBox || 1) + (item.pieceQuantity || 0);

                                    return(
                                        <TableRow key={item.productId}>
                                            <TableCell>{item.productName}</TableCell>
                                            <TableCell className='text-center capitalize'>{totalOrdered}</TableCell>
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
