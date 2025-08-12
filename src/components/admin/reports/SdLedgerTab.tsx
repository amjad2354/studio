
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Loader2, Download, BookOpen, Info, Printer, ShoppingCart, Wallet } from 'lucide-react';
import type { SubDistributor, Order, Payment, Transaction, LedgerEntry, Product, Company } from '@/types';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import OrderBillView from '@/components/shared/OrderBillView';
import { format, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

interface GroupedTransaction {
    date: string;
    ledgerEntries: LedgerEntry[];
    orders: Order[];
}

export default function SdLedgerTab() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedSdId, setSelectedSdId] = useState<string>('');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [initialBalance, setInitialBalance] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);

  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [sdsSnap, productsSnap, companiesSnap] = await Promise.all([
            getDocs(query(collection(db, 'sds'), orderBy('name'))),
            getDocs(collection(db, "products")),
            getDocs(collection(db, "companies")),
        ]);
        setSds(sdsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));
        setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
        setCompanies(companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company)));

      } catch (error) {
        toast({ title: 'Error', description: 'Failed to fetch Sub Distributors.', variant: 'destructive' });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);
  
  const groupedTransactions = useMemo(() => {
    const grouped = new Map<string, GroupedTransaction>();

    transactions.forEach(t => {
      const dateStr = t.date.toISOString().split('T')[0];
      if (!grouped.has(dateStr)) {
        grouped.set(dateStr, {
          date: dateStr,
          ledgerEntries: [],
          orders: []
        });
      }
      const group = grouped.get(dateStr)!;

      if (t.type === 'Order' && t.orderObject) {
        group.orders.push(t.orderObject);
      } else if (t.ledgerEntryObject) {
        group.ledgerEntries.push(t.ledgerEntryObject);
      }
    });
    
    // Enrich orders with running wallet balance
    const reversedTransactions = [...transactions].reverse();
    let runningWalletBalance = sds.find(s => s.id === selectedSdId)?.walletBalance || 0;

    reversedTransactions.forEach(t => {
        if (t.orderObject) {
            t.orderObject.walletBalanceAfter = runningWalletBalance;
            const amountPaidFromWallet = (t.orderObject.amountPaid || 0) - (t.orderObject.previousSDBalance ? 0 : (t.orderObject.amountPaid - t.orderObject.outstandingAmountForThisOrder)); // Simplified logic, might need refinement
            runningWalletBalance += amountPaidFromWallet;
        }
    });


    return Array.from(grouped.values()).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, sds, selectedSdId]);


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
        const entry = {id: d.id, ...d.data()} as LedgerEntry;
        return {
            id: d.id,
            date: new Date(entry.date),
            type: entry.type || 'Ledger Entry',
            details: entry.notes || entry.type || 'Ledger Entry',
            debit: entry.invoiceValue && entry.invoiceValue > 0 ? entry.invoiceValue : 0,
            credit: entry.invoiceValue && entry.invoiceValue < 0 ? Math.abs(entry.invoiceValue) : 0,
            ledgerEntryObject: entry,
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

    const doc = new jsPDF('l', 'mm', 'a4');
    addReportHeader(doc, `Ledger for ${sd.name}`);
    let finalY = 40;

    groupedTransactions.forEach(({ date, ledgerEntries, orders }) => {
        if (finalY > 180) {
            doc.addPage();
            addReportHeader(doc, `Ledger for ${sd.name}`);
            finalY = 40;
        }

        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text(`Date: ${format(startOfDay(new Date(date)), 'PPP')}`, 14, finalY);
        finalY += 8;

        if (ledgerEntries.length > 0) {
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.text('Invoices & Adjustments', 14, finalY);
            finalY += 2;
            (doc as any).autoTable({
                startY: finalY,
                head: [['Company', 'Product', 'New Amount', 'Trade Offer', 'Claim Adj.', 'Invoice Value']],
                body: ledgerEntries.map(e => [
                    e.companyName,
                    e.productName,
                    `Rs. ${(e.newAmount || 0).toFixed(2)}`,
                    `${e.tradeOfferValue} (${e.tradeOfferType})`,
                    `Rs. ${(e.claimAdjustment || 0).toFixed(2)}`,
                    `Rs. ${(e.invoiceValue || 0).toFixed(2)}`
                ]),
                headStyles: getHeadStyles(),
                theme: 'striped',
                columnStyles: { 2: { halign: 'right'}, 3: { halign: 'center'}, 4: { halign: 'right'}, 5: { halign: 'right'}}
            });
            finalY = (doc as any).lastAutoTable.finalY + 8;
        }
        
        if (orders.length > 0) {
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.text('Sales Orders', 14, finalY);
            finalY += 2;
            (doc as any).autoTable({
                startY: finalY,
                head: [['Order #', 'Value', 'Paid', 'Outstanding', 'Wallet Balance']],
                body: orders.map(o => [
                    o.orderId,
                    `Rs. ${o.totalAmount.toFixed(2)}`,
                    `Rs. ${o.amountPaid.toFixed(2)}`,
                    `Rs. ${o.outstandingAmountForThisOrder.toFixed(2)}`,
                    `Rs. ${(o.walletBalanceAfter || 0).toFixed(2)}`,
                ]),
                headStyles: getHeadStyles(),
                theme: 'striped',
                columnStyles: { 1: { halign: 'right'}, 2: { halign: 'right'}, 3: { halign: 'right'}, 4: {halign: 'right'}}
            });
            finalY = (doc as any).lastAutoTable.finalY + 8;
        }
    });
    
    addReportFooter(doc);
    doc.save(`ledger_${sd.name}.pdf`);
  };

  const getProductLoad = (order: Order) => {
    let totalBoxes = 0;
    let totalPieces = 0;
    order.items.forEach(item => {
        totalBoxes += item.boxQuantity;
        totalPieces += item.pieceQuantity;
    });
    return `${totalBoxes} B, ${totalPieces} P`;
  }

  const selectedSd = useMemo(() => sds.find(s => s.id === selectedSdId), [sds, selectedSdId]);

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
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div className="space-y-2">
                <Label>Select Sub Distributor</Label>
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
            {selectedSd && (
                <Card className="bg-muted/50 shadow-inner">
                    <CardHeader className="p-3 flex-row items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2"><Wallet className="text-green-600"/> Wallet Balance</CardTitle>
                        <p className="text-xl font-bold text-green-600">Rs. {(selectedSd.walletBalance || 0).toFixed(2)}</p>
                    </CardHeader>
                </Card>
            )}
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
            <div className="space-y-6">
              {groupedTransactions.map(({ date, ledgerEntries, orders }) => (
                <Card key={date} className="shadow-md">
                  <CardHeader className="bg-muted/50">
                    <CardTitle>{format(startOfDay(new Date(date)), 'eeee, dd MMMM yyyy')}</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className={cn(!ledgerEntries.length && "lg:col-span-2")}>
                      {orders.length > 0 && (
                        <div>
                          <h4 className="font-semibold mb-2 text-primary">Sales Orders</h4>
                          <Table>
                             <TableHeader>
                              <TableRow>
                                <TableHead>Order #</TableHead>
                                <TableHead className="text-right">Order Value</TableHead>
                                <TableHead className="text-right">Product Load</TableHead>
                                <TableHead className="text-right">Wallet Balance</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {orders.map(o => (
                                 <TableRow key={o.id}>
                                  <TableCell>
                                      <Button variant="link" className="p-0 h-auto" onClick={() => handleViewBill(o)}>{o.orderId}</Button>
                                  </TableCell>
                                  <TableCell className="text-right">Rs. {o.totalAmount.toFixed(2)}</TableCell>
                                  <TableCell className="text-right">{getProductLoad(o)}</TableCell>
                                  <TableCell className="text-right font-semibold text-green-600">Rs. {(o.walletBalanceAfter || 0).toFixed(2)}</TableCell>
                                 </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                     <div className={cn(!orders.length && "lg:col-span-2")}>
                        {ledgerEntries.length > 0 && (
                          <div>
                            <h4 className="font-semibold mb-2 text-primary">Invoices & Adjustments</h4>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Company</TableHead>
                                  <TableHead>Product</TableHead>
                                  <TableHead className="text-right">Invoice Value</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {ledgerEntries.map(e => (
                                  <TableRow key={e.id}>
                                    <TableCell>{e.companyName}</TableCell>
                                    <TableCell>{e.productName}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs. {(e.invoiceValue || 0).toFixed(2)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                    </div>

                    {(orders.length === 0 && ledgerEntries.length === 0) && (
                        <p className="text-muted-foreground text-center col-span-2">No transactions recorded for this day.</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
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
