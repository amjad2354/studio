
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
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
import { Label } from '@/components/ui/label';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AppLogo } from '../shared/AppLogo';

interface GroupedTransaction {
    date: string;
    ledgerEntries: LedgerEntry[];
    orders: Order[];
    payments: Payment[];
    returns: { amount: number; orderId: string }[];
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
        grouped.set(dateStr, { date: dateStr, ledgerEntries: [], orders: [], payments: [], returns: [] });
      }
      const group = grouped.get(dateStr)!;

      if (t.type === 'Order' && t.orderObject) group.orders.push(t.orderObject);
      else if (t.type === 'Payment' && t.paymentObject) group.payments.push(t.paymentObject);
      else if (t.type === 'Return' && t.returnObject) group.returns.push(t.returnObject);
      else if (t.ledgerEntryObject) group.ledgerEntries.push(t.ledgerEntryObject);
    });
    
    return Array.from(grouped.values()).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions]);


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
          returnObject: {amount: totalReturnValue, orderId: order.id}
        };
      });

      const paymentTransactions: Omit<Transaction, 'balance'>[] = paymentsSnap.docs.map(d => {
        const payment = { id: d.id, ...d.data() } as Payment;
        return {
          id: d.id, date: new Date(payment.date), type: 'Payment',
          details: `Manual Payment (${payment.paymentMethod})`,
          debit: 0, credit: payment.amount, paymentObject: payment,
        };
      });
      
      const entryTransactions: Omit<Transaction, 'balance'>[] = entriesSnap.docs.map(d => {
        const entry = {id: d.id, ...d.data()} as LedgerEntry;
        const isPayment = entry.type === 'Amount Received';
        return {
            id: d.id, date: new Date(entry.date), type: entry.type,
            details: entry.notes || entry.type,
            debit: isPayment ? 0 : (entry.invoiceValue || 0),
            credit: isPayment ? (entry.amount || 0) : 0,
            ledgerEntryObject: entry,
        };
      });

      const returnTransactions: Omit<Transaction, 'balance'>[] = orderTransactions
        .filter(ot => (ot as any).returnObject.amount > 0)
        .map(ot => ({
            id: `${ot.id}-return`, date: ot.date, type: 'Return',
            details: `Return for Order #${ot.orderObject?.orderId}`,
            debit: 0, credit: (ot as any).returnObject.amount,
            returnObject: (ot as any).returnObject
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
  
  const handleDownloadLedger = async () => {
    const sd = sds.find(s => s.id === selectedSdId);
    if (!sd) return;

    const doc = new jsPDF();
    
    await addHeaderWithLogo(doc, 'Customer Ledger');

    let yPos = 45;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor('#0000ff');
    doc.text(`SD-ID: ${sd.sdCode || sd.id}`, 14, yPos);
    doc.text(`SD Name: ${sd.name}`, 14, yPos + 5);
    doc.text(`SD Address: ${sd.location}`, 14, yPos + 10);
    doc.text(`Contact: ${sd.contactPhone}`, 14, yPos + 15);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Customer Ledger', 200, yPos, { align: 'right' });
    yPos += 25;

    doc.setTextColor(0, 0, 0);

    const body = transactions.map(t => [
        format(t.date, 'dd-MMM-yyyy'),
        t.details,
        t.debit > 0 ? t.debit.toFixed(2) : '0.00',
        t.credit > 0 ? t.credit.toFixed(2) : '0.00',
        t.balance.toFixed(2)
    ]);
    
    const openingRow = [
      { content: 'Opening Balance', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
      { content: initialBalance.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } }
    ];

    const closingBalance = transactions.length > 0 ? transactions[transactions.length - 1].balance : initialBalance;
    const closingRow = [
      { content: 'Closing Balance', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
      { content: closingBalance.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } }
    ];

    (doc as any).autoTable({
        startY: yPos,
        head: [['Date', 'Details', 'Debit', 'Credit', 'Balance']],
        body: [openingRow, ...body, closingRow],
        theme: 'striped',
        headStyles: getHeadStyles(),
        columnStyles: {
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { halign: 'right' },
        },
    });
    
    let finalYPos = (doc as any).lastAutoTable.finalY + 10;
    addReportFooter(doc, finalYPos);
    doc.save(`ledger_${sd.name}.pdf`);
  };

  const selectedSd = useMemo(() => sds.find(s => s.id === selectedSdId), [sds, selectedSdId]);

  const filteredProducts = useMemo(() => {
    if (!transactionFormData.companyId) return [];
    return products.filter(p => p.companyId === transactionFormData.companyId);
}, [products, transactionFormData.companyId]);

useEffect(() => {
    const { newAmount, tradeOfferType, tradeOfferValue, productId } = transactionFormData;
    if(transactionFormData.type !== 'Invoice') {
        setInvoiceValue(0);
        setClaimAdjustment(0);
        return;
    };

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
            
            const isPayment = transactionFormData.type === 'Amount Received';
            const sdData = sdDoc.data() as SubDistributor;
            
            if (isPayment) {
                const newWalletBalance = (sdData.walletBalance || 0) + transactionFormData.amount;
                transaction.update(sdRef, { walletBalance: newWalletBalance });
            } else { // Invoice
                const newOutstandingAmount = (sdData.outstandingAmount || 0) + invoiceValue;
                transaction.update(sdRef, { outstandingAmount: newOutstandingAmount });
            }
            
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
                claimAdjustment: isPayment ? 0 : claimAdjustment,
                invoiceValue: isPayment ? 0 : invoiceValue,
                balanceAfter: 0,
            };

            const newEntryRef = doc(collection(db, 'ledgerEntries'));
            transaction.set(newEntryRef, newEntryData);
        });

        toast({ title: "Success", description: "Ledger entry added and SD balance updated." });

        await fetchData(); 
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
              <CardTitle className="text-xl font-headline flex items-center"><BookOpen className="mr-2 h-5 w-5 text-primary" /> Sub Distributor Ledger</CardTitle>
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
              {groupedTransactions.map(({ date, ledgerEntries, orders, payments, returns }) => (
                <Card key={date} className="shadow-md">
                  <CardHeader className="bg-muted/50">
                    <CardTitle>{format(startOfDay(new Date(date)), 'eeee, dd MMMM yyyy')}</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-4">
                      {orders.length > 0 && (
                        <div>
                          <h4 className="font-semibold mb-2 text-primary">Sales Orders</h4>
                          <Table>
                            <TableBody>
                              {orders.map(o => (
                                 <TableRow key={o.id}>
                                  <TableCell className="w-[20%]">
                                      <Button variant="link" className="p-0 h-auto" onClick={() => handleViewBill(o)}>{o.orderId}</Button>
                                  </TableCell>
                                  <TableCell>Value: <span className="font-semibold">Rs. {o.totalAmount.toFixed(2)}</span></TableCell>
                                  <TableCell>Paid: <span className="font-semibold text-green-600">Rs. {o.amountPaid.toFixed(2)}</span></TableCell>
                                  <TableCell>Outstanding: <span className="font-semibold text-red-600">Rs. {o.outstandingAmountForThisOrder.toFixed(2)}</span></TableCell>
                                 </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                       {(ledgerEntries.length > 0 || payments.length > 0 || returns.length > 0) && (
                          <div>
                            <h4 className="font-semibold mb-2 text-primary">Payments & Adjustments</h4>
                            <Table>
                              <TableBody>
                                {payments.map(p => (
                                  <TableRow key={p.id}>
                                    <TableCell className="w-[20%] font-medium">Manual Payment</TableCell>
                                    <TableCell>Method: {p.paymentMethod}</TableCell>
                                    <TableCell>Amount: <span className="font-semibold text-green-600">Rs. {p.amount.toFixed(2)}</span></TableCell>
                                    <TableCell>Note: {p.notes}</TableCell>
                                  </TableRow>
                                ))}
                                 {returns.map(r => (
                                  <TableRow key={r.orderId}>
                                    <TableCell className="w-[20%] font-medium">Return</TableCell>
                                    <TableCell>For Order: <span className="font-semibold">{r.orderId.substring(0,6)}...</span></TableCell>
                                    <TableCell colSpan={2}>Value: <span className="font-semibold text-blue-600">Rs. {r.amount.toFixed(2)}</span></TableCell>
                                  </TableRow>
                                ))}
                                {ledgerEntries.map(e => (
                                  <TableRow key={e.id}>
                                    <TableCell className="w-[20%] font-medium">{e.type}</TableCell>
                                    <TableCell>{e.type === 'Invoice' ? `${e.companyName} - ${e.productName}` : e.notes}</TableCell>
                                    <TableCell colSpan={2}>
                                      {e.type === 'Amount Received' ? 
                                        `Received: Rs. ${(e.amount || 0).toFixed(2)}` : 
                                        `Invoice Value: Rs. ${(e.invoiceValue || 0).toFixed(2)}`}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}

                    {(orders.length === 0 && ledgerEntries.length === 0 && payments.length === 0 && returns.length === 0) && (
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
                <div><Label>Transaction Type</Label><Select value={transactionFormData.type} onValueChange={(v) => setTransactionFormData(p => ({ ...p, type: v as any }))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Invoice">Invoice</SelectItem><SelectItem value="Amount Received">Amount Received</SelectItem></SelectContent></Select></div>
                
                {transactionFormData.type === 'Invoice' && (<>
                    <div><Label>New Amount (Rs.)</Label><Input type="number" value={transactionFormData.newAmount} onChange={(e) => setTransactionFormData(p => ({...p, newAmount: parseFloat(e.target.value) || 0}))}/></div>
                    <div className="p-3 border rounded-md space-y-3"><Label>Trade Offer</Label><div className="grid grid-cols-2 gap-2"><Select value={transactionFormData.tradeOfferType} onValueChange={(v) => setTransactionFormData(p => ({...p, tradeOfferType: v as any, tradeOfferValue: 0}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Percentage">Percentage</SelectItem><SelectItem value="Fixed">Fixed</SelectItem><SelectItem value="Per Box">Per Box</SelectItem></SelectContent></Select><Input type="number" value={transactionFormData.tradeOfferValue} onChange={(e) => setTransactionFormData(p => ({...p, tradeOfferValue: parseFloat(e.target.value) || 0}))} /></div></div>
                    <div className="grid grid-cols-2 gap-2"><div><Label>Company</Label><Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}><SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div><div><Label>Product</Label><Select value={transactionFormData.productId} onValueChange={(v) => { const prod = products.find(p => p.id === v); setTransactionFormData(p => ({...p, productId: v, productPrice: prod?.pricePerBox || 0 }))}}><SelectTrigger disabled={!transactionFormData.companyId}><Package className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{filteredProducts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div></div>
                    <div className="p-3 border rounded-md space-y-2 bg-muted/50"><h4 className="font-semibold text-sm">Calculations</h4><div className="flex justify-between text-sm"><span className="text-muted-foreground">Claim Adjustment:</span><span className="font-medium">Rs. {claimAdjustment.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Final Invoice Value:</span><span className="font-bold text-primary">Rs. {invoiceValue.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (with offer):</span><span className="font-medium">{boxesWithOffer.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (without offer):</span><span className="font-medium">{boxesWithoutOffer.toFixed(2)}</span></div></div>
                </>)}
                
                {transactionFormData.type === 'Amount Received' && (<>
                    <div><Label>Amount Received (Rs.)</Label><Input type="number" value={transactionFormData.amount} onChange={(e) => setTransactionFormData(p => ({...p, amount: parseFloat(e.target.value) || 0}))} /></div>
                    <div className="grid grid-cols-2 gap-4">
                        <div><Label>Slip No.</Label><Input value={transactionFormData.slipNo} onChange={e => setTransactionFormData(p=>({...p, slipNo: e.target.value}))}/></div>
                        <div><Label>Easypaisa ID</Label><Input value={transactionFormData.easypaisaId} onChange={e => setTransactionFormData(p=>({...p, easypaisaId: e.target.value}))}/></div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div><Label>Cheque No.</Label><Input value={transactionFormData.chequeNo} onChange={e => setTransactionFormData(p=>({...p, chequeNo: e.target.value}))}/></div>
                        <div><Label>Bank Name</Label><Input value={transactionFormData.bankName} onChange={e => setTransactionFormData(p=>({...p, bankName: e.target.value}))}/></div>
                    </div>
                </>)}

                <div><Label>Notes</Label><Textarea value={transactionFormData.notes} onChange={(e) => setTransactionFormData(p => ({...p, notes: e.target.value}))}/></div>
            </div>
            <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Add Transaction"}</Button></DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
