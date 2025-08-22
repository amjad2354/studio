
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Loader2, Download, BookOpen, Info, Printer, ShoppingCart, Wallet, PlusCircle, CalendarIcon, Building2, Package, ChevronDown, ChevronRight, Search } from 'lucide-react';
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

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
    actualAmountReceived: 0,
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

const DetailRow = ({ label, value }: { label: string, value?: string | number | null }) => {
    if (!value) return null;
    return (
        <div className="grid grid-cols-2 text-xs">
            <span className="text-muted-foreground">{label}:</span>
            <span className="font-medium">{value}</span>
        </div>
    )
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
    const [expandedTransaction, setExpandedTransaction] = useState<string | null>(null);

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

    const generateLedger = useCallback(async (sdId: string) => {
        const sd = sds.find(s => s.id === sdId);
        if (!sd) return;

        const ordersQuery = query(collection(db, 'orders'), where('sdId', '==', sdId));
        const paymentsQuery = query(collection(db, 'manualPayments'), where('sdId', '==', sdId));
        const entriesQuery = query(collection(db, 'ledgerEntries'), where('sdId', '==', sdId));

        const [ordersSnap, paymentsSnap, entriesSnap] = await Promise.all([getDocs(ordersQuery), getDocs(paymentsQuery), getDocs(entriesQuery)]);

        const orderTransactions: Omit<Transaction, 'balance'>[] = ordersSnap.docs.map(d => {
            const order = { id: d.id, ...d.data() } as Order;
            return { id: d.id, date: new Date(order.date), type: 'Order', details: `Order #${order.orderId}`, debit: order.totalAmount, credit: order.amountPaid, orderObject: order };
        });

        const paymentTransactions: Omit<Transaction, 'balance'>[] = paymentsSnap.docs.map(d => {
            const payment = d.data() as Payment;
            return { id: d.id, date: new Date(payment.date), type: 'Payment', details: `Manual Payment`, debit: 0, credit: payment.amount };
        });

        const entryTransactions: Omit<Transaction, 'balance'>[] = entriesSnap.docs.map(d => {
            const entry = {id: d.id, ...d.data()} as LedgerEntry;
            const isPayment = entry.type === 'Amount Received';
            return { 
                id: d.id, 
                date: new Date(entry.date), 
                type: entry.type, 
                details: entry.notes || entry.type, 
                debit: isPayment ? 0 : (entry.invoiceValue || 0), 
                credit: isPayment ? (entry.amount || 0) : 0,
                ledgerEntryObject: entry 
            };
        });

        const allTransactions = [...orderTransactions, ...paymentTransactions, ...entryTransactions].sort((a, b) => a.date.getTime() - b.date.getTime());

        let runningBalance = sd.outstandingAmount;
        const reversedFinalTransactions = allTransactions.slice().reverse();
        const transactionsWithBalance = reversedFinalTransactions.map(t => {
            const balanceBefore = runningBalance;
            runningBalance = runningBalance - t.debit + t.credit;
            return { ...t, balance: balanceBefore };
        }).reverse();

        setInitialBalance(runningBalance);
        setLedgerData(transactionsWithBalance as Transaction[]);
    }, [sds]);


    const handleToggleSd = async (sdId: string) => {
        if (expandedSd === sdId) {
            setExpandedSd(null);
            setLedgerData([]);
        } else {
            setExpandedSd(sdId);
            await generateLedger(sdId);
        }
    };

    const handleSelectSd = (sdId: string) => {
        const sd = sds.find(s => s.id === sdId);
        if (sd && (sd.walletBalance || 0) <= 0) {
            toast({
                title: "Low Balance",
                description: `Sub-Distributor ${sd.name} has a zero or negative wallet balance.`,
                variant: 'destructive'
            });
        }
    };


    const filteredProducts = useMemo(() => {
        if (!transactionFormData.companyId) return [];
        return products.filter(p => p.companyId === transactionFormData.companyId);
    }, [products, transactionFormData.companyId]);
    
    useEffect(() => {
        const { newAmount, tradeOfferType, tradeOfferValue, productId, type } = transactionFormData;
        if(type !== 'Invoice' && type !== 'Amount Received') {
             setInvoiceValue(0);
             setClaimAdjustment(0);
             return;
        }

        const product = products.find(p => p.id === productId);
        let adjustment = 0;
        let finalValue = newAmount;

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

        finalValue = newAmount + adjustment;
        
        setClaimAdjustment(adjustment);
        setInvoiceValue(finalValue);

        if (product && product.pricePerBox > 0) {
            setBoxesWithOffer(finalValue / product.pricePerBox);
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
                const isPayment = transactionFormData.type === 'Amount Received';
                let currentOutstanding = sdData.outstandingAmount || 0;
                let currentWallet = sdData.walletBalance || 0;

                if (isPayment) {
                    const receivedAmount = invoiceValue > 0 ? invoiceValue : transactionFormData.amount;
                    let amountToPayOffDebt = 0;
                    let amountToWallet = 0;

                    if (currentOutstanding > 0) {
                        amountToPayOffDebt = Math.min(receivedAmount, currentOutstanding);
                        amountToWallet = receivedAmount - amountToPayOffDebt;
                    } else {
                        amountToWallet = receivedAmount;
                    }

                    transaction.update(sdRef, {
                        outstandingAmount: currentOutstanding - amountToPayOffDebt,
                        walletBalance: currentWallet + amountToWallet
                    });
                } else { // Invoice
                    const newOutstandingAmount = currentOutstanding + invoiceValue;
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
                    claimAdjustment,
                    invoiceValue,
                    balanceAfter: 0, // This would require recalculating the entire ledger
                };

                const newEntryRef = doc(collection(db, 'ledgerEntries'));
                transaction.set(newEntryRef, newEntryData);
            });

            toast({ title: "Success", description: "Ledger entry added and SD balance updated." });

            await fetchData();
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
        const sd = sds.find(s => s.id === sdId);
        if (!sd || ledgerData.length === 0) {
            toast({ title: 'No Data', description: 'Cannot generate PDF without ledger data.', variant: 'default' });
            return;
        };
    
        const doc = new jsPDF();
        addReportHeader(doc, `Ledger for ${sd.name}`);
    
        doc.setFontSize(10);
        doc.text(`Initial Balance: Rs. ${initialBalance.toFixed(2)}`, 14, 40);
    
        const body = ledgerData.flatMap(t => {
            const mainRow = [
                t.date.toLocaleDateString(),
                t.details,
                t.debit > 0 ? t.debit.toFixed(2) : '-',
                t.credit > 0 ? t.credit.toFixed(2) : '-',
                t.balance.toFixed(2)
            ];
    
            if (t.ledgerEntryObject) {
                const e = t.ledgerEntryObject;
                const detailData = [
                    { label: "Company", value: e.companyName },
                    { label: "Product", value: e.productName },
                    { label: "New Amt", value: e.newAmount ? `Rs. ${e.newAmount.toFixed(2)}` : null },
                    { label: "Trade Offer", value: (e.tradeOfferType !== 'Percentage' || e.tradeOfferValue) ? `${e.tradeOfferType} (${e.tradeOfferValue})` : null },
                    { label: "Claim Adj.", value: e.claimAdjustment ? `Rs. ${e.claimAdjustment.toFixed(2)}` : null },
                    { label: "Final Value", value: e.invoiceValue ? `Rs. ${e.invoiceValue.toFixed(2)}` : null },
                    { label: "Actual Received", value: e.actualAmountReceived ? `Rs. ${e.actualAmountReceived.toFixed(2)}` : null },
                    { label: "Slip No.", value: e.slipNo },
                    { label: "Easypaisa ID", value: e.easypaisaId },
                    { label: "Cheque No.", value: e.chequeNo },
                    { label: "Bank Name", value: e.bankName },
                    { label: "Notes", value: e.notes },
                ].filter(item => item.value);

                const detailBody: string[][] = [];
                for (let i = 0; i < detailData.length; i += 6) {
                    const rowChunk = detailData.slice(i, i + 6);
                    const row: string[] = [];
                    rowChunk.forEach(item => {
                        row.push(`${item.label}: ${item.value}`);
                    });
                    detailBody.push(row);
                }

                const detailTable = {
                    content: {
                        body: detailBody,
                        styles: {
                            halign: 'left',
                            fontSize: 7,
                            cellPadding: 0.5,
                            fillColor: [245, 245, 245],
                        },
                        columnStyles: Array(6).fill({ cellWidth: 'auto' }),
                    },
                    colSpan: 5,
                    styles: { cellPadding: 1, fillColor: [245, 245, 245] },
                };

                return [mainRow, [detailTable]];
            }
    
            return [mainRow];
        });
    
        (doc as any).autoTable({
            head: [['Date', 'Details', 'Debit (Rs.)', 'Credit (Rs.)', 'Balance (Rs.)']],
            body: body,
            startY: 45,
            headStyles: getHeadStyles(),
            theme: 'grid',
            didDrawCell: (data: any) => {
                if (data.row.raw[0]?.content) {
                    data.cell.styles.lineWidth = 0;
                    (doc as any).autoTable({
                        ...data.row.raw[0].content,
                        startY: data.cell.y + 1,
                        margin: { left: data.cell.x + 1 }
                    });
                }
            },
            columnStyles: {
                0: { cellWidth: 25 },
                1: { cellWidth: 'auto' },
                2: { halign: 'right', cellWidth: 25 },
                3: { halign: 'right', cellWidth: 25 },
                4: { halign: 'right', cellWidth: 30 }
            }
        });
    
        addReportFooter(doc);
        doc.save(`ledger_${sd.name}_${new Date().toISOString().split('T')[0]}.pdf`);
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
                                <AccordionTrigger className="hover:no-underline" onClick={() => handleSelectSd(sd.id)}>
                                    <div className="flex justify-between items-center w-full pr-4">
                                        <div className="text-left">
                                            <p className="font-bold text-base">{sd.name}</p>
                                            <p className="text-sm text-muted-foreground">{sd.areaName}</p>
                                        </div>
                                        <div className='flex gap-4 items-center'>
                                            <p className={`text-right font-semibold ${(sd.walletBalance || 0) <= 0 ? 'text-red-600' : 'text-green-600'}`}>Wallet: Rs. {(sd.walletBalance || 0).toFixed(2)}</p>
                                            <p className="text-right font-semibold text-red-600">Outstanding: Rs. {sd.outstandingAmount.toFixed(2)}</p>
                                        </div>
                                    </div>
                                </AccordionTrigger>
                                <AccordionContent>
                                    <div className="p-2 bg-muted/30 rounded-lg">
                                        <div className="flex justify-end items-center gap-2 mb-2">
                                            <Button size="sm" onClick={() => handleOpenTransactionDialog(sd)}><PlusCircle className="mr-2 h-4 w-4" /> Add Transaction</Button>
                                            <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(sd.id)} disabled={ledgerData.length === 0}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                                        </div>
                                        <Table>
                                            <TableHeader><TableRow>
                                                <TableHead className="w-8"></TableHead>
                                                <TableHead>Date</TableHead>
                                                <TableHead>Details</TableHead>
                                                <TableHead className="text-right">Debit</TableHead>
                                                <TableHead className="text-right">Credit</TableHead>
                                                <TableHead className="text-right">Balance</TableHead>
                                            </TableRow></TableHeader>
                                            <TableBody>
                                                <TableRow className="bg-muted/50 font-semibold">
                                                    <TableCell></TableCell>
                                                    <TableCell colSpan={4} className="text-right">Opening Balance</TableCell>
                                                    <TableCell className="text-right">Rs. {initialBalance.toFixed(2)}</TableCell>
                                                </TableRow>
                                                {ledgerData.map(t => (
                                                    <React.Fragment key={t.id}>
                                                    <TableRow>
                                                        <TableCell>
                                                          {t.ledgerEntryObject && (
                                                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setExpandedTransaction(expandedTransaction === t.id ? null : t.id)}>
                                                              {expandedTransaction === t.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                            </Button>
                                                          )}
                                                        </TableCell>
                                                        <TableCell>{t.date.toLocaleDateString()}</TableCell>
                                                        <TableCell>{t.details}</TableCell>
                                                        <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                                        <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                                                        <TableCell className="text-right font-medium">Rs. {t.balance.toFixed(2)}</TableCell>
                                                    </TableRow>
                                                    {expandedTransaction === t.id && t.ledgerEntryObject && (
                                                      <TableRow className="bg-muted/20">
                                                        <TableCell colSpan={6} className="p-2">
                                                            <div className="p-3 rounded-md border bg-background grid grid-cols-2 gap-x-8 gap-y-2">
                                                                <DetailRow label="Transaction Type" value={t.ledgerEntryObject.type} />
                                                                <DetailRow label="Company" value={t.ledgerEntryObject.companyName} />
                                                                <DetailRow label="Product" value={t.ledgerEntryObject.productName} />
                                                                <DetailRow label="New Amount" value={t.ledgerEntryObject.newAmount?.toFixed(2)} />
                                                                <DetailRow label="Trade Offer" value={`${t.ledgerEntryObject.tradeOfferType} (${t.ledgerEntryObject.tradeOfferValue})`} />
                                                                <DetailRow label="Claim Adjustment" value={t.ledgerEntryObject.claimAdjustment?.toFixed(2)} />
                                                                <DetailRow label="Final Invoice Value" value={t.ledgerEntryObject.invoiceValue?.toFixed(2)} />
                                                                <DetailRow label="Actual Amount Received" value={t.ledgerEntryObject.actualAmountReceived?.toFixed(2)} />
                                                                <DetailRow label="Slip No." value={t.ledgerEntryObject.slipNo} />
                                                                <DetailRow label="Easypaisa ID" value={t.ledgerEntryObject.easypaisaId} />
                                                                <DetailRow label="Cheque No." value={t.ledgerEntryObject.chequeNo} />
                                                                <DetailRow label="Bank Name" value={t.ledgerEntryObject.bankName} />
                                                                <DetailRow label="Notes" value={t.ledgerEntryObject.notes} />
                                                            </div>
                                                        </TableCell>
                                                      </TableRow>
                                                    )}
                                                    </React.Fragment>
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
                            <Label>Transaction Type</Label>
                            <Select value={transactionFormData.type} onValueChange={(v) => setTransactionFormData(p => ({ ...p, type: v as any }))}>
                                <SelectTrigger><SelectValue/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Invoice">Invoice</SelectItem>
                                    <SelectItem value="Amount Received">Amount Received</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        
                        <div><Label>{transactionFormData.type === 'Amount Received' ? 'Amount Received' : 'New Amount'} (Rs.)</Label><Input type="number" value={transactionFormData.newAmount} onChange={(e) => setTransactionFormData(p => ({...p, newAmount: parseFloat(e.target.value) || 0, amount: parseFloat(e.target.value) || 0}))}/></div>
                        <div><Label>Actual Received Amount (Rs.)</Label><Input type="number" value={transactionFormData.actualAmountReceived} onChange={(e) => setTransactionFormData(p => ({...p, actualAmountReceived: parseFloat(e.target.value) || 0}))} /></div>
                        
                        <div className="p-3 border rounded-md space-y-3"><Label>Trade Offer</Label><div className="grid grid-cols-2 gap-2"><Select value={transactionFormData.tradeOfferType} onValueChange={(v) => setTransactionFormData(p => ({...p, tradeOfferType: v as any, tradeOfferValue: 0}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Percentage">Percentage</SelectItem><SelectItem value="Fixed">Fixed</SelectItem><SelectItem value="Per Box">Per Box</SelectItem></SelectContent></Select><Input type="number" value={transactionFormData.tradeOfferValue} onChange={(e) => setTransactionFormData(p => ({...p, tradeOfferValue: parseFloat(e.target.value) || 0}))} /></div></div>
                        <div className="grid grid-cols-2 gap-2"><div><Label>Company</Label><Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}><SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div><div><Label>Product</Label><Select value={transactionFormData.productId} onValueChange={(v) => { const prod = products.find(p => p.id === v); setTransactionFormData(p => ({...p, productId: v, productPrice: prod?.pricePerBox || 0 }))}}><SelectTrigger disabled={!transactionFormData.companyId}><Package className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{filteredProducts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div></div>
                        
                        {transactionFormData.type === 'Amount Received' && (
                            <div className='border p-3 rounded-md space-y-3'>
                                <Label>Payment Details</Label>
                                 <div className="grid grid-cols-2 gap-4">
                                    <div><Label className='text-xs'>Slip No.</Label><Input value={transactionFormData.slipNo} onChange={e => setTransactionFormData(p=>({...p, slipNo: e.target.value}))}/></div>
                                    <div><Label className='text-xs'>Easypaisa ID</Label><Input value={transactionFormData.easypaisaId} onChange={e => setTransactionFormData(p=>({...p, easypaisaId: e.target.value}))}/></div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div><Label className='text-xs'>Cheque No.</Label><Input value={transactionFormData.chequeNo} onChange={e => setTransactionFormData(p=>({...p, chequeNo: e.target.value}))}/></div>
                                    <div><Label className='text-xs'>Bank Name</Label><Input value={transactionFormData.bankName} onChange={e => setTransactionFormData(p=>({...p, bankName: e.target.value}))}/></div>
                                </div>
                            </div>
                        )}


                        <div className="p-3 border rounded-md space-y-2 bg-muted/50"><h4 className="font-semibold text-sm">Calculations</h4><div className="flex justify-between text-sm"><span className="text-muted-foreground">Claim Adjustment:</span><span className="font-medium">Rs. {claimAdjustment.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Final Value:</span><span className="font-bold text-primary">Rs. {invoiceValue.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (with offer):</span><span className="font-medium">{boxesWithOffer.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (without offer):</span><span className="font-medium">{boxesWithoutOffer.toFixed(2)}</span></div></div>

                        <div><Label>Notes</Label><Textarea value={transactionFormData.notes} onChange={(e) => setTransactionFormData(p => ({...p, notes: e.target.value}))}/></div>
                    </div>
                    <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Add Transaction"}</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

