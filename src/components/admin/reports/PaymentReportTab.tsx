
"use client";
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, TrendingUp, TrendingDown } from 'lucide-react';
import type { Delivery, Shop } from '@/types';

// Dummy Data (consistent with other views)
const initialDeliveries: Delivery[] = [
  { id: 'del1', deliveryId: 'DEL-001', distributorId: 'dist1', shopId: 'shop1', shopName: 'Corner Mart', date: '2024-07-27T10:30:00Z', items: [{ productId: 'prod1', productName: 'Super Soda', quantity: 50, unitPrice: 1.5, totalPrice: 75 }], paymentType: 'credit', totalAmount: 75, amountPaid: 25, outstandingAmountForThisDelivery: 50 },
  { id: 'del2', deliveryId: 'DEL-002', distributorId: 'dist2', shopId: 'shop2', shopName: 'Quick Stop', date: '2024-07-27T14:00:00Z', items: [{ productId: 'prod2', productName: 'Crispy Chips', quantity: 100, unitPrice: 2.0, totalPrice: 200 }], paymentType: 'full', totalAmount: 220, amountPaid: 220, outstandingAmountForThisDelivery: 0 },
  { id: 'del3', deliveryId: 'DEL-003', distributorId: 'dist1', shopId: 'shop3', shopName: 'Daily Needs', date: '2024-07-28T09:15:00Z', items: [{ productId: 'prod3', productName: 'Energy Drink X', quantity: 30, unitPrice: 3.0, totalPrice: 90 }], paymentType: 'credit', totalAmount: 90, amountPaid: 0, outstandingAmountForThisDelivery: 90 },
  { id: 'del4', deliveryId: 'DEL-004', distributorId: 'dist3', shopId: 'shop4', shopName: 'The Pantry', date: '2024-07-29T11:45:00Z', items: [{ productId: 'prod5', productName: 'Choco Delight Bar', quantity: 200, unitPrice: 1.25, totalPrice: 250 }], paymentType: 'full', totalAmount: 250, amountPaid: 250, outstandingAmountForThisDelivery: 0 },
];

const dummyShops: Shop[] = [
  { id: 'shop1', name: 'Corner Mart', location: '123 Main St', distributorId: 'dist1', outstandingAmount: 150.75 + 50 }, // Adding outstanding from del1 for current total
  { id: 'shop2', name: 'Quick Stop', location: '456 Oak Ave', distributorId: 'dist2', outstandingAmount: 0.00 },
  { id: 'shop3', name: 'Daily Needs', location: '789 Pine Rd', distributorId: 'dist1', outstandingAmount: 320.50 + 90 }, // Adding outstanding from del3
  { id: 'shop4', name: 'The Pantry', location: '101 Maple Dr', distributorId: 'dist3', outstandingAmount: 75.20 },
];


interface PaymentSummary {
  totalPaid: number;
  totalOutstanding: number;
  paymentsByShop: Record<string, { paid: number, outstanding: number }>;
}

export default function PaymentReportTab() {
  const [isLoading, setIsLoading] = useState(false);
  
  const calculatePaymentSummary = (): PaymentSummary => {
    let totalPaid = 0;
    let totalOutstandingOverall = 0; // This will be sum of shop.outstandingAmount
    const paymentsByShop: Record<string, { paid: number, outstanding: number }> = {};

    initialDeliveries.forEach(delivery => {
      totalPaid += delivery.amountPaid || 0;
      
      const shopName = delivery.shopName || 'Unknown Shop';
      if (!paymentsByShop[shopName]) {
        paymentsByShop[shopName] = { paid: 0, outstanding: 0 };
      }
      paymentsByShop[shopName].paid += delivery.amountPaid || 0;
      // outstandingForThisDelivery is for individual delivery. We need overall shop outstanding.
    });

    dummyShops.forEach(shop => {
        totalOutstandingOverall += shop.outstandingAmount;
        const shopName = shop.name || 'Unknown Shop';
         if (!paymentsByShop[shopName]) { // If shop had no deliveries in initialDeliveries but exists
            paymentsByShop[shopName] = { paid: 0, outstanding: 0 };
        }
        paymentsByShop[shopName].outstanding = shop.outstandingAmount; // Set current total outstanding
    });


    return { totalPaid, totalOutstanding: totalOutstandingOverall, paymentsByShop };
  };

  const summary = calculatePaymentSummary();

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><DollarSign className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading payment report...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl font-headline flex items-center">
          <DollarSign className="mr-2 h-5 w-5 text-primary" /> Payment & Receivables Summary
        </CardTitle>
        <CardDescription>Overview of payments and outstanding amounts.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingUp className="text-green-500 mr-2"/>Total Amount Paid (from deliveries)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-green-600">Rs. {summary.totalPaid.toFixed(2)}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-red-500 mr-2"/>Total Outstanding (all shops)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-red-600">Rs. {summary.totalOutstanding.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Receivables by Shop</h3>
             {Object.keys(summary.paymentsByShop).length === 0 ? (
                <p className="text-muted-foreground">No per-shop payment data available.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Shop Name</TableHead>
                        <TableHead className="text-right">Total Paid (from deliveries)</TableHead>
                        <TableHead className="text-right">Current Outstanding Balance</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {Object.entries(summary.paymentsByShop).map(([shopName, data]) => (
                        <TableRow key={shopName}>
                        <TableCell className="font-medium">{shopName}</TableCell>
                        <TableCell className="text-right">Rs. {data.paid.toFixed(2)}</TableCell>
                        <TableCell className="text-right">Rs. {data.outstanding.toFixed(2)}</TableCell>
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
