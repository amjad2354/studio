"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, TrendingUp, TrendingDown, Loader2, Download } from 'lucide-react';
import type { Order, Shop } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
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
  
  const handleDownloadPdf = () => {
    const input = document.getElementById('payment-report-card');
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');

      const header = document.createElement('div');
      header.className = 'text-center p-4';
      header.innerHTML = `
        <h1 class="text-2xl font-bold">Laraib Traders</h1>
        <p class="text-sm">Contact: 0341-3551934</p>
      `;
      input.prepend(header);

      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
        header.remove();
        elementsToHide.forEach(el => (el as HTMLElement).style.display = '');

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgProps = pdf.getImageProperties(imgData);
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

        const pageCount = pdf.internal.getNumberOfPages();
        const date = new Date();
        const footerText1 = `Generated on: ${date.toLocaleString()}`;
        const footerText2 = "This is a system-generated document.";

        for (let i = 1; i <= pageCount; i++) {
            pdf.setPage(i);
            const pageSize = pdf.internal.pageSize;
            const pgWidth = pageSize.getWidth();
            const pgHeight = pageSize.getHeight();
            pdf.setFontSize(8);
            pdf.setTextColor(150);
            pdf.text(footerText1, 14, pgHeight - 10);
            pdf.text(footerText2, pgWidth / 2, pgHeight - 10, { align: 'center' });
        }

        pdf.save('Payment_Receivables_Report.pdf');
      });
    }
  };


  if (isLoading || !summary) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading payment report...</p></div>;
  }

  const filteredPaymentsByShop = Object.entries(summary.paymentsByShop)
    .filter(([shopName]) => shopName.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort(([, a], [, b]) => b.currentOutstanding - a.currentOutstanding);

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
             <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline">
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
