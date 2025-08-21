
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Loader2, Download, BookOpen, Info, Printer, ShoppingCart, Wallet, PlusCircle, CalendarIcon, Building2, Package } from 'lucide-react';
import type { SubDistributor, Order, Payment, Transaction, LedgerEntry, Product, Company } from '@/types';
import { collection, getDocs, query, orderBy, where, runTransaction, doc, addDoc } from 'firebase/firestore';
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
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

interface GroupedTransaction {
    date: string;
    ledgerEntries: LedgerEntry[];
    orders: Order[];
}

const initialTransactionData: Omit<LedgerEntry, 'id' | 'sdId' | 'sdName' | 'recordedById' | 'recordedByName' | 'balanceAfter' | 'companyName' | 'productName'> = {
    date: new Date().toISOString(),
    type: 'Invoice',
    amount: 0,
    newAmount: 0,
    tradeOfferType: 'Percentage',
    tradeOfferValue: 0,
    claimAdjustment: 0,
    invoiceValue: 0,
    companyId: '',
    productId: '',
    productPrice: 0,
    notes: '',
    slipNo: '',
    easypaisaId: '',
    chequeNo: '',
    bankName: '',
};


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
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
  
  const [isTransactionDialogOpen, setIsTransactionDialogOpen] = useState(false);
  const [selectedSdForTransaction, setSelectedSdForTransaction] = useState<SubDistributor | null>(null);
  const [transactionFormData, setTransactionFormData] = useState(initialTransactionData);
  
  // Calculated fields state
  const [claimAdjustment, setClaimAdjustment] = useState(0);
  const [invoiceValue, setInvoiceValue] = useState(0);
  const [boxesWithOffer, setBoxesWithOffer] = useState(0);
  const [boxesWithoutOffer, setBoxesWithoutOffer] = useState(0);
  
  const fetchData = useCallback(async () => {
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
    }, [toast]);
    
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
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
      const paymentsQuery = query(collection(db, 'manualPayments'), where('sdId', '==', sdId));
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
            debit: entry.type !== 'Amount Received' ? (entry.invoiceValue || 0) : 0,
            credit: entry.type === 'Amount Received' ? (entry.amount || 0) : 0,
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

    const tableStyles = {
        headStyles: { ...getHeadStyles(), halign: 'center', valign: 'middle' },
        bodyStyles: { halign: 'center', valign: 'middle' },
        theme: 'striped',
    };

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
                ...tableStyles,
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
                ...tableStyles,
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

  const filteredProducts = useMemo(() => {
    if (!transactionFormData.companyId) return [];
    return products.filter(p => p.companyId === transactionFormData.companyId);
}, [products, transactionFormData.companyId]);

useEffect(() => {
    if (transactionFormData.type !== 'Invoice') {
        setClaimAdjustment(0);
        setInvoiceValue(0);
        setBoxesWithOffer(0);
        setBoxesWithoutOffer(0);
        return;
    }
    const { newAmount, tradeOfferType, tradeOfferValue, productId } = transactionFormData;
    const product = products.find(p => p.id === productId);
    let adjustment = 0;

    if (tradeOfferType === 'Percentage') {
        adjustment = newAmount * (tradeOfferValue / 100);
    } else if (tradeOfferType === 'Fixed') {
        adjustment = tradeOfferValue;
    } else if (tradeOfferType === 'Per Box' && product && product.pricePerBox > 0) {
        const boxes = newAmount / product.pricePerBox;
        adjustment = boxes * tradeOfferValue;
    } else {
        adjustment = 0;
    }

    setClaimAdjustment(adjustment);
    const finalInvoiceValue = newAmount + adjustment;
    setInvoiceValue(finalInvoiceValue);

    if (product && product.pricePerBox > 0) {
        setBoxesWithOffer(finalInvoiceValue / product.pricePerBox);
        setBoxesWithoutOffer(newAmount / product.pricePerBox);
    } else {
        setBoxesWithOffer(0);
        setBoxesWithoutOffer(0);
    }

}, [transactionFormData, products]);

const handleOpenTransactionDialog = (sd: SubDistributor) => {
    setSelectedSdForTransaction(sd);
    setTransactionFormData(initialTransactionData);
    setIsTransactionDialogOpen(true);
};

