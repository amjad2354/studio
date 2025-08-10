
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, BookOpen, Search, Download, PlusCircle, CalendarIcon, Building2, Package } from 'lucide-react';
import type { SubDistributor, Order, Payment, LedgerEntry, Transaction, Company, Product } from '@/types';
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
        const ordersQuery = query(collection(db, 'orders'), where('sdId', '==', sdId), orderBy('date'));
        const paymentsQuery = query(collection(db, 'manualPayments'), where('shopId', '==', sdId), orderBy('date'));
        const entriesQuery = query(collection(db, 'ledgerEntries'), where('sdId', '==', sdId), orderBy('date'));

        const [ordersSnap, paymentsSnap, entriesSnap] = await Promise.all([getDocs(ordersQuery), getDocs(paymentsQuery), getDocs(entriesQuery)]);

        const orderTransactions: Transaction[] = ordersSnap.docs.map(d => ({ id: d.id, date: new Date((d.data() as Order).date), type: 'Order', details: `Order #${(d.data() as Order).orderId}`, debit: (d.data() as Order).totalAmount, credit: (d.data() as Order).amountPaid, balance: 0 }));
        const paymentTransactions: Transaction[] = paymentsSnap.docs.map(d => ({ id: d.id, date: new Date((d.data() as Payment).date), type: 'Payment', details: `Manual Payment`, debit: 0, credit: (d.data() as Payment).amount, balance: 0 }));
        const entryTransactions: Transaction[] = entriesSnap.docs.map(d => ({ id: d.id, date: new Date((d.data() as LedgerEntry).date), type: (d.data() as LedgerEntry).type, details: (d.data() as LedgerEntry).notes || (d.data() as LedgerEntry).type, debit: (d.data() as LedgerEntry).invoiceValue || 0, credit: 0, balance: 0 }));

        const allTransactions = [...orderTransactions, ...paymentTransactions, ...entryTransactions].sort((a, b) => a.date.getTime() - b.date.getTime());
        setLedgerData(allTransactions);
    }, []);

    const filteredProducts = useMemo(() => {
        if (!transactionFormData.companyId) return [];
        return products.filter(p => p.companyId === transactionFormData.companyId);
    }, [products, transactionFormData.companyId]);
    
    useEffect(() => {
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
                const newWalletBalance = (sdData.walletBalance || 0) + invoiceValue;
                transaction.update(sdRef, { walletBalance: newWalletBalance });
                
                const newEntryData: Omit<LedgerEntry, 'id'> = {
                    ...transactionFormData,
                    sdId: selectedSdForTransaction.id,
                    sdName: selectedSdForTransaction.name,
                    date: new Date(transactionFormData.date).toISOString(),
                    recordedById: currentUser.uid,
                    recordedByName: currentUser.displayName || '',
                    claimAdjustment,
                    invoiceValue,
                    balanceAfter: 0, // This would require recalculating the entire ledger
                };

                const newEntryRef = doc(collection(db, 'ledgerEntries'));
                transaction.set(newEntryRef, newEntryData);
            });

            toast({ title: "Success", description: "Ledger entry added and wallet balance updated." });

            // Refresh data locally
            setSds(sds.map(sd => sd.id === selectedSdForTransaction.id ? { ...sd, walletBalance: (sd.walletBalance || 0) + invoiceValue } : sd));
            if(expandedSd === selectedSdForTransaction.id) {
                await generateLedger(selectedSdForTransaction.id);
            }

            setIsTransactionDialogOpen(false);
        } catch (error: any) {
            toast({ title: "Error", description: `Failed to add transaction: ${error.message}`, variant: "destructive" });
        }
        setIsSubmitting(false);
    };

    const handleDownloadPdf = (sdId: string) => {
        // Implement PDF download logic
    };
    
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
                                            <Button size="sm" onClick={() => handleOpenTransactionDialog(sd)}><PlusCircle className="mr-2 h-4 w-4" /> Add Transaction</Button>
                                            <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(sd.id)} disabled={ledgerData.length === 0}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                                        </div>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {ledgerData.map(t => (
                                                    <TableRow key={t.id}>
                                                        <TableCell>{t.date.toLocaleDateString()}</TableCell>
                                                        <TableCell>{t.details}</TableCell>
                                                        <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                                        <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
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
                        
                        <div>
                            <Label htmlFor="newAmount">New Amount (Rs.)</Label>
                            <Input id="newAmount" type="number" value={transactionFormData.newAmount} onChange={(e) => setTransactionFormData(p => ({...p, newAmount: parseFloat(e.target.value) || 0}))}/>
                        </div>

                        <div className="p-3 border rounded-md space-y-3">
                            <Label>Trade Offer</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Select value={transactionFormData.tradeOfferType} onValueChange={(v) => setTransactionFormData(p => ({...p, tradeOfferType: v as any, tradeOfferValue: 0}))}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Percentage">Percentage</SelectItem>
                                        <SelectItem value="Fixed">Fixed</SelectItem>
                                        <SelectItem value="Per Box">Per Box</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Input type="number" value={transactionFormData.tradeOfferValue} onChange={(e) => setTransactionFormData(p => ({...p, tradeOfferValue: parseFloat(e.target.value) || 0}))} />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label htmlFor="companyId">Company</Label>
                                <Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}>
                                    <SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger>
                                    <SelectContent>
                                        {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label htmlFor="productId">Product</Label>
                                <Select value={transactionFormData.productId} onValueChange={(v) => { const prod = products.find(p => p.id === v); setTransactionFormData(p => ({...p, productId: v, productPrice: prod?.pricePerBox || 0 }))}}>
                                    <SelectTrigger disabled={!transactionFormData.companyId}><Package className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger>
                                    <SelectContent>
                                        {filteredProducts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="p-3 border rounded-md space-y-2 bg-muted/50">
                            <h4 className="font-semibold text-sm">Calculations</h4>
                            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Claim Adjustment:</span><span className="font-medium">Rs. {claimAdjustment.toFixed(2)}</span></div>
                            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Final Invoice Value:</span><span className="font-bold text-primary">Rs. {invoiceValue.toFixed(2)}</span></div>
                            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (with offer):</span><span className="font-medium">{boxesWithOffer.toFixed(2)}</span></div>
                            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (without offer):</span><span className="font-medium">{boxesWithoutOffer.toFixed(2)}</span></div>
                        </div>

                        <div><Label>Notes</Label><Textarea value={transactionFormData.notes} onChange={(e) => setTransactionFormData(p => ({...p, notes: e.target.value}))}/></div>
                    </div>
                    <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Add Transaction"}</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

    

    
