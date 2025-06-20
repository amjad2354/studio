
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, TrendingUp, TrendingDown, Loader2 } from 'lucide-react';
import type { Delivery, Shop } from '@/types';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

interface PaymentSummary {
  totalPaidFromDeliveries: number;
  totalShopOutstanding: number;
  paymentsByShop: Record<string, { paidFromDeliveries: number, currentOutstanding: number }>;
}

export default function PaymentReportTab() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const [summary, setSummary] = useState<PaymentSummary | null>(null);

  useEffect(() => {
    const fetchDataAndCalculateSummary = async () => {
      setIsLoading(true);
      try {
        const deliveriesSnapshot = await getDocs(collection(db, "deliveries"));
        const fetchedDeliveries = deliveriesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Delivery));
        setDeliveries(fetchedDeliveries);

        const shopsSnapshot = await getDocs(collection(db, "shops"));
        const fetchedShops = shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop));
        setShops(fetchedShops);

        // Calculate Summary
        let totalPaid = 0;
        let totalOutstandingOverall = 0;
        const paymentsByShop: Record<string, { paidFromDeliveries: number, currentOutstanding: number }> = {};

        fetchedDeliveries.forEach(delivery => {
          totalPaid += delivery.amountPaid || 0;
          const shopName = delivery.shopName || delivery.shopId || 'Unknown Shop';
          if (!paymentsByShop[shopName]) {
            paymentsByShop[shopName] = { paidFromDeliveries: 0, currentOutstanding: 0 };
          }
          paymentsByShop[shopName].paidFromDeliveries += delivery.amountPaid || 0;
        });

        fetchedShops.forEach(shop => {
            totalOutstandingOverall += shop.outstandingAmount;
            const shopName = shop.name || shop.id || 'Unknown Shop';
            if (!paymentsByShop[shopName]) {
                paymentsByShop[shopName] = { paidFromDeliveries: 0, currentOutstanding: 0 };
            }
            paymentsByShop[shopName].currentOutstanding = shop.outstandingAmount;
        });
        
        setSummary({ totalPaidFromDeliveries: totalPaid, totalShopOutstanding: totalOutstandingOverall, paymentsByShop });

      } catch (error) {
        console.error("Error fetching payment data:", error);
        toast({ title: "Error", description: "Could not fetch payment report data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchDataAndCalculateSummary();
  }, [toast]);


  if (isLoading || !summary) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading payment report...</p></div>;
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
                    <p className="text-3xl font-bold text-green-600">Rs. {summary.totalPaidFromDeliveries.toFixed(2)}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-red-500 mr-2"/>Total Outstanding (all shops)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-red-600">Rs. {summary.totalShopOutstanding.toFixed(2)}</p>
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
                        <TableCell className="text-right">Rs. {data.paidFromDeliveries.toFixed(2)}</TableCell>
                        <TableCell className="text-right">Rs. {data.currentOutstanding.toFixed(2)}</TableCell>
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