const handleTransactionSubmit = async () => {
    if (!selectedSdForTransaction || !currentUser) return;
    setIsSubmitting(true);
    try {
        await runTransaction(db, async (transaction) => {
            const sdRef = doc(db, "sds", selectedSdForTransaction.id);
            const sdDoc = await transaction.get(sdRef);
            if (!sdDoc.exists()) {
                throw new Error("Sub-Distributor not found.");
            }

            const sdData = sdDoc.data() as SubDistributor;
            
            let newWalletBalance = sdData.walletBalance || 0;
            let newOutstanding = sdData.outstandingAmount || 0;

            if (transactionFormData.type === 'Invoice') {
                newWalletBalance += invoiceValue;
            } else if (transactionFormData.type === 'Amount Received') {
                newOutstanding -= transactionFormData.amount;
            }

            transaction.update(sdRef, { 
                walletBalance: newWalletBalance,
                outstandingAmount: newOutstanding
            });
            
            const selectedCompany = companies.find(c => c.id === transactionFormData.companyId);
            const selectedProduct = products.find(p => p.id === transactionFormData.productId);

            const newEntryData: Omit<LedgerEntry, 'id'> = {
                ...transactionFormData,
                sdId: selectedSdForTransaction.id,
                sdName: selectedSdForTransaction.name,
                date: new Date(transactionFormData.date).toISOString(),
                recordedById: currentUser.uid,
                recordedByName: currentUser.displayName || '',
                companyName: selectedCompany?.name || '',
                productName: selectedProduct?.name || '',
                claimAdjustment: transactionFormData.type === 'Invoice' ? claimAdjustment : 0,
                invoiceValue: transactionFormData.type === 'Invoice' ? invoiceValue : 0,
                balanceAfter: 0, 
            };

            const newEntryRef = doc(collection(db, 'ledgerEntries'));
            transaction.set(newEntryRef, newEntryData);
        });

        toast({ title: "Success", description: "Ledger entry added and balances updated." });

        await fetchData(); // Full refresh
        if(selectedSdId === selectedSdForTransaction.id) {
            await generateLedger(selectedSdForTransaction.id);
        }

        setIsTransactionDialogOpen(false);
    } catch (error: any) {
        toast({ title: "Error", description: `Failed to add transaction: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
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
                 <div className="flex justify-end items-center gap-2 mb-2">
                    <Button size="sm" onClick={() => handleOpenTransactionDialog(selectedSd!)}><PlusCircle className="mr-2 h-4 w-4" /> Add Transaction</Button>
                </div>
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
                                  <TableHead>Type</TableHead>
                                  <TableHead>Details</TableHead>
                                  <TableHead className="text-right">Amount</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {ledgerEntries.map(e => (
                                  <TableRow key={e.id}>
                                    <TableCell>{e.type}</TableCell>
                                    <TableCell>{e.type === 'Invoice' ? `${e.companyName} - ${e.productName}` : e.notes}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs. {(e.invoiceValue || e.amount || 0).toFixed(2)}</TableCell>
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
      
      <Dialog open={isTransactionDialogOpen} onOpenChange={setIsTransactionDialogOpen}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>New Transaction for {selectedSdForTransaction?.name}</DialogTitle></DialogHeader>
            <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-2">
                <div><Label>Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start"><CalendarIcon className="mr-2 h-4 w-4"/>{transactionFormData.date ? format(new Date(transactionFormData.date), "PPP") : "Select date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={new Date(transactionFormData.date)} onSelect={(d) => setTransactionFormData(p => ({...p, date: d?.toISOString() || ''}))} /></PopoverContent></Popover></div>
                <div><Label>Transaction Type</Label><Select value={transactionFormData.type} onValueChange={(v) => setTransactionFormData(p => ({...p, type: v as any}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Invoice">Invoice / Trade Offer</SelectItem><SelectItem value="Amount Received">Amount Received</SelectItem></SelectContent></Select></div>
                
                {transactionFormData.type === 'Invoice' ? (
                    <>
                        <div><Label>New Amount (Rs.)</Label><Input type="number" value={transactionFormData.newAmount} onChange={(e) => setTransactionFormData(p => ({...p, newAmount: parseFloat(e.target.value) || 0}))}/></div>
                        <div className="p-3 border rounded-md space-y-3"><Label>Trade Offer</Label><div className="grid grid-cols-2 gap-2"><Select value={transactionFormData.tradeOfferType} onValueChange={(v) => setTransactionFormData(p => ({...p, tradeOfferType: v as any, tradeOfferValue: 0}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Percentage">Percentage</SelectItem><SelectItem value="Fixed">Fixed</SelectItem><SelectItem value="Per Box">Per Box</SelectItem></SelectContent></Select><Input type="number" value={transactionFormData.tradeOfferValue} onChange={(e) => setTransactionFormData(p => ({...p, tradeOfferValue: parseFloat(e.target.value) || 0}))} /></div></div>
                        <div className="grid grid-cols-2 gap-2"><div><Label>Company</Label><Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}><SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div><div><Label>Product</Label><Select value={transactionFormData.productId} onValueChange={(v) => { const prod = products.find(p => p.id === v); setTransactionFormData(p => ({...p, productId: v, productPrice: prod?.pricePerBox || 0 }))}}><SelectTrigger disabled={!transactionFormData.companyId}><Package className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{filteredProducts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div></div>
                        <div className="p-3 border rounded-md space-y-2 bg-muted/50"><h4 className="font-semibold text-sm">Calculations</h4><div className="flex justify-between text-sm"><span className="text-muted-foreground">Claim Adjustment:</span><span className="font-medium">Rs. {claimAdjustment.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Final Invoice Value:</span><span className="font-bold text-primary">Rs. {invoiceValue.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (with offer):</span><span className="font-medium">{boxesWithOffer.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (without offer):</span><span className="font-medium">{boxesWithoutOffer.toFixed(2)}</span></div></div>
                    </>
                ) : (
                    <>
                         <div><Label>Amount Received (Rs.)</Label><Input type="number" value={transactionFormData.amount} onChange={(e) => setTransactionFormData(p => ({...p, amount: parseFloat(e.target.value) || 0}))}/></div>
                         <div><Label>Slip No.</Label><Input value={transactionFormData.slipNo} onChange={(e) => setTransactionFormData(p => ({...p, slipNo: e.target.value}))}/></div>
                         <div><Label>EasyPaisa ID</Label><Input value={transactionFormData.easypaisaId} onChange={(e) => setTransactionFormData(p => ({...p, easypaisaId: e.target.value}))}/></div>
                         <div><Label>Cheque No.</Label><Input value={transactionFormData.chequeNo} onChange={(e) => setTransactionFormData(p => ({...p, chequeNo: e.target.value}))}/></div>
                         <div><Label>Bank Name</Label><Input value={transactionFormData.bankName} onChange={(e) => setTransactionFormData(p => ({...p, bankName: e.target.value}))}/></div>
                    </>
                )}
                
                <div><Label>Notes</Label><Textarea value={transactionFormData.notes} onChange={(e) => setTransactionFormData(p => ({...p, notes: e.target.value}))}/></div>
            </div>
            <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Add Transaction"}</Button></DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
