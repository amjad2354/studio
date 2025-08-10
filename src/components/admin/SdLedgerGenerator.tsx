
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Loader2, BookOpen, Search, Download, PlusCircle, CalendarIcon, Building2, Package, HandCoins, FileText, ArrowUpCircle, ArrowDownCircle } from 'lucide-react';
import type { SubDistributor, Order, Payment, Company, Product, LedgerEntry, Transaction } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, orderBy, where, addDoc, doc, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

const initialTransactionData: Omit<LedgerEntry, 'id' | 'sdId' | 'sdName' | 'recordedById' | 'recordedByName' | 'balanceAfter'> = {
    date: new Date().toISOString(),
    type: 'Payment',
    amount: 0,
    newAmount: 0,
    tradeOfferType: 'None',
    tradeOfferValue: 0,
    claimAdjustment: 0,
    invoiceValue: 0,
    companyId: '',
    companyName: '',
    productId: '',
    productName: '',
    notes: '',
};

export default function SdLedgerGenerator() {
    const { currentUser } = useAuth();
    const { toast } = useToast();

    const [sds, setSds] = useState<SubDistributor[]>([]);
    const [companies, setCompanies] = useState<Company[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedSd, setExpandedSd] = useState<string | null>(null);
    const [ledgerData, setLedgerData] = useState<Transaction[]>([]);
    const [initialBalance, setInitialBalance] = useState(0);

    const [isTransactionDialogOpen, setIsTransactionDialogOpen] = useState(false);
    const [selectedSdForTransaction, setSelectedSdForTransaction] = useState<SubDistributor | null>(null);
    const [transactionFormData, setTransactionFormData] = useState(initialTransactionData);
    
    // Calculated values for the form
    const [calculatedBoxesWithOffer, setCalculatedBoxesWithOffer] = useState(0);
    const [calculatedBoxesWithoutOffer, setCalculatedBoxesWithoutOffer] = useState(0);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [sdsSnap, companiesSnap, productsSnap] = await Promise.all([
                getDocs(query(collection(db, 'sds'), orderBy('name'))),
                getDocs(query(collection(db, 'companies'), orderBy('name'))),
                getDocs(query(collection(db, 'products'), orderBy('name'))),
            ]);
            setSds(sdsSnap.docs.map(d => ({ id: d.id, ...d.data() } as SubDistributor)));
            setCompanies(companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
            setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
        } catch (error) {
            toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
        }
        setIsLoading(false);
    }, [toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        const { newAmount, tradeOfferType, tradeOfferValue, productId } = transactionFormData;
        
        let adjustment = 0;
        switch(tradeOfferType) {
            case 'Percentage':
                adjustment = (newAmount * tradeOfferValue) / 100;
                break;
            case 'Fixed':
                adjustment = tradeOfferValue;
                break;
            case 'Per Box':
                // This requires knowing the number of boxes, which depends on the final price.
                // We'll calculate it based on the initial amount for now.
                const product = products.find(p => p.id === productId);
                if (product && product.pricePerBox > 0) {
                    const initialBoxes = Math.floor(newAmount / product.pricePerBox);
                    adjustment = initialBoxes * tradeOfferValue;
                }
                break;
            default:
                adjustment = 0;
        }

        const invoiceValue = newAmount - adjustment;
        setTransactionFormData(prev => ({
            ...prev,
            claimAdjustment: adjustment,
            invoiceValue: invoiceValue,
            amount: isNaN(invoiceValue) ? 0 : invoiceValue, // amount for ledger is the final invoice value
        }));

        const selectedProduct = products.find(p => p.id === productId);
        if (selectedProduct && selectedProduct.pricePerBox > 0) {
            setCalculatedBoxesWithOffer(Math.floor(invoiceValue / selectedProduct.pricePerBox));
            setCalculatedBoxesWithoutOffer(Math.floor(newAmount / selectedProduct.pricePerBox));
        } else {
            setCalculatedBoxesWithOffer(0);
            setCalculatedBoxesWithoutOffer(0);
        }

    }, [transactionFormData.newAmount, transactionFormData.tradeOfferType, transactionFormData.tradeOfferValue, transactionFormData.productId, products]);


    const handleToggleSd = async (sdId: string) => {
        if (expandedSd === sdId) {
            setExpandedSd(null);
            setLedgerData([]);
        } else {
            setExpandedSd(sdId);
            await generateLedger(sdId);
        }
    };

    const generateLedger = useCallback(async (sdId: string) => {
        const sd = sds.find(s => s.id === sdId);
        if (!sd) return;
        
        const ordersQuery = query(collection(db, 'orders'), where('sdId', '==', sdId));
        const paymentsQuery = query(collection(db, 'manualPayments'), where('shopId', '==', sdId));
        const entriesQuery = query(collection(db, 'ledgerEntries'), where('sdId', '==', sdId));

        const [ordersSnap, paymentsSnap, entriesSnap] = await Promise.all([getDocs(ordersQuery), getDocs(paymentsQuery), getDocs(entriesQuery)]);

        const orderTransactions: Omit<Transaction, 'balance'>[] = ordersSnap.docs.map(d => {
            const order = { id: d.id, ...d.data() } as Order;
            const totalReturnValue = (order.returnedItems || []).reduce((acc, item) => acc + (item.unitPrice * item.returnedQuantity), 0);
            return { id: d.id, date: new Date(order.date), type: 'Order', details: `Order #${order.orderId}`, debit: order.totalAmount, credit: order.amountPaid, returns: totalReturnValue };
        });

        const paymentTransactions: Omit<Transaction, 'balance'>[] = paymentsSnap.docs.map(d => ({ id: d.id, date: new Date((d.data() as Payment).date), type: 'Payment', details: `Manual Payment`, debit: 0, credit: (d.data() as Payment).amount }));
        
        const returnTransactions: Omit<Transaction, 'balance'>[] = orderTransactions.filter(ot => (ot as any).returns > 0).map(ot => ({ id: `${ot.id}-return`, date: ot.date, type: 'Return', details: `Return for Order #${(ot as any).details.split('#')[1]}`, debit: 0, credit: (ot as any).returns }));

        const entryTransactions: Omit<Transaction, 'balance'>[] = entriesSnap.docs.map(d => {
            const entry = d.data() as LedgerEntry;
            const isCredit = entry.type === 'Payment' || entry.type === 'Claim Adjustment';
            const debitAmount = isCredit ? 0 : (entry.invoiceValue > 0 ? entry.invoiceValue : entry.amount);
            const creditAmount = isCredit ? entry.amount : 0;
            return { id: d.id, date: new Date(entry.date), type: entry.type, details: entry.notes || entry.type, debit: debitAmount, credit: creditAmount };
        });

        const allTransactions = [...orderTransactions, ...paymentTransactions, ...returnTransactions, ...entryTransactions].sort((a, b) => a.date.getTime() - b.date.getTime());
        
        let runningBalance = sd.outstandingAmount;
        const reversedFinalTransactions = allTransactions.slice().reverse();
        const transactionsWithBalance = reversedFinalTransactions.map(t => {
            const balanceBefore = runningBalance;
            runningBalance = runningBalance - (t.debit || 0) + (t.credit || 0);
            return { ...t, balance: balanceBefore };
        }).reverse();

        setInitialBalance(runningBalance);
        setLedgerData(transactionsWithBalance as Transaction[]);
    }, [sds]);
    
    const handleOpenTransactionDialog = (sd: SubDistributor) => {
        setSelectedSdForTransaction(sd);
        setTransactionFormData(initialTransactionData);
        setIsTransactionDialogOpen(true);
    };

    const handleTransactionSubmit = async () => {
        if (!selectedSdForTransaction || !currentUser || transactionFormData.newAmount <= 0) {
            toast({title: "Validation Error", description: "Please ensure a new amount is entered.", variant: "destructive"});
            return;
        }
        setIsSubmitting(true);
        try {
            await runTransaction(db, async (transaction) => {
                const sdRef = doc(db, 'sds', selectedSdForTransaction.id);
                const sdDoc = await transaction.get(sdRef);
                if (!sdDoc.exists()) throw new Error("SD not found");

                const sdData = sdDoc.data() as SubDistributor;
                const isCredit = transactionFormData.type === 'Payment' || transactionFormData.type === 'Claim Adjustment';
                const amountChange = isCredit ? -transactionFormData.amount : transactionFormData.invoiceValue;
                const newOutstanding = sdData.outstandingAmount + amountChange;

                const newEntry: Omit<LedgerEntry, 'id'> = {
                    ...transactionFormData,
                    sdId: selectedSdForTransaction.id,
                    sdName: selectedSdForTransaction.name,
                    date: new Date(transactionFormData.date).toISOString(),
                    companyName: companies.find(c => c.id === transactionFormData.companyId)?.name || '',
                    productName: products.find(p => p.id === transactionFormData.productId)?.name || '',
                    recordedById: currentUser.uid,
                    recordedByName: currentUser.displayName || '',
                    balanceAfter: newOutstanding,
                };

                transaction.set(doc(collection(db, 'ledgerEntries')), newEntry);
                transaction.update(sdRef, { outstandingAmount: newOutstanding });
            });

            toast({ title: "Success", description: "Ledger entry added successfully." });
            fetchData(); // Refreshes SD list including outstanding amounts
            if(expandedSd === selectedSdForTransaction.id) {
                await generateLedger(selectedSdForTransaction.id); // Refresh ledger if it's open
            }
            setIsTransactionDialogOpen(false);
        } catch (error: any) {
            toast({ title: "Error", description: `Failed to add transaction: ${error.message}`, variant: "destructive" });
        }
        setIsSubmitting(false);
    };

    const handleDownloadPdf = (sdId: string) => {
        const sd = sds.find(s => s.id === sdId);
        if (!sd || ledgerData.length === 0) return;
        const doc = new jsPDF();
        addReportHeader(doc, `Ledger for ${sd.name}`);
        doc.setFontSize(10);
        doc.text(`Initial Balance: Rs. ${initialBalance.toFixed(2)}`, 14, 40);
        (doc as any).autoTable({
            head: [['Date', 'Details', 'Debit', 'Credit', 'Balance']],
            body: ledgerData.map(t => [ t.date.toLocaleDateString(), t.details, `Rs. ${(t.debit || 0).toFixed(2)}`, `Rs. ${(t.credit || 0).toFixed(2)}`, `Rs. ${t.balance.toFixed(2)}` ]),
            startY: 45, headStyles: getHeadStyles(), theme: 'striped',
            columnStyles: { 2: { halign: 'right'}, 3: { halign: 'right'}, 4: { halign: 'right'}}
        });
        addReportFooter(doc);
        doc.save(`ledger_${sd.name}.pdf`);
    };

    const filteredProducts = useMemo(() => {
        if (!transactionFormData.companyId) return [];
        return products.filter(p => p.companyId === transactionFormData.companyId);
    }, [products, transactionFormData.companyId]);
    
    const filteredSds = sds.filter(sd => sd.name.toLowerCase().includes(searchTerm.toLowerCase()));

    if(isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /><p className="ml-2">Loading data...</p></div>;

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center"><BookOpen className="mr-2 h-6 w-6 text-primary"/>SD Ledger Generator</CardTitle>
                    <CardDescription>View detailed ledgers for each Sub-Distributor and add new transactions.</CardDescription>
                    <div className="relative pt-4"><Search className="absolute left-2.5 top-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search for an SD..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-8 w-full max-w-sm" /></div>
                </CardHeader>
                <CardContent>
                    <Accordion type="single" collapsible value={expandedSd || ''} onValueChange={handleToggleSd}>
                        {filteredSds.map(sd => (
                            <AccordionItem value={sd.id} key={sd.id}>
                                <AccordionTrigger className="hover:no-underline">
                                    <div className="flex justify-between items-center w-full pr-4">
                                        <div className="text-left">
                                            <p className="font-bold text-base">{sd.name}</p>
                                            <p className="text-sm text-muted-foreground">{sd.areaName}</p>
                                        </div>
                                        <p className="text-right font-semibold text-red-600">Outstanding: Rs. {sd.outstandingAmount.toFixed(2)}</p>
                                    </div>
                                </AccordionTrigger>
                                <AccordionContent>
                                    <div className="p-2 bg-muted/30 rounded-lg">
                                        <div className="flex justify-end items-center gap-2 mb-2">
                                            <Button size="sm" onClick={() => handleOpenTransactionDialog(sd)}><PlusCircle className="mr-2 h-4 w-4" /> New Transaction</Button>
                                            <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(sd.id)} disabled={ledgerData.length === 0}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                                        </div>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                <TableRow className="font-semibold bg-muted/50"><TableCell colSpan={4} className="text-right">Opening Balance</TableCell><TableCell className="text-right">Rs. {initialBalance.toFixed(2)}</TableCell></TableRow>
                                                {ledgerData.map(t => (
                                                    <TableRow key={t.id}>
                                                        <TableCell>{t.date.toLocaleDateString()}</TableCell>
                                                        <TableCell>{t.details}</TableCell>
                                                        <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                                        <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                                                        <TableCell className="text-right font-medium">Rs. {t.balance.toFixed(2)}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                </CardContent>
            </Card>

            <Dialog open={isTransactionDialogOpen} onOpenChange={setIsTransactionDialogOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader><DialogTitle>New Transaction for {selectedSdForTransaction?.name}</DialogTitle></DialogHeader>
                    <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-2">
                        <div>
                            <Label htmlFor="date">Date</Label>
                            <Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start"><CalendarIcon className="mr-2 h-4 w-4"/>{transactionFormData.date ? format(new Date(transactionFormData.date), "PPP") : "Select date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={new Date(transactionFormData.date)} onSelect={(d) => setTransactionFormData(p => ({...p, date: d?.toISOString() || ''}))} /></PopoverContent></Popover>
                        </div>
                        <div><Label>Transaction Type</Label><Select value={transactionFormData.type} onValueChange={(v) => setTransactionFormData(p => ({...p, type: v as any}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Payment"><ArrowDownCircle className="mr-2 h-4 w-4 inline-block text-green-500"/>Payment</SelectItem><SelectItem value="Trade Offer"><ArrowUpCircle className="mr-2 h-4 w-4 inline-block text-red-500"/>Trade Offer</SelectItem><SelectItem value="Claim Adjustment"><ArrowDownCircle className="mr-2 h-4 w-4 inline-block text-green-500"/>Claim Adjustment</SelectItem><SelectItem value="Invoice"><ArrowUpCircle className="mr-2 h-4 w-4 inline-block text-red-500"/>Invoice</SelectItem></SelectContent></Select></div>
                        
                        <div><Label htmlFor="newAmount">New Amount (Rs.)</Label><Input id="newAmount" type="number" value={transactionFormData.newAmount} onChange={(e) => setTransactionFormData(p => ({...p, newAmount: parseFloat(e.target.value) || 0}))}/></div>
                        
                        <div className="p-3 border rounded-lg space-y-2">
                            <Label>Trade Offer</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Select value={transactionFormData.tradeOfferType} onValueChange={(v) => setTransactionFormData(p => ({...p, tradeOfferType: v as any}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="None">None</SelectItem><SelectItem value="Percentage">Percentage (%)</SelectItem><SelectItem value="Fixed">Fixed (Rs.)</SelectItem><SelectItem value="Per Box">Per Box (Rs.)</SelectItem></SelectContent></Select>
                                <Input type="number" value={transactionFormData.tradeOfferValue} onChange={(e) => setTransactionFormData(p => ({...p, tradeOfferValue: parseFloat(e.target.value) || 0}))} disabled={transactionFormData.tradeOfferType === 'None'}/>
                            </div>
                        </div>

                        <div className="p-3 border rounded-lg space-y-2 bg-muted/50">
                            <div className="flex justify-between items-center"><span className="text-sm text-muted-foreground">Claim Adjustment</span><span className="font-semibold text-green-600">Rs. {transactionFormData.claimAdjustment.toFixed(2)}</span></div>
                            <div className="flex justify-between items-center"><span className="text-sm text-muted-foreground">Final Invoice Value</span><span className="font-bold text-lg">Rs. {transactionFormData.invoiceValue.toFixed(2)}</span></div>
                        </div>

                        <div><Label>Company</Label><Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}><SelectTrigger><Building2 className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Select company..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
                        <div><Label>Product</Label><Select value={transactionFormData.productId} onValueChange={(v) => setTransactionFormData(p => ({...p, productId: v}))} disabled={!transactionFormData.companyId}><SelectTrigger><Package className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Select product..."/></SelectTrigger><SelectContent>{filteredProducts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>

                        {transactionFormData.productId && (
                             <div className="p-3 border rounded-lg space-y-2 bg-muted/50">
                                <div className="flex justify-between items-center"><span className="text-sm text-muted-foreground">Boxes w/o Offer</span><span className="font-semibold">{calculatedBoxesWithoutOffer}</span></div>
                                <div className="flex justify-between items-center"><span className="text-sm text-muted-foreground">Boxes w/ Offer</span><span className="font-bold text-lg text-primary">{calculatedBoxesWithOffer}</span></div>
                            </div>
                        )}

                        <div><Label>Notes</Label><Textarea value={transactionFormData.notes} onChange={(e) => setTransactionFormData(p => ({...p, notes: e.target.value}))}/></div>
                    </div>
                    <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Add Transaction"}</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
