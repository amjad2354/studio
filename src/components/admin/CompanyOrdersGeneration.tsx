
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Building2, CalendarDays, Percent, Download } from 'lucide-react';
import type { Company, Product, Order } from '@/types';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { subMonths, isWithinInterval } from 'date-fns';
import { cn } from '@/lib/utils';

interface ProductReportData {
  productId: string;
  productName: string;
  currentStockCartons: number;
  averageSaleCartons: number;
  requiredStockPercentage: number;
  requiredStockToOrder: number;
}

const dateCheckOptions = [
  { label: '1 Month', months: 1 }, { label: '2 Months', months: 2 }, { label: '3 Months', months: 3 },
  { label: '4 Months', months: 4 }, { label: '5 Months', months: 5 }, { label: '6 Months', months: 6 },
  { label: '1 Year', months: 12 }, { label: '2 Years', months: 24 }, { label: '3 Years', months: 36 },
  { label: '4 Years', months: 48 }, { label: '5 Years', months: 60 }
];

export default function CompanyOrdersGeneration() {
  const { toast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [selectedPeriodMonths, setSelectedPeriodMonths] = useState<number>(1);
  const [requiredStockPercentage, setRequiredStockPercentage] = useState<number>(100);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [companiesSnap, productsSnap, ordersSnap] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'orders')),
      ]);
      setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
      setProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
      setOrders(ordersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Order)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch necessary data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const reportData = useMemo((): ProductReportData[] => {
    if (!selectedCompanyId || isLoading) return [];

    const companyProducts = products.filter(p => p.companyId === selectedCompanyId);
    const endDate = new Date();
    const startDate = subMonths(endDate, selectedPeriodMonths);

    return companyProducts.map(product => {
      const relevantOrders = orders.filter(order => {
        const orderDate = new Date(order.date);
        return isWithinInterval(orderDate, { start: startDate, end: endDate }) && order.items.some(item => item.productId === product.id);
      });

      const totalCartonsSold = relevantOrders.reduce((sum, order) => {
        const item = order.items.find(i => i.productId === product.id);
        return sum + (item?.cartonQuantity || 0);
      }, 0);
      
      const averageSaleCartons = selectedPeriodMonths > 0 ? totalCartonsSold / selectedPeriodMonths : 0;
      
      const currentStockBoxes = product.currentStock || 0;
      const currentStockCartons = product.boxesPerCarton > 0 ? currentStockBoxes / product.boxesPerCarton : 0;

      const requiredStockPercentageCalc = averageSaleCartons * (requiredStockPercentage / 100);
      const requiredStockToOrder = currentStockCartons - requiredStockPercentageCalc;

      return {
        productId: product.id,
        productName: product.name,
        currentStockCartons: parseFloat(currentStockCartons.toFixed(2)),
        averageSaleCartons: parseFloat(averageSaleCartons.toFixed(2)),
        requiredStockPercentage: parseFloat(requiredStockPercentageCalc.toFixed(2)),
        requiredStockToOrder: parseFloat(requiredStockToOrder.toFixed(2)),
      };
    });
  }, [selectedCompanyId, selectedPeriodMonths, requiredStockPercentage, products, orders, isLoading]);
  
  const totals = useMemo(() => {
    return reportData.reduce((acc, item) => {
        acc.currentStock += item.currentStockCartons;
        acc.averageSale += item.averageSaleCartons;
        acc.requiredPercentage += item.requiredStockPercentage;
        acc.requiredToOrder += item.requiredStockToOrder;
        return acc;
    }, { currentStock: 0, averageSale: 0, requiredPercentage: 0, requiredToOrder: 0 });
  }, [reportData]);
  
  const getStockColorClass = (item: ProductReportData) => {
    if (item.requiredStockToOrder < 0) {
        return 'text-red-600'; // Deficit
    }
    if (item.requiredStockToOrder > 0) {
        const ratio = item.requiredStockToOrder / item.currentStockCartons;
        if (ratio >= 0.6 && ratio <= 1) {
            return 'text-green-600'; // Surplus is 60-100% of current stock
        } else if (ratio < 0.6) {
            return 'text-yellow-600'; // Surplus is less than 60% of current stock
        }
    }
    return 'text-foreground'; // Neutral color if 0 or over 100%
  };


  return (
    <Card>
      <CardHeader>
        <CardTitle>Company Orders Generation</CardTitle>
        <CardDescription>Generate suggested purchase orders based on average sales data.</CardDescription>
        
        <div className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
                <Label htmlFor="company-select">Select Company</Label>
                <Select onValueChange={setSelectedCompanyId} value={selectedCompanyId} disabled={isLoading}>
                    <SelectTrigger id="company-select">
                        <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder={isLoading ? "Loading companies..." : "Choose a company"} />
                    </SelectTrigger>
                    <SelectContent>
                        {companies.map(company => (
                            <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
             <div className="space-y-2">
                <Label htmlFor="period-select">Select Period for Average</Label>
                 <Select onValueChange={(v) => setSelectedPeriodMonths(parseInt(v, 10))} value={selectedPeriodMonths.toString()}>
                    <SelectTrigger id="period-select">
                        <CalendarDays className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder="Choose a period" />
                    </SelectTrigger>
                    <SelectContent>
                        {dateCheckOptions.map(opt => (
                            <SelectItem key={opt.months} value={opt.months.toString()}>{opt.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
             <div className="space-y-2">
                <Label htmlFor="percentage-input">Required Stock % of Average</Label>
                <div className="flex items-center gap-2">
                    <Input 
                        id="percentage-input" 
                        type="number" 
                        value={requiredStockPercentage} 
                        onChange={(e) => setRequiredStockPercentage(parseInt(e.target.value, 10) || 0)}
                        className="w-32"
                    />
                    <Percent className="h-5 w-5 text-muted-foreground" />
                </div>
            </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
            <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
        ) : !selectedCompanyId ? (
             <div className="flex justify-center items-center h-48 text-muted-foreground">Select a company to see product data.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Average Sale (Cartons)</TableHead>
                <TableHead className="text-right">Current Stock (Cartons)</TableHead>
                <TableHead className="text-right">Required Stock ({requiredStockPercentage}%)</TableHead>
                <TableHead className="text-right font-bold text-primary">Required Stock (To Order)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reportData.map(item => (
                <TableRow key={item.productId}>
                  <TableCell className="font-medium">{item.productName}</TableCell>
                  <TableCell className="text-right">{item.averageSaleCartons}</TableCell>
                  <TableCell className="text-right">{item.currentStockCartons}</TableCell>
                  <TableCell className="text-right">{item.requiredStockPercentage}</TableCell>
                  <TableCell className={cn("text-right font-bold", getStockColorClass(item))}>
                    {item.requiredStockToOrder.toFixed(2)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
             <TableFooter>
                <TableRow className="font-bold bg-muted">
                    <TableCell>Grand Total</TableCell>
                    <TableCell className="text-right">{totals.averageSale.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{totals.currentStock.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{totals.requiredPercentage.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-primary">{totals.requiredToOrder.toFixed(2)}</TableCell>
                </TableRow>
            </TableFooter>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
