
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Loader2, Download, BookOpen, Info, Printer, ShoppingCart } from 'lucide-react';
import type { SubDistributor, Order, Payment, Transaction } from '@/types';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import OrderBillView from '@/components/shared/OrderBillView';

export default function SdLedgerTab() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [selectedSdId, setSelectedSdId] = useState<string>('');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [initialBalance, setInitialBalance] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);

  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  useEffect(() => {
    const fetchSds = async () => {
      setIsLoading(true);
      try {
        const sdsSnap = await getDocs(query(collection(db, 'sds'), orderBy('name')));
        setSds(sdsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));
      } catch (error) {
        toast({ title: 'Error', description: 'Failed to fetch Sub Distributors.', variant: 'destructive' });
      }
      setIsLoading(false);
    };
    fetchSds();
  }, [toast]);

  const generateLedger = useCallback(async (sdId: string) => {
    if (!sdId) return;
    setIsLedgerLoading(true);
    try {
      const selectedSd = sds.find(s => s.id === sdId);
      if (!selectedSd) {
        toast({ title: 'Error', description: 'Selected SD not found.', variant: 'destructive' });
        return;
      }

      const ordersQuery = query(collection(db, 'orders'), where('sdId', '==', sdId));
      const paymentsQuery = query(collection(db, 'manualPayments'), where('shopId', '==', sdId));
      const entriesQuery = query(collection(db, 'ledgerEntries'), where('sdId', '==', sdId));

      const [ordersSnap, paymentsSnap, entriesSnap] = await Promise.all([getDocs(ordersQuery), getDocs(paymentsQuery), getDocs(entriesQuery)]);

      const orderTransactions: Omit<Transaction, 'balance'>[] = ordersSnap.docs.map(d => {
        const order = { id: d.id, ...d.data() } as Order;
        const totalReturnValue = (order.returnedItems || []).reduce((acc, item) => acc + (item.unitPrice * item.returnedQuantity), 0);
        return {
          id: d.id, date: new Date(order.date), type: 'Order',
          details: `Order #${order.orderId}`,
          debit: order.totalAmount, credit: order.amountPaid,
          orderObject: order,
          returns: totalReturnValue,
        };
      });

      const paymentTransactions: Omit<Transaction, 'balance'>[] = paymentsSnap.docs.map(d => {
        const payment = d.data() as Payment;
        return {
          id: d.id, date: new Date(payment.date), type: 'Payment',
          details: `Manual Payment (${payment.paymentMethod})`,
          debit: 0, credit: payment.amount,
        };
      });
      
      const entryTransactions: Omit<Transaction, 'balance'>[] = entriesSnap.docs.map(d => {
        const entry = d.data() as any;
        return {
            id: d.id,
            date: new Date(entry.date),
            type: entry.type || 'Ledger Entry',
            details: entry.notes || entry.type || 'Ledger Entry',
            debit: entry.invoiceValue > 0 ? entry.invoiceValue : 0,
            credit: entry.invoiceValue < 0 ? Math.abs(entry.invoiceValue) : 0,
            balance: 0
        };
      });

      const returnTransactions: Omit<Transaction, 'balance'>[] = orderTransactions
        .filter(ot => (ot as any).returns > 0)
        .map(ot => ({
            id: `${ot.id}-return`, date: ot.date, type: 'Return',
            details: `Return for Order #${ot.orderObject?.orderId}`,
            debit: 0, credit: (ot as any).returns
        }));

      const allTransactions = [...orderTransactions, ...paymentTransactions, ...entryTransactions, ...returnTransactions].sort((a, b) => a.date.getTime() - b.date.getTime());
      
      let runningBalance = selectedSd.outstandingAmount;
      const reversedFinalTransactions = allTransactions.slice().reverse();
      
      const transactionsWithBalance = reversedFinalTransactions.map(t => {
          const balanceBefore = runningBalance;
          runningBalance = runningBalance - t.debit + t.credit;
          return { ...t, balance: balanceBefore };
      }).reverse();

      setInitialBalance(runningBalance);
      setTransactions(transactionsWithBalance as Transaction[]);

    } catch (error) {
      console.error("Ledger generation error:", error);
      toast({ title: 'Error', description: 'Failed to generate ledger for this SD.', variant: 'destructive' });
    }
    setIsLedgerLoading(false);
  }, [sds, toast]);

  useEffect(() => {
    if (selectedSdId) {
      generateLedger(selectedSdId);
    } else {
      setTransactions([]);
    }
  }, [selectedSdId, generateLedger]);
  
  const handleViewBill = (order: Order) => {
    setSelectedOrderBill(order);
    setIsBillDialogOpen(true);
  };
  
  const handleDownloadLedger = () => {
    const sd = sds.find(s => s.id === selectedSdId);
    if (!sd) return;
    
    const doc = new jsPDF();
    addReportHeader(doc, `Ledger for ${sd.name}`);
    
    doc.setFontSize(10);
    doc.text(`Initial Balance: Rs. ${initialBalance.toFixed(2)}`, 14, 40);

    (doc as any).autoTable({
        head: [['Date', 'Details', 'Debit', 'Credit', 'Balance']],
        body: transactions.map(t => [
            t.date.toLocaleDateString(),
            t.details,
            `Rs. ${t.debit.toFixed(2)}`,
            `Rs. ${t.credit.toFixed(2)}`,
            `Rs. ${t.balance.toFixed(2)}`
        ]),
        startY: 45,
        headStyles: getHeadStyles(),
        theme: 'striped',
        columnStyles: { 2: { halign: 'right'}, 3: { halign: 'right'}, 4: { halign: 'right'}}
    });
    
    addReportFooter(doc);
    doc.save(`ledger_${sd.name}.pdf`);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-xl font-headline flex items-center">
                <BookOpen className="mr-2 h-5 w-5 text-primary" /> Sub Distributor Ledger
              </CardTitle>
              <CardDescription>View the detailed transaction history and running balance for an SD.</CardDescription>
            </div>
            <Button onClick={handleDownloadLedger} size="sm" variant="outline" disabled={transactions.length === 0}>
              <Download className="mr-2 h-4 w-4" /> Download Ledger
            </Button>
          </div>
          <div className="pt-4 max-w-sm">
            <Select onValueChange={setSelectedSdId} value={selectedSdId} disabled={isLoading}>
              <SelectTrigger>
                <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder={isLoading ? 'Loading...' : 'Select an SD'} />
              </SelectTrigger>
              <SelectContent>
                {sds.map(sd => <SelectItem key={sd.id} value={sd.id}>{sd.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLedgerLoading ? (
            <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
          ) : !selectedSdId ? (
            <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground bg-muted/50 rounded-lg">
                <Info className="h-12 w-12 mb-4" />
                <p className="text-lg font-semibold">Please select a Sub Distributor.</p>
                <p>The ledger will be displayed here.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="bg-muted/50 font-semibold">
                    <TableCell colSpan={4} className="text-right">Opening Balance</TableCell>
                    <TableCell className="text-right">Rs. {initialBalance.toFixed(2)}</TableCell>
                </TableRow>
                {transactions.map(t => (
                  <TableRow key={t.id}>
                    <TableCell>{t.date.toLocaleDateString()}</TableCell>
                    <TableCell>
                      {t.orderObject ? (
                        <Button variant="link" className="p-0 h-auto" onClick={() => handleViewBill(t.orderObject!)}>
                          {t.details}
                        </Button>
                      ) : t.details }
                    </TableCell>
                    <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                    <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                    <TableCell className="text-right font-medium">Rs. {t.balance.toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle></DialogHeader>
          {selectedOrderBill && <OrderBillView order={selectedOrderBill} />}
          <DialogFooter className="gap-2 sm:justify-end no-print">
            <DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

