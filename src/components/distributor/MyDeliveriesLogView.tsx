
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { FileText, Printer, Search, BadgeDollarSign, CreditCard } from 'lucide-react';
import type { Delivery } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Badge } from "@/components/ui/badge";
import BillView from '@/components/distributor/BillView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogClose, DialogFooter } from '@/components/ui/dialog';

// Dummy Data - All deliveries, will be filtered for the current distributor
const allDummyDeliveries: Delivery[] = [
    { 
    id: 'del1', deliveryId: 'DEL-240728-001', 
    distributorId: 'dist1', distributorName: 'John Doe Distributors', 
    shopId: 'shop1', shopName: 'Corner Mart', 
    date: new Date('2024-07-28T10:30:00Z').toISOString(), 
    items: [{ productId: 'prod1', productName: 'Super Soda', quantity: 50, unitPrice: 1.5, totalPrice: 75.00 }], 
    paymentType: 'credit', totalAmount: 75.00, amountPaid: 25.00, outstandingAmountForThisDelivery: 50.00 
  },
  { 
    id: 'del2', deliveryId: 'DEL-240728-002', 
    distributorId: 'dist2', distributorName: 'Jane Smith Logistics', 
    shopId: 'shop2', shopName: 'Quick Stop', 
    date: new Date('2024-07-28T14:00:00Z').toISOString(), 
    items: [
        { productId: 'prod2', productName: 'Crispy Chips', quantity: 100, unitPrice: 2.0, totalPrice: 200.00 },
        { productId: 'prod4', productName: 'Aqua Pure Water', quantity: 20, unitPrice: 1.0, totalPrice: 20.00 }
    ], 
    paymentType: 'full', totalAmount: 220.00, amountPaid: 220.00, outstandingAmountForThisDelivery: 0.00 
  },
  { 
    id: 'del3', deliveryId: 'DEL-240729-001', 
    distributorId: 'dist1', distributorName: 'John Doe Distributors', 
    shopId: 'shop3', shopName: 'Daily Needs', 
    date: new Date('2024-07-29T09:15:00Z').toISOString(), 
    items: [{ productId: 'prod3', productName: 'Energy Drink X', quantity: 30, unitPrice: 3.0, totalPrice: 90.00 }], 
    paymentType: 'credit', totalAmount: 90.00, amountPaid: 0.00, outstandingAmountForThisDelivery: 90.00 
  },
];

export default function MyDeliveriesLogView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [myDeliveries, setMyDeliveries] = useState<Delivery[]>([]);
  const [isLoading, setIsLoading] = useState(false); // Set to true if fetching
  const [selectedBill, setSelectedBill] = useState<Delivery | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    // Simulate fetching deliveries for the current distributor
    // In a real app, replace with Firestore query:
    // const q = query(collection(db, "deliveries"), where("distributorId", "==", currentUser.uid));
    const distributorDeliveries = allDummyDeliveries.filter(del => del.distributorId === (currentUser?.uid || 'dist1'));
    setMyDeliveries(distributorDeliveries);
    setIsLoading(false);
  }, [currentUser]);
  
  const handleViewBill = (delivery: Delivery) => {
    setSelectedBill(delivery);
    setIsBillDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading your delivery history...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><FileText className="mr-2 h-6 w-6 text-primary" /> My Delivery Log</CardTitle>
        <CardDescription>A record of all deliveries you have made.</CardDescription>
      </CardHeader>
      <CardContent>
        {myDeliveries.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>You have not made any deliveries yet.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Delivery ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Shop Name</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                 <TableHead className="text-center">Payment Type</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {myDeliveries.map((delivery) => (
                <TableRow key={delivery.id}>
                  <TableCell className="font-mono text-xs">{delivery.deliveryId}</TableCell>
                  <TableCell>{new Date(delivery.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-medium">{delivery.shopName}</TableCell>
                  <TableCell className="text-right">Rs. {delivery.totalAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-center">
                     <Badge variant={delivery.paymentType === 'credit' ? 'destructive' : 'default'} className="capitalize">
                       {delivery.paymentType === 'credit' ? <CreditCard className="mr-1 h-3 w-3"/> : <BadgeDollarSign className="mr-1 h-3 w-3"/>}
                       {delivery.paymentType}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => handleViewBill(delivery)}>
                      <Printer className="mr-2 h-4 w-4" /> View Bill
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        )}
      </CardContent>
    </Card>

    <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Delivery Bill</DialogTitle>
          </DialogHeader>
          {selectedBill && <BillView delivery={selectedBill} />}
          <DialogFooter>
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90 no-print">
              <Printer className="mr-2 h-4 w-4" /> Print Bill
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="no-print">Close</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
