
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
import { collection, getDocs, query, where } from 'firebase/firestore';
import { endOfDay, startOfDay, isWithinInterval } from 'date-fns';
import { db } from '@/lib/firebase';
import type { Salesman, SalesmanAssignment, Order, ReturnedItem, Product } from '@/types';
import { Loader2, UserSquare, ArrowLeftRight, ShoppingBag, GitCommitVertical } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { processReturns, type ProcessReturnsInput } from '@/ai/flows/process-returns-flow';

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
        
        // Sort on the client side to avoid composite index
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
      const startDate = startOfDay(new Date(assignment.date));
      const endDate = endOfDay(new Date(assignment.date));
      const ordersQuery = query(
        collection(db, 'orders'),
        where('orderBookerId', 'in', assignment.assignedOrderBookerIds)
      );
      const ordersSnap = await getDocs(ordersQuery);
      
      const filteredOrders = ordersSnap.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Order))
        .filter(order => {
            const orderDate = new Date(order.date);
            return isWithinInterval(orderDate, { start: startDate, end: endDate });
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
    return orderItem.quantity - previouslyReturned;
  };
  
  const handleSubmitReturns = async () => {
    if (!currentUser || !selectedAssignment) return;
    setIsSubmitting(true);
    
    const returnItems: ProcessReturnsInput['returnedItems'] = [];
    let validationError = false;

    ordersForAssignment.forEach(order => {
        const orderReturns = returns[order.id] || {};
        order.items.forEach(item => {
            const returnedQuantity = orderReturns[item.productId] || 0;
            if (returnedQuantity > 0) {
                const maxReturnable = calculateMaxReturnable(item, order);
                if (returnedQuantity > maxReturnable) {
                    toast({
                        title: 'Validation Error',
                        description: `Cannot return ${returnedQuantity} of ${item.productName} for order ${order.orderId}. Max returnable is ${maxReturnable}.`,
                        variant: 'destructive',
                    });
                    validationError = true;
                }
                const productInfo = products.find(p => p.id === item.productId);
                if (productInfo) {
                    returnItems.push({
                        orderId: order.id,
                        productId: item.productId,
                        shopId: order.shopId,
                        returnedQuantity: returnedQuantity,
                        unitPrice: item.pricingUnit === 'box' ? productInfo.pricePerBox : productInfo.pricePerPiece,
                        piecesPerBox: productInfo.piecesPerBox || 1,
                        pricingUnit: item.pricingUnit,
                    });
                }
            }
        });
    });

    if (validationError) {
        setIsSubmitting(false);
        return;
    }
    
    if (returnItems.length === 0) {
        toast({ title: 'No Returns Entered', description: 'Please enter a quantity for at least one item to return.', variant: 'default' });
        setIsSubmitting(false);
        return;
    }

    try {
        await processReturns({
            adminId: currentUser.uid,
            assignmentId: selectedAssignment.id,
            returnedItems: returnItems,
        });
        toast({ title: 'Success', description: 'Returns processed successfully.' });
        setIsReturnDialogOpen(false);
        // Optionally refetch data here or update state optimistically
    } catch (error: any) {
        toast({ title: 'Error', description: `Failed to process returns: ${error.message}`, variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  };

  const totalReturnValue = useMemo(() => {
    return ordersForAssignment.reduce((total, order) => {
        const orderReturns = returns[order.id] || {};
        return total + Object.entries(orderReturns).reduce((orderTotal, [productId, quantity]) => {
            const item = order.items.find(i => i.productId === productId);
            const productInfo = products.find(p => p.id === productId);
            if (!item || !productInfo) return orderTotal;
            const unitPrice = item.pricingUnit === 'box' ? productInfo.pricePerBox : productInfo.pricePerPiece;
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
                  <TableCell>{a.assignedOrderBookerNames.join(', ')}</TableCell>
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
                                    <TableHead className='text-center'>Unit</TableHead>
                                    <TableHead className='text-center'>Ordered</TableHead>
                                    <TableHead className='text-center'>Returned Previously</TableHead>
                                    <TableHead className="w-40 text-center">Return Quantity</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {order.items.map(item => {
                                    const maxReturnable = calculateMaxReturnable(item, order);
                                    return(
                                        <TableRow key={item.productId}>
                                            <TableCell>{item.productName}</TableCell>
                                            <TableCell className='text-center capitalize'>{item.pricingUnit}</TableCell>
                                            <TableCell className='text-center'>{item.quantity}</TableCell>
                                            <TableCell className='text-center'>{item.quantity - maxReturnable}</TableCell>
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
