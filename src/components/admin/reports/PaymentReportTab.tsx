
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, TrendingUp, TrendingDown, Loader2, Download } from 'lucide-react';
import type { Delivery, Shop } from '@/types';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Input } from '@/components/ui/input';

interface PaymentSummary {
  totalPaidFromDeliveries: number;
  totalShopOutstanding: number;
  paymentsByShop: Record<string, { paidFromDeliveries: number, currentOutstanding: number }>;
}

export default function PaymentReportTab() {
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchDataAndCalculateSummary = async () => {
      setIsLoading(true);
      try {
        const deliveriesSnapshot = await getDocs(collection(db, "deliveries"));
        const fetchedDeliveries = deliveriesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Delivery));

        const shopsSnapshot = await getDocs(collection(db, "shops"));
        const fetchedShops = shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop));

        let totalPaid = 0;
        let totalOutstandingOverall = 0;
        const paymentsByShop: Record<string, { paidFromDeliveries: number, currentOutstanding: number }> = {};

        fetchedDeliveries.forEach(delivery => {
          totalPaid += delivery.amountPaid || 0;
          // Paid amounts will be added to shops later
        });

        fetchedShops.forEach(shop => {
            totalOutstandingOverall += shop.outstandingAmount;
            const shopName = shop.name || shop.id || 'Unknown Shop';
            
            const deliveriesForShop = fetchedDeliveries.filter(d => d.shopId === shop.id);
            const paidForShop = deliveriesForShop.reduce((sum, d) => sum + (d.amountPaid || 0), 0);

            if (!paymentsByShop[shopName]) {
                paymentsByShop[shopName] = { paidFromDeliveries: 0, currentOutstanding: 0 };
            }
            paymentsByShop[shopName].currentOutstanding = shop.outstandingAmount;
            paymentsByShop[shopName].paidFromDeliveries = paidForShop;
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
  
  const handleDownloadPdf = () => {
    const input = document.getElementById('payment-report-card');
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');

      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
        elementsToHide.forEach(el => (el as HTMLElement).style.display = '');

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgProps = pdf.getImageProperties(imgData);
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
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
                <CardDescription>Overview of payments and outstanding amounts. Summary cards show overall totals.</CardDescription>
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
                    <CardTitle className="text-base font-medium flex items-center"><TrendingUp className="text-green-500 mr-2"/>Total Amount Paid (Overall)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-green-600">Rs. {summary.totalPaidFromDeliveries.toFixed(2)}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-red-500 mr-2"/>Total Outstanding (Overall)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-red-600">Rs. {summary.totalShopOutstanding.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Receivables by Shop</h3>
             {filteredPaymentsByShop.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No shop data found for the current search.</p>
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
                    {filteredPaymentsByShop.map(([shopName, data]) => (
                        <TableRow key={shopName}>
                        <TableCell className="font-medium">{shopName}</TableCell>
                        <TableCell className="text-right">Rs. {data.paidFromDeliveries.toFixed(2)}</TableCell>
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
