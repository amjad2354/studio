
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Truck, ListChecks, DollarSign, Loader2 } from 'lucide-react';
import type { Delivery } from '@/types';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

export default function DeliveryReportTab() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const fetchDeliveries = async () => {
      setIsLoading(true);
      try {
        const deliveriesQuery = query(collection(db, "deliveries"), orderBy("date", "desc"));
        const deliveriesSnapshot = await getDocs(deliveriesQuery);
        const fetchedDeliveries = deliveriesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Delivery));
        setDeliveries(fetchedDeliveries);
      } catch (error) {
        console.error("Error fetching deliveries for report:", error);
        toast({ title: "Error", description: "Could not fetch delivery data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchDeliveries();
  }, [toast]);

  const totalDeliveries = deliveries.length;
  const totalDeliveryValue = deliveries.reduce((sum, d) => sum + d.totalAmount, 0);

  const deliveriesByDistributor = deliveries.reduce((acc, delivery) => {
    const distName = delivery.distributorName || delivery.distributorId || 'Unknown Distributor';
    if (!acc[distName]) {
        acc[distName] = { count: 0, totalValue: 0 };
    }
    acc[distName].count++;
    acc[distName].totalValue += delivery.totalAmount;
    return acc;
  }, {} as Record<string, { count: number, totalValue: number }>);

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading delivery report...</p></div>;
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
            {Object.keys(deliveriesByDistributor).length === 0 && !isLoading ? (
                <p className="text-muted-foreground">No per-distributor data available.</p>
            ) : Object.keys(deliveriesByDistributor).length === 0 && isLoading ? (
                 <p className="text-muted-foreground">Loading distributor data...</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Distributor Name</TableHead>
                        <TableHead className="text-right">Number of Deliveries</TableHead>
                        <TableHead className="text-right">Total Value Delivered (Rs.)</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {Object.entries(deliveriesByDistributor).map(([name, data]) => (
                        <TableRow key={name}>
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell className="text-right">{data.count}</TableCell>
                        <TableCell className="text-right">{data.totalValue.toFixed(2)}</TableCell>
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
