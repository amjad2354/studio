"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { FileText, Printer, Search, BadgeDollarSign, CreditCard, Loader2, Download } from 'lucide-react';
import type { Delivery } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Badge } from "@/components/ui/badge";
import BillView from '@/components/distributor/BillView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export default function MyDeliveriesLogView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [myDeliveries, setMyDeliveries] = useState<Delivery[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBill, setSelectedBill] = useState<Delivery | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  useEffect(() => {
    const fetchMyDeliveries = async () => {
      if (!currentUser || !currentUser.uid) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const deliveriesQuery = query(
          collection(db, "deliveries"), 
          where("distributorId", "==", currentUser.uid)
        );
        const deliveriesSnapshot = await getDocs(deliveriesQuery);
        const fetchedDeliveries = deliveriesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Delivery));
        
        fetchedDeliveries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        setMyDeliveries(fetchedDeliveries);
      } catch (error) {
        console.error("Error fetching your deliveries:", error);
        toast({ title: "Error", description: "Could not fetch your delivery history.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchMyDeliveries();
  }, [currentUser, toast]);
  
  const handleViewBill = (delivery: Delivery) => {
    setSelectedBill(delivery);
    setIsBillDialogOpen(true);
  };

  const handleDownloadPdf = () => {
    if (!selectedBill) return;
    const input = document.getElementById(`bill-${selectedBill.id}`);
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
        pdf.save(`Bill-${selectedBill.deliveryId || selectedBill.id}.pdf`);
      });
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading your delivery history...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><FileText className="mr-2 h-6 w-6 text-primary" /> My Delivery Log</CardTitle>
        <CardDescription>A record of all deliveries you have made.</CardDescription>
      </CardHeader>
      <CardContent>
        {myDeliveries.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>You have not made any deliveries yet.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Delivery ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Shop Name</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                 <TableHead className="text-center">Payment Type</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {myDeliveries.map((delivery) => (
                <TableRow key={delivery.id}>
                  <TableCell className="font-mono text-xs">{delivery.deliveryId || delivery.id}</TableCell>
                  <TableCell>{new Date(delivery.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-medium">{delivery.shopName || delivery.shopId}</TableCell>
                  <TableCell className="text-right">Rs. {delivery.totalAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-center">
                     <Badge variant={delivery.paymentType === 'credit' ? 'destructive' : 'default'} className="capitalize">
                       {delivery.paymentType === 'credit' ? <CreditCard className="mr-1 h-3 w-3"/> : <BadgeDollarSign className="mr-1 h-3 w-3"/>}
                       {delivery.paymentType}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => handleViewBill(delivery)}>
                      <Printer className="mr-2 h-4 w-4" /> View Bill
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        )}
      </CardContent>
    </Card>

    <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Delivery Bill</DialogTitle>
          </DialogHeader>
          {selectedBill && <BillView delivery={selectedBill} />}
          <DialogFooter className="gap-2 sm:justify-end">
            <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700 no-print">
              <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
            <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90 no-print">
              <Printer className="mr-2 h-4 w-4" /> Print Bill
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="no-print">Close</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
