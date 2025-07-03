
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, TrendingUp, TrendingDown, Loader2, Download } from 'lucide-react';
import type { Order, Shop } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';

interface PaymentReportTabProps {
  storeId: string;
}

interface PaymentSummary {
  totalPaidFromOrders: number;
  totalShopOutstanding: number;
  paymentsByShop: Record<string, { paidFromOrders: number, currentOutstanding: number }>;
}

const addHeader = (doc: jsPDF, title: string) => {
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Laraib Traders', doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Contact: 0341-3551934', doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, doc.internal.pageSize.getWidth() / 2, 27, { align: 'center' });
};

const addFooter = (doc: jsPDF) => {
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const pageSize = doc.internal.pageSize;
      const pgWidth = pageSize.getWidth();
      const pgHeight = pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, pgHeight - 10);
      doc.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - 10, { align: 'right' });
    }
};

export default function PaymentReportTab({ storeId }: PaymentReportTabProps) {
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

        const shopIds = [...new Set(fetchedOrders.map(o => o.shopId))];
        let fetchedShops: Shop[] = [];
        
        if (shopIds.length > 0) {
            const chunkSize = 30;
            for (let i = 0; i < shopIds.length; i += chunkSize) {
                const chunk = shopIds.slice(i, i + chunkSize);
                if (chunk.length > 0) {
                    const shopsQuery = query(collection(db, "shops"), where('__name__', 'in', chunk));
                    const shopsSnapshot = await getDocs(shopsQuery);
                    fetchedShops.push(...shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));
                }
            }
        }
        
        let totalPaid = 0;
        let totalOutstandingOverall = 0;
        const paymentsByShop: Record<string, { paidFromOrders: number, currentOutstanding: number }> = {};

        fetchedOrders.forEach(order => {
          totalPaid += order.amountPaid || 0;
        });

        fetchedShops.forEach(shop => {
            totalOutstandingOverall += shop.outstandingAmount;
            const shopName = shop.name || shop.id || 'Unknown Shop';
            
            const ordersForShop = fetchedOrders.filter(d => d.shopId === shop.id);
            const paidForShop = ordersForShop.reduce((sum, d) => sum + (d.amountPaid || 0), 0);

            if (!paymentsByShop[shopName]) {
                paymentsByShop[shopName] = { paidFromOrders: 0, currentOutstanding: 0 };
            }
            paymentsByShop[shopName].currentOutstanding = shop.outstandingAmount;
            paymentsByShop[shopName].paidFromOrders = paidForShop;
        });
        
        setSummary({ totalPaidFromOrders: totalPaid, totalShopOutstanding: totalOutstandingOverall, paymentsByShop });

      } catch (error) {
        console.error("Error fetching payment data:", error);
        toast({ title: "Error", description: "Could not fetch payment report data for this store.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchDataAndCalculateSummary();
  }, [toast, currentUser, storeId]);
  
  const filteredPaymentsByShop = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.paymentsByShop)
      .filter(([shopName]) => shopName.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort(([, a], [, b]) => b.currentOutstanding - a.currentOutstanding);
  }, [summary, searchTerm]);
  
  const handleDownloadPdf = () => {
    if (!summary) return;
    const doc = new jsPDF('p', 'mm', 'a4');
    addHeader(doc, 'Payment & Receivables Summary');
    
    const summaryText = [
        `Total Amount Paid (from orders): Rs. ${summary.totalPaidFromOrders.toFixed(2)}`,
        `Total Outstanding Balance: Rs. ${summary.totalShopOutstanding.toFixed(2)}`
    ];
    doc.setFontSize(10);
    doc.text(summaryText, 14, 35);

    (doc as any).autoTable({
        head: [['S.No.', 'Shop Name', 'Total Paid (from orders)', 'Current Outstanding Balance']],
        body: filteredPaymentsByShop.map(([shopName, data], i) => [
            i + 1,
            shopName,
            `Rs. ${data.paidFromOrders.toFixed(2)}`,
            `Rs. ${data.currentOutstanding.toFixed(2)}`
        ]),
        startY: 45,
        headStyles: { fontStyle: 'bold', fillColor: [227, 235, 244] },
        columnStyles: {
            0: { cellWidth: 10 },
            2: { halign: 'right' },
            3: { halign: 'right' }
        }
    });

    addFooter(doc);
    doc.save('Payment_Receivables_Report.pdf');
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
                <DollarSign className="mr-2 h-5 w-5 text-primary" /> Payment & Receivables Summary
                </CardTitle>
                <CardDescription>Overview of payments and outstanding amounts for the selected store.</CardDescription>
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
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-red-500 mr-2"/>Total Outstanding</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-red-600">Rs. {summary.totalShopOutstanding.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Receivables by Shop</h3>
             {filteredPaymentsByShop.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No shop data found for this store.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Shop Name</TableHead>
                        <TableHead className="text-right">Total Paid (from orders)</TableHead>
                        <TableHead className="text-right">Current Outstanding Balance</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {filteredPaymentsByShop.map(([shopName, data]) => (
                        <TableRow key={shopName}>
                        <TableCell className="font-medium">{shopName}</TableCell>
                        <TableCell className="text-right">Rs. {data.paidFromOrders.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-semibold text-red-600">Rs. {data.currentOutstanding.toFixed(2)}</TableCell>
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
