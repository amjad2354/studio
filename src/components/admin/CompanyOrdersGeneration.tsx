
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Building2, CalendarDays, Percent, Download, ShoppingCart, FileText } from 'lucide-react';
import type { Company, Product, Order } from '@/types';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { subMonths, isWithinInterval } from 'date-fns';
import { cn } from '@/lib/utils';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import PurchaseOrderRequestDialog from './PurchaseOrderRequestDialog';

interface ProductReportData {
  productId: string;
  productName: string;
  purchasePricePerCarton: number;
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

  const [isOrderSummaryOpen, setIsOrderSummaryOpen] = useState(false);
  const [isPoRequestOpen, setIsPoRequestOpen] = useState(false);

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
        purchasePricePerCarton: product.purchasePricePerCarton || 0,
        currentStockCartons: parseFloat(currentStockCartons.toFixed(2)),
        averageSaleCartons: parseFloat(averageSaleCartons.toFixed(2)),
        requiredStockPercentage: parseFloat(requiredStockPercentageCalc.toFixed(2)),
        requiredStockToOrder: parseFloat(requiredStockToOrder.toFixed(2)),
      };
    });
  }, [selectedCompanyId, selectedPeriodMonths, requiredStockPercentage, products, orders, isLoading]);
  
  const getStockColorClass = (item: ProductReportData) => {
    const { currentStockCartons, requiredStockToOrder } = item;
    if (requiredStockToOrder < 0) {
      return 'text-red-600'; // Deficit
    }
    if (requiredStockToOrder > 0) {
      const ratio = requiredStockToOrder / currentStockCartons;
      if (currentStockCartons > 0 && ratio >= 0.6 && ratio <= 1.0) {
        return 'text-green-600'; // Surplus is 60-100% of current stock, healthy
      } else if (currentStockCartons > 0 && ratio < 0.6) {
        return 'text-yellow-600'; // Surplus is less than 60% of current stock, getting low
      }
    }
    return 'text-foreground'; // Neutral color if surplus is huge or stock is zero
  };
  
  const productsToOrder = useMemo(() => 
      reportData.filter(item => {
        const color = getStockColorClass(item);
        return color === 'text-red-600' || color === 'text-yellow-600';
      }).map(item => ({
          ...item,
          quantityToOrder: Math.abs(Math.ceil(item.requiredStockToOrder))
      })),
      [reportData]
  );
  
  const orderSummaryTotals = useMemo(() => 
      productsToOrder.reduce((acc, item) => {
          acc.totalQty += item.quantityToOrder;
          acc.totalValue += item.quantityToOrder * item.purchasePricePerCarton;
          return acc;
      }, { totalQty: 0, totalValue: 0}),
      [productsToOrder]
  );

  const totals = useMemo(() => {
    return reportData.reduce((acc, item) => {
        acc.currentStock += item.currentStockCartons;
        acc.averageSale += item.averageSaleCartons;
        acc.requiredPercentage += item.requiredStockPercentage;
        acc.requiredToOrder += item.requiredStockToOrder;
        return acc;
    }, { currentStock: 0, averageSale: 0, requiredPercentage: 0, requiredToOrder: 0 });
  }, [reportData]);
  
  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    const selectedCompany = companies.find(c => c.id === selectedCompanyId);
    addReportHeader(doc, `Company Orders Generation for ${selectedCompany?.name || 'N/A'}`);

    (doc as any).autoTable({
        head: [['Product', 'Average Sale (Cartons)', 'Current Stock (Cartons)', `Required Stock (${requiredStockPercentage}%)`, 'Required Stock (To Order)']],
        body: reportData.map(item => [
            item.productName,
            item.averageSaleCartons,
            item.currentStockCartons,
            item.requiredStockPercentage,
            item.requiredStockToOrder.toFixed(2),
        ]),
        foot: [[
            { content: 'Grand Total', styles: { halign: 'right', fontStyle: 'bold' } },
            { content: totals.averageSale.toFixed(2), styles: { fontStyle: 'bold' } },
            { content: totals.currentStock.toFixed(2), styles: { fontStyle: 'bold' } },
            { content: totals.requiredPercentage.toFixed(2), styles: { fontStyle: 'bold' } },
            { content: totals.requiredToOrder.toFixed(2), styles: { fontStyle: 'bold' } },
        ]],
        startY: 35,
        headStyles: getHeadStyles(),
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] },
    });
    
    addReportFooter(doc);
    doc.save('Company_Order_Generation.pdf');
  };

  return (
    <>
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
          <div className="flex gap-2 pt-4">
            <Button onClick={() => setIsOrderSummaryOpen(true)} disabled={!selectedCompanyId || productsToOrder.length === 0}><FileText className="mr-2 h-4 w-4" /> Generate Company Order</Button>
            <Button onClick={() => setIsPoRequestOpen(true)} disabled={!selectedCompanyId || productsToOrder.length === 0}><ShoppingCart className="mr-2 h-4 w-4" /> Purchase Order Request</Button>
            <Button variant="outline" onClick={handleDownloadPdf} disabled={!selectedCompanyId || reportData.length === 0}><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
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

      <Dialog open={isOrderSummaryOpen} onOpenChange={setIsOrderSummaryOpen}>
          <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                  <DialogTitle>Generated Company Order</DialogTitle>
                  <DialogDescription>
                    List of products to be ordered from {companies.find(c => c.id === selectedCompanyId)?.name}. This is a read-only summary.
                  </DialogDescription>
              </DialogHeader>
              <div className="max-h-[60vh] overflow-y-auto">
                <Table>
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-right">Qty to Order (Cartons)</TableHead><TableHead className="text-right">Cost</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {productsToOrder.map(item => (
                            <TableRow key={item.productId}>
                                <TableCell>{item.productName}</TableCell>
                                <TableCell className="text-right">{item.quantityToOrder}</TableCell>
                                <TableCell className="text-right">Rs. {(item.quantityToOrder * item.purchasePricePerCarton).toFixed(2)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                    <TableFooter>
                        <TableRow className="font-bold text-lg bg-muted">
                            <TableCell>Total</TableCell>
                            <TableCell className="text-right">{orderSummaryTotals.totalQty}</TableCell>
                            <TableCell className="text-right">Rs. {orderSummaryTotals.totalValue.toFixed(2)}</TableCell>
                        </TableRow>
                    </TableFooter>
                </Table>
              </div>
              <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose>
              </DialogFooter>
          </DialogContent>
      </Dialog>
      
      <PurchaseOrderRequestDialog 
        isOpen={isPoRequestOpen}
        onOpenChange={setIsPoRequestOpen}
        companyId={selectedCompanyId}
        companyName={companies.find(c => c.id === selectedCompanyId)?.name || ''}
        productsToOrder={productsToOrder}
        onPoCreated={fetchData}
      />
    </>
  );
}
