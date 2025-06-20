
"use client";
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Truck, ListChecks, DollarSign } from 'lucide-react';
import type { Delivery } from '@/types'; // Assuming Delivery type has necessary fields

// Using the same initialDeliveries as AllDeliveriesView for consistency
const initialDeliveries: Delivery[] = [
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
   { 
    id: 'del4', deliveryId: 'DEL-240729-002', 
    distributorId: 'dist3', distributorName: 'Global Goods Inc.', 
    shopId: 'shop4', shopName: 'The Pantry', 
    date: new Date('2024-07-29T11:45:00Z').toISOString(), 
    items: [{ productId: 'prod5', productName: 'Choco Delight Bar', quantity: 200, unitPrice: 1.25, totalPrice: 250.00 }], 
    paymentType: 'full', totalAmount: 250.00, amountPaid: 250.00, outstandingAmountForThisDelivery: 0.00 
  },
];

const deliveriesByDistributor = initialDeliveries.reduce((acc, delivery) => {
    const distName = delivery.distributorName || 'Unknown Distributor';
    if (!acc[distName]) {
        acc[distName] = { count: 0, totalValue: 0 };
    }
    acc[distName].count++;
    acc[distName].totalValue += delivery.totalAmount;
    return acc;
}, {} as Record<string, { count: number, totalValue: number }>);


export default function DeliveryReportTab() {
  const [deliveries, setDeliveries] = useState<Delivery[]>(initialDeliveries);
  const [isLoading, setIsLoading] = useState(false);

  const totalDeliveries = deliveries.length;
  const totalDeliveryValue = deliveries.reduce((sum, d) => sum + d.totalAmount, 0);

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><ListChecks className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading delivery report...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl font-headline flex items-center">
          <Truck className="mr-2 h-5 w-5 text-primary" /> Delivery Summary
        </CardTitle>
        <CardDescription>Overview of delivery activities.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Deliveries Made</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-primary">{totalDeliveries}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Value of Deliveries</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-accent">Rs. {totalDeliveryValue.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Deliveries by Distributor</h3>
            {Object.keys(deliveriesByDistributor).length === 0 ? (
                <p className="text-muted-foreground">No per-distributor data available.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Distributor Name</TableHead>
                        <TableHead className="text-right">Number of Deliveries</TableHead>
                        <TableHead className="text-right">Total Value Delivered</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {Object.entries(deliveriesByDistributor).map(([name, data]) => (
                        <TableRow key={name}>
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell className="text-right">{data.count}</TableCell>
                        <TableCell className="text-right">Rs. {data.totalValue.toFixed(2)}</TableCell>
                        </TableRow>
                    ))}
                    </TableBody>
                </Table>
            </div>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
