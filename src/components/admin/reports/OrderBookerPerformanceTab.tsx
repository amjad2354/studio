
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, startOfDay, endOfDay } from "date-fns";
import { cn } from "@/lib/utils";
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

  const [date, setDate] = useState<Date | undefined>(new Date());
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  useEffect(() => {
    const fetchProducts = async () => {
        if (!currentUser) return;
        try {
            const productsSnapshot = await getDocs(collection(db, "products"));
            setProducts(productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
        } catch (error) {
            toast({ title: "Error", description: "Could not fetch products data.", variant: "destructive" });
        }
    }
    fetchProducts();
  }, [toast, currentUser]);

  useEffect(() => {
    if (!date || !currentUser) return;
    const fetchOrdersForDate = async () => {
      setIsLoading(true);
      try {
        const startDate = startOfDay(date).toISOString();
        const endDate = endOfDay(date).toISOString();

        const ordersQuery = query(
            collection(db, "orders"), 
            where("date", ">=", startDate),
            where("date", "<=", endDate)
        );
        const ordersSnapshot = await getDocs(ordersQuery);
        setOrders(ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch orders for the selected date.", variant: "destructive" });
        setOrders([]);
      }
      setIsLoading(false);
    };
    fetchOrdersForDate();
  }, [date, toast, currentUser]);
  
  const performanceData = useMemo((): PerformanceData[] => {
    if (orders.length === 0 || products.length === 0) return [];
    
    // Step 1: Aggregate data per booker
    const dataByBooker = new Map<string, Omit<PerformanceData, 'totalLoadInBoxes' | 'totalLoadInBoxesInteger' | 'totalLoadInPieces'>>();

    orders.forEach(order => {
        let bookerData = dataByBooker.get(order.orderBookerId);
        if (!bookerData) {
            bookerData = {
                bookerId: order.orderBookerId,
                bookerName: order.orderBookerName || 'Unknown',
                totalOrders: 0,
                totalItemsBooked: 0,
                totalBillingAmount: 0,
                productLoads: {}
            };
        }

        bookerData.totalOrders += 1;
        bookerData.totalBillingAmount += order.totalAmount;

        order.items.forEach(item => {
            const product = products.find(p => p.id === item.productId);
            if (!product) return;
            
            const piecesPerBox = product.piecesPerBox || 1;
            const totalPiecesForItem = (Number(item.boxQuantity) || 0) * piecesPerBox + (Number(item.pieceQuantity) || 0);

            bookerData.totalItemsBooked += totalPiecesForItem;
            
            if (!bookerData.productLoads[item.productId]) {
                bookerData.productLoads[item.productId] = { totalPieces: 0 };
            }
            bookerData.productLoads[item.productId].totalPieces += totalPiecesForItem;
        });

        dataByBooker.set(order.orderBookerId, bookerData);
    });
    
    // Step 2: Calculate final load metrics from aggregated data
    const finalData: PerformanceData[] = Array.from(dataByBooker.values()).map(bookerAgg => {
        let totalLoadInBoxesInteger = 0;
        let totalLoadInPieces = 0;
        let totalLoadDecimal = 0;

        Object.entries(bookerAgg.productLoads).forEach(([productId, loadData]) => {
            const product = products.find(p => p.id === productId);
            if (product && product.piecesPerBox > 0) {
                const piecesPerBox = product.piecesPerBox;
                totalLoadInBoxesInteger += Math.floor(loadData.totalPieces / piecesPerBox);
                totalLoadInPieces += loadData.totalPieces % piecesPerBox;
                totalLoadDecimal += loadData.totalPieces / piecesPerBox;
            } else if (product) {
                // Handle items that don't have a box concept
                totalLoadInPieces += loadData.totalPieces;
            }
        });

        return {
            ...bookerAgg,
            totalLoadInBoxes: totalLoadDecimal,
            totalLoadInBoxesInteger,
            totalLoadInPieces,
        };
    });

    return finalData.sort((a,b) => b.totalBillingAmount - a.totalBillingAmount);
  }, [orders, products]);
  
  const handleDownloadPdf = () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    const reportTitle = `Order Booker Performance - ${date ? format(date, 'PPP') : ''}`;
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
    doc.save(`order_booker_performance_${date ? format(date, 'yyyy-MM-dd') : ''}.pdf`);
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
              Daily Booker Performance
            </CardTitle>
            <CardDescription>Performance metrics for all order bookers for the selected day. Click a row to expand.</CardDescription>
          </div>
          <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={performanceData.length === 0}><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
        </div>
        <div className="pt-4 no-print">
          <Popover>
            <PopoverTrigger asChild>
              <Button id="date" variant={"outline"} className={cn("w-[240px] justify-start text-left font-normal", !date && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date ? format(date, "PPP") : <span>Pick a date</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar initialFocus mode="single" selected={date} onSelect={setDate} />
            </PopoverContent>
          </Popover>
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
