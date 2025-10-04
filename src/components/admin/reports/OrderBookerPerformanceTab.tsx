
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Download } from 'lucide-react';
import type { Order, Product } from '@/types';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { format, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { useAuth } from '@/hooks/useAuth';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

interface OrderBookerPerformanceTabProps {
  dateRange?: DateRange;
}

interface ProductLoadInfo {
  totalPieces: number;
}

interface PerformanceData {
    bookerId: string;
    bookerName: string;
    totalOrders: number;
    totalItemsBooked: number;
    totalLoadInCartons: number; 
    totalLoadInCartonsInteger: number;
    totalLoadInPieces: number; 
    totalBillingAmount: number;
    productLoads: Record<string, ProductLoadInfo>;
}

export default function OrderBookerPerformanceTab({ dateRange }: OrderBookerPerformanceTabProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const [expandedRow, setExpandedRow] = useState<string | null>(null);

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
    if (!dateRange?.from || !dateRange?.to) {
        return orders;
    }
    return orders.filter(o => {
        const orderDate = new Date(o.date);
        return isWithinInterval(orderDate, { start: startOfDay(dateRange.from!), end: endOfDay(dateRange.to!) });
    });
  }, [orders, dateRange]);

  const performanceData = useMemo((): PerformanceData[] => {
    if (filteredOrders.length === 0 || products.length === 0) return [];
    
    const bookerIds = [...new Set(filteredOrders.map(o => o.tsoId))];

    const result = bookerIds.map(bookerId => {
        const bookerOrders = filteredOrders.filter(o => o.tsoId === bookerId);
        const bookerName = bookerOrders[0]?.tsoName || 'Unknown';
        
        const perf: PerformanceData = {
            bookerId,
            bookerName,
            totalOrders: bookerOrders.length,
            totalBillingAmount: bookerOrders.reduce((sum, o) => sum + o.totalAmount, 0),
            totalItemsBooked: 0,
            totalLoadInCartons: 0,
            totalLoadInCartonsInteger: 0,
            totalLoadInPieces: 0,
            productLoads: {},
        };
        
        const productTotals = new Map<string, number>(); // productId -> totalPieces
        
        bookerOrders.forEach(order => {
            order.items.forEach(item => {
                const product = products.find(p => p.id === item.productId);
                if (product && product.boxesPerCarton > 0) {
                    const totalPiecesForItem = (Number(item.cartonQuantity) || 0) * product.boxesPerCarton + (Number(item.pieceQuantity) || 0);
                    
                    perf.totalItemsBooked += totalPiecesForItem;
                    
                    const currentPieces = productTotals.get(item.productId) || 0;
                    productTotals.set(item.productId, currentPieces + totalPiecesForItem);
                }
            });
        });
        
        productTotals.forEach((totalPieces, productId) => {
            const product = products.find(p => p.id === productId);
            if (product && product.boxesPerCarton > 0) {
                perf.productLoads[productId] = { totalPieces: totalPieces };
                
                perf.totalLoadInCartons += totalPieces / product.boxesPerCarton;
                perf.totalLoadInCartonsInteger += Math.floor(totalPieces / product.boxesPerCarton);
                perf.totalLoadInPieces += totalPieces % product.boxesPerCarton;
            }
        });
        
        return perf;
    });
    
    return result.sort((a,b) => b.totalBillingAmount - a.totalBillingAmount);
  }, [filteredOrders, products]);
  
  const handleDownloadPdf = async () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    const dateTitle = dateRange?.from && dateRange?.to ? `${format(dateRange.from, 'PP')} to ${format(dateRange.to, 'PP')}` : 'All Time';
    const reportTitle = `Order Booker Performance - ${dateTitle}`;
    await addHeaderWithLogo(doc, reportTitle);
    
    (doc as any).autoTable({
        head: [['S.No.', 'Booker Name', 'Orders', 'Items (Pcs)', 'Product-wise Load', 'Load (Cartons)', 'Billing (Rs.)']],
        body: performanceData.map((d, i) => [
            i + 1,
            d.bookerName,
            d.totalOrders,
            d.totalItemsBooked,
            `${d.totalLoadInCartonsInteger} C, ${d.totalLoadInPieces} P`,
            d.totalLoadInCartons.toFixed(2),
            d.totalBillingAmount.toFixed(2)
        ]),
        startY: 45,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        didDrawPage: () => addReportFooter(doc)
    });

    let finalY = (doc as any).lastAutoTable.finalY || 0;

    if (performanceData.some(d => Object.keys(d.productLoads).length > 0)) {
        if (finalY > 180) doc.addPage();
        
        doc.addPage();
        await addHeaderWithLogo(doc, 'Product-wise Load Details');
        finalY = 45;

        performanceData.forEach(data => {
            if (Object.keys(data.productLoads).length === 0) return;

            const productLoadBody = Object.entries(data.productLoads).map(([productId, loadData], index) => {
                const product = products.find(p => p.id === productId);
                if (!product || !product.boxesPerCarton) return [] as any;
                const cartons = Math.floor(loadData.totalPieces / product.boxesPerCarton);
                const pieces = loadData.totalPieces % product.boxesPerCarton;
                return [index + 1, product.name, cartons, pieces];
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
                    head: [['S.No.', 'Product', 'Cartons', 'Pieces']],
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
    doc.save(`order_booker_performance.pdf`);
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
              Booker Performance
            </CardTitle>
            <CardDescription>Performance metrics for all order bookers for the selected period. Click a row to expand.</CardDescription>
          </div>
          <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={performanceData.length === 0}><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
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
                <TableHead className="text-right">Total Load (Cartons)</TableHead>
                <TableHead className="text-right">Total Billing (Rs.)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {performanceData.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center h-24">No orders found for the selected date.</TableCell></TableRow>
              ) : (
                performanceData.map(data => (
                  <React.Fragment key={data.bookerId}>
                    <TableRow onClick={() => setExpandedRow(expandedRow === data.bookerId ? null : data.bookerId)} className="cursor-pointer hover:bg-muted/50" key={data.bookerId}>
                      <TableCell className="font-medium">{data.bookerName}</TableCell>
                      <TableCell className="text-right">{data.totalOrders}</TableCell>
                      <TableCell className="text-right">{data.totalItemsBooked}</TableCell>
                      <TableCell className="text-right font-medium">{`${data.totalLoadInCartonsInteger} C, ${data.totalLoadInPieces} P`}</TableCell>
                      <TableCell className="text-right">{data.totalLoadInCartons.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">{data.totalBillingAmount.toFixed(2)}</TableCell>
                    </TableRow>
                    {expandedRow === data.bookerId && (
                      <TableRow key={`${data.bookerId}-details`} className="bg-muted/20 hover:bg-muted/30">
                        <TableCell colSpan={6} className="p-0">
                          <div className="p-4">
                            <h4 className="font-semibold mb-2 ml-2 text-primary">Product-wise Load for {data.bookerName}</h4>
                            <div className="rounded-md border bg-background">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>Product</TableHead>
                                    <TableHead className="text-right">Cartons</TableHead>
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
                                      if (!product || !product.boxesPerCarton) return null;
                                      const cartons = Math.floor(loadData.totalPieces / product.boxesPerCarton);
                                      const pieces = loadData.totalPieces % product.boxesPerCarton;
                                      return (
                                        <TableRow key={productId} className="border-none">
                                          <TableCell>{product.name}</TableCell>
                                          <TableCell className="text-right">{cartons}</TableCell>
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
