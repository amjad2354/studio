
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Download, Calendar as CalendarIcon } from 'lucide-react';
import type { Order, Product } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format, startOfMonth, endOfMonth, getYear, getMonth, isWithinInterval } from "date-fns";
import { useAuth } from '@/hooks/useAuth';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

interface ProductLoadInfo {
  totalPieces: number;
}

interface PerformanceData {
    bookerId: string;
    bookerName: string;
    totalOrders: number;
    totalItemsBooked: number;
    totalLoadInBoxes: number; 
    totalLoadInBoxesInteger: number;
    totalLoadInPieces: number; 
    totalBillingAmount: number;
    productLoads: Record<string, ProductLoadInfo>;
}

export default function OrderBookerPerformanceTab() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const currentYear = getYear(new Date());
  const currentMonth = getMonth(new Date());
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);
  const months = Array.from({ length: 12 }, (_, i) => ({ value: i, name: format(new Date(0, i), 'MMMM') }));

  useEffect(() => {
    const fetchAllData = async () => {
        if (!currentUser) return;
        setIsLoading(true);
        try {
            const [productsSnapshot, ordersSnapshot] = await Promise.all([
                getDocs(collection(db, "products")),
                getDocs(collection(db, "orders"))
            ]);
            setProducts(productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
            setOrders(ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        } catch (error) {
            toast({ title: "Error", description: "Could not fetch performance data.", variant: "destructive" });
        }
        setIsLoading(false);
    }
    fetchAllData();
  }, [toast, currentUser]);
  
  const filteredOrders = useMemo(() => {
    const startDate = startOfMonth(new Date(selectedYear, selectedMonth));
    const endDate = endOfMonth(new Date(selectedYear, selectedMonth));
    return orders.filter(o => {
        const orderDate = new Date(o.date);
        return isWithinInterval(orderDate, { start: startDate, end: endDate });
    });
  }, [orders, selectedYear, selectedMonth]);

  const performanceData = useMemo((): PerformanceData[] => {
    if (filteredOrders.length === 0 || products.length === 0) return [];
    
    const bookerIds = [...new Set(filteredOrders.map(o => o.orderBookerId))];

    const result = bookerIds.map(bookerId => {
        const bookerOrders = filteredOrders.filter(o => o.orderBookerId === bookerId);
        const bookerName = bookerOrders[0]?.orderBookerName || 'Unknown';
        
        const perf: PerformanceData = {
            bookerId,
            bookerName,
            totalOrders: bookerOrders.length,
            totalBillingAmount: bookerOrders.reduce((sum, o) => sum + o.totalAmount, 0),
            totalItemsBooked: 0,
            totalLoadInBoxes: 0,
            totalLoadInBoxesInteger: 0,
            totalLoadInPieces: 0,
            productLoads: {},
        };
        
        const productTotals = new Map<string, number>(); // productId -> totalPieces
        
        bookerOrders.forEach(order => {
            order.items.forEach(item => {
                const product = products.find(p => p.id === item.productId);
                if (product && product.piecesPerBox > 0) {
                    const totalPiecesForItem = (Number(item.boxQuantity) || 0) * product.piecesPerBox + (Number(item.pieceQuantity) || 0);
                    
                    perf.totalItemsBooked += totalPiecesForItem;
                    
                    const currentPieces = productTotals.get(item.productId) || 0;
                    productTotals.set(item.productId, currentPieces + totalPiecesForItem);
                }
            });
        });
        
        productTotals.forEach((totalPieces, productId) => {
            const product = products.find(p => p.id === productId);
            if (product && product.piecesPerBox > 0) {
                perf.productLoads[productId] = { totalPieces: totalPieces };
                
                perf.totalLoadInBoxes += totalPieces / product.piecesPerBox;
                perf.totalLoadInBoxesInteger += Math.floor(totalPieces / product.piecesPerBox);
                perf.totalLoadInPieces += totalPieces % product.piecesPerBox;
            }
        });
        
        return perf;
    });
    
    return result.sort((a,b) => b.totalBillingAmount - a.totalBillingAmount);
  }, [filteredOrders, products]);
  
  const handleDownloadPdf = () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    const reportTitle = `Order Booker Performance - ${format(new Date(selectedYear, selectedMonth), 'MMMM yyyy')}`;
    addReportHeader(doc, reportTitle);
    
    (doc as any).autoTable({
        head: [['S.No.', 'Booker Name', 'Orders', 'Items (Pcs)', 'Product-wise Load', 'Load (Boxes)', 'Billing (Rs.)']],
        body: performanceData.map((d, i) => [
            i + 1,
            d.bookerName,
            d.totalOrders,
            d.totalItemsBooked,
            `${d.totalLoadInBoxesInteger} B, ${d.totalLoadInPieces} P`,
            d.totalLoadInBoxes.toFixed(2),
            d.totalBillingAmount.toFixed(2)
        ]),
        startY: 35,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        didDrawPage: () => addReportFooter(doc)
    });

    let finalY = (doc as any).lastAutoTable.finalY || 0;

    if (performanceData.some(d => Object.keys(d.productLoads).length > 0)) {
        if (finalY > 180) doc.addPage();
        
        doc.addPage();
        addReportHeader(doc, 'Product-wise Load Details');
        finalY = 35;

        performanceData.forEach(data => {
            if (Object.keys(data.productLoads).length === 0) return;

            const productLoadBody = Object.entries(data.productLoads).map(([productId, loadData], index) => {
                const product = products.find(p => p.id === productId);
                if (!product || !product.piecesPerBox) return [] as any;
                const boxes = Math.floor(loadData.totalPieces / product.piecesPerBox);
                const pieces = loadData.totalPieces % product.piecesPerBox;
                return [index + 1, product.name, boxes, pieces];
            }).filter(row => row.length > 0);

            if (productLoadBody.length > 0) {
                 (doc as any).autoTable({
                    head: [[data.bookerName]],
                    body: [],
                    startY: finalY,
                    theme: 'plain',
                    styles: {fontStyle: 'bold'}
                });
                finalY = (doc as any).lastAutoTable.finalY;

                (doc as any).autoTable({
                    head: [['S.No.', 'Product', 'Boxes', 'Pieces']],
                    body: productLoadBody,
                    startY: finalY,
                    headStyles: { ...getHeadStyles(), halign: 'center' },
                    bodyStyles: { halign: 'center' },
                    didDrawPage: () => addReportFooter(doc)
                });
                finalY = (doc as any).lastAutoTable.finalY + 5;
            }
        });
    }

    addReportFooter(doc);
    doc.save(`order_booker_performance_${selectedYear}-${selectedMonth+1}.pdf`);
  };

  if (isLoading && products.length === 0) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /></div>;
  }

  return (
    <Card id="performance-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              Monthly Booker Performance
            </CardTitle>
            <CardDescription>Performance metrics for all order bookers for the selected month. Click a row to expand.</CardDescription>
          </div>
          <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={performanceData.length === 0}><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
        </div>
        <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
           <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
              <SelectTrigger><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
              <SelectContent>
                  {years.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
              </SelectContent>
          </Select>
           <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
              <SelectTrigger><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
              <SelectContent>
                  {months.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.name}</SelectItem>)}
              </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
             <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Booker Name</TableHead>
                <TableHead className="text-right">Total Orders</TableHead>
                <TableHead className="text-right">Total Items (Pcs)</TableHead>
                <TableHead className="text-right">Product-wise Load</TableHead>
                <TableHead className="text-right">Total Load (Boxes)</TableHead>
                <TableHead className="text-right">Total Billing (Rs.)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {performanceData.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center h-24">No orders found for the selected date.</TableCell></TableRow>
              ) : (
                performanceData.map(data => (
                  <React.Fragment key={data.bookerId}>
                    <TableRow onClick={() => setExpandedRow(expandedRow === data.bookerId ? null : data.bookerId)} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="font-medium">{data.bookerName}</TableCell>
                      <TableCell className="text-right">{data.totalOrders}</TableCell>
                      <TableCell className="text-right">{data.totalItemsBooked}</TableCell>
                      <TableCell className="text-right font-medium">{`${data.totalLoadInBoxesInteger} B, ${data.totalLoadInPieces} P`}</TableCell>
                      <TableCell className="text-right">{data.totalLoadInBoxes.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">{data.totalBillingAmount.toFixed(2)}</TableCell>
                    </TableRow>
                    {expandedRow === data.bookerId && (
                      <TableRow className="bg-muted/20 hover:bg-muted/30">
                        <TableCell colSpan={6} className="p-0">
                          <div className="p-4">
                            <h4 className="font-semibold mb-2 ml-2 text-primary">Product-wise Load for {data.bookerName}</h4>
                            <div className="rounded-md border bg-background">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>Product</TableHead>
                                    <TableHead className="text-right">Boxes</TableHead>
                                    <TableHead className="text-right">Pieces</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {Object.entries(data.productLoads).length > 0 ? (
                                    Object.entries(data.productLoads).sort(([pIdA], [pIdB]) => {
                                      const productA = products.find(p => p.id === pIdA)?.name || '';
                                      const productB = products.find(p => p.id === pIdB)?.name || '';
                                      return productA.localeCompare(productB);
                                    }).map(([productId, loadData]) => {
                                      const product = products.find(p => p.id === productId);
                                      if (!product || !product.piecesPerBox) return null;
                                      const boxes = Math.floor(loadData.totalPieces / product.piecesPerBox);
                                      const pieces = loadData.totalPieces % product.piecesPerBox;
                                      return (
                                        <TableRow key={productId} className="border-none">
                                          <TableCell>{product.name}</TableCell>
                                          <TableCell className="text-right">{boxes}</TableCell>
                                          <TableCell className="text-right">{pieces}</TableCell>
                                        </TableRow>
                                      );
                                    })
                                  ) : (
                                    <TableRow><TableCell colSpan={3} className="text-center h-16">No load data to display.</TableCell></TableRow>
                                  )}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        )}
      </CardContent>
    </Card>
  );
}
