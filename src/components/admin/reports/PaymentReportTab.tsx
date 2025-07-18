
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, TrendingUp, Loader2, Download, Search } from 'lucide-react';
import type { Order } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";

interface PaymentReportTabProps {
  storeId: string;
  dateRange?: DateRange;
}

interface PaymentSummary {
  totalPaidFromOrders: number;
  paymentsByShop: Record<string, { paidFromOrders: number }>;
}

export default function PaymentReportTab({ storeId, dateRange }: PaymentReportTabProps) {
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    if (!currentUser || !storeId) return;

    const fetchDataAndCalculateSummary = async () => {
      setIsLoading(true);
      try {
        const ordersQuery = query(collection(db, "orders"), where("storeId", "==", storeId));
        const ordersSnapshot = await getDocs(ordersQuery);
        const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
        
        const filteredOrders = fetchedOrders.filter(o => {
            const orderDate = new Date(o.date);
            return dateRange?.from && dateRange?.to ? isWithinInterval(orderDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;
        });

        let totalPaid = 0;
        const paymentsByShop: Record<string, { paidFromOrders: number }> = {};

        filteredOrders.forEach(order => {
          totalPaid += order.amountPaid || 0;
          const shopName = order.shopName || order.shopId || 'Unknown Shop';
            
          if (!paymentsByShop[shopName]) {
              paymentsByShop[shopName] = { paidFromOrders: 0 };
          }
          paymentsByShop[shopName].paidFromOrders += order.amountPaid || 0;
        });
        
        setSummary({ totalPaidFromOrders: totalPaid, paymentsByShop });

      } catch (error) {
        console.error("Error fetching payment data:", error);
        toast({ title: "Error", description: "Could not fetch payment report data for this store.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchDataAndCalculateSummary();
  }, [toast, currentUser, storeId, dateRange]);
  
  const filteredPaymentsByShop = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.paymentsByShop)
      .filter(([shopName, data]) => shopName.toLowerCase().includes(searchTerm.toLowerCase()) && data.paidFromOrders > 0)
      .sort(([, dataA], [, dataB]) => dataB.paidFromOrders - dataA.paidFromOrders);
  }, [summary, searchTerm]);
  
  const handleDownloadPdf = () => {
    if (!summary) return;
    const doc = new jsPDF('p', 'mm', 'a4');
    const dateTitle = dateRange?.from && dateRange?.to ? `${format(dateRange.from, 'PP')} to ${format(dateRange.to, 'PP')}` : 'All Time';
    addReportHeader(doc, `Payments Received from Orders - ${dateTitle}`);
    
    const summaryText = [
        `Total Amount Paid (from orders): Rs. ${summary.totalPaidFromOrders.toFixed(2)}`,
    ];
    doc.setFontSize(10);
    doc.text(summaryText, 14, 40);

    (doc as any).autoTable({
        head: [['S.No.', 'Shop Name', 'Total Paid (from orders)']],
        body: filteredPaymentsByShop.map(([shopName, data], i) => [
            i + 1,
            shopName,
            `Rs. ${data.paidFromOrders.toFixed(2)}`,
        ]),
        startY: 50,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        columnStyles: {
            0: { cellWidth: 10 },
        },
        didDrawPage: () => addReportFooter(doc),
    });

    addReportFooter(doc);
    doc.save('Order_Payments_Report.pdf');
  };

  if (isLoading || !summary) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading payment report...</p></div>;
  }

  return (
    <Card id="payment-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
            <div>
                <CardTitle className="text-xl font-headline flex items-center">
                <DollarSign className="mr-2 h-5 w-5 text-primary" /> Payments from Orders
                </CardTitle>
                <CardDescription>Overview of payments collected at the time of order creation.</CardDescription>
            </div>
             <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline" disabled={filteredPaymentsByShop.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
        </div>
         <div className="pt-4 no-print">
             <Input 
                placeholder="Search by shop name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="max-w-sm"
                leftIcon={Search}
            />
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingUp className="text-green-500 mr-2"/>Total Amount Paid</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-green-600">Rs. {summary.totalPaidFromOrders.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Payments by Shop</h3>
             {filteredPaymentsByShop.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No payments from orders found for this period.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Shop Name</TableHead>
                        <TableHead className="text-right">Total Paid (from orders)</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {filteredPaymentsByShop.map(([shopName, data]) => (
                        <TableRow key={shopName}>
                        <TableCell className="font-medium">{shopName}</TableCell>
                        <TableCell className="text-right font-semibold text-green-600">Rs. {data.paidFromOrders.toFixed(2)}</TableCell>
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
