
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Loader2, Download, BookOpen, Info, Printer, ShoppingCart, Wallet, PlusCircle, CalendarIcon, Building2, Package, Search, Banknote, User } from 'lucide-react';
import type { SubDistributor, Order, Payment, Transaction, LedgerEntry, Product, Company, DeliveryMan, Voucher, ReceiverAccount } from '@/types';
import { collection, getDocs, query, orderBy, where, runTransaction, doc, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import OrderBillView from '@/components/shared/OrderBillView';
import { format, startOfDay, endOfDay, isWithinInterval, startOfMonth, endOfMonth } from 'date-fns';
import { Label } from '@/components/ui/label';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { banks, mobileServices, receiverAccounts } from '@/lib/constants';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { AppLogo } from '../shared/AppLogo';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from "react-day-picker";
import { ScrollArea } from '@/components/ui/scroll-area';


interface SdLedgerGeneratorProps {
  preselectedSdId?: string;
}

type LedgerTransaction = {
    docDate: Date;
    docNum: string;
    description: string;
    orderQty?: number;
    debit: number;
    credit: number;
    balance: number;
    originalDocId: string;
    orderObject?: Order;
};

const initialTransactionData: Omit<LedgerEntry, 'id' | 'sdId' | 'sdName' | 'recordedById' | 'recordedByName' | 'balanceAfter' | 'companyName' | 'productName'> = {
    date: new Date().toISOString(),
    type: 'Amount Received',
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
    paymentChannel: 'Bank',
    bankName: '',
    bankPaymentMethod: 'Online Transfer',
    mobileService: 'JazzCash',
    receiverAccount: 'Bank-A - Bank Acc#1',
    slipNo: '',
    chequeNo: '',
    dbNumber: '',
    transactionId: '',
    easypaisaId: '',
    cashHandingOverPersonName: '',
    cashHandingOverPersonCnic: '',
    cashHandedOverToPersonName: '',
    cashHandedOverToPersonCnic: '',
    verifyingPersonName: '',
    verifyingPersonRole: '',
};

export default function SdLedgerGenerator({ preselectedSdId }: SdLedgerGeneratorProps) {
    const { currentUser } = useAuth();
    const { toast } = useToast();

    const [sds, setSds] = useState<SubDistributor[]>([]);
    const [companies, setCompanies] = useState<Company[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [deliveryMen, setDeliveryMen] = useState<DeliveryMan[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isLedgerLoading, setIsLedgerLoading] = useState(false);
    
    const [selectedSdId, setSelectedSdId] = useState<string>(preselectedSdId || '');
    const [ledgerData, setLedgerData] = useState<LedgerTransaction[]>([]);
    const [openingBalance, setOpeningBalance] = useState(0);
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');

    const [isTransactionDialogOpen, setIsTransactionDialogOpen] = useState(false);
    const [selectedSdForTransaction, setSelectedSdForTransaction] = useState<SubDistributor | null>(null);
    const [transactionFormData, setTransactionFormData] = useState(initialTransactionData);
    
    const [claimAdjustment, setClaimAdjustment] = useState(0);
    const [invoiceValue, setInvoiceValue] = useState(0);
    const [boxesWithOffer, setBoxesWithOffer] = useState(0);
    const [boxesWithoutOffer, setBoxesWithoutOffer] = useState(0);
    
    const [sdLoanAmount, setSdLoanAmount] = useState(0);
    const [sdLoanDate, setSdLoanDate] = useState<Date | undefined>(new Date());
    const [sdLoanDeliveryManId, setSdLoanDeliveryManId] = useState('');
    const [sdLoanRepayAccountId, setSdLoanRepayAccountId] = useState('');
    const [sdLoanDetails, setSdLoanDetails] = useState('');

    const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);
    const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [sdsSnap, companiesSnap, productsSnap, deliveryMenSnap] = await Promise.all([
                getDocs(query(collection(db, 'sds'), orderBy('name'))),
                getDocs(query(collection(db, 'companies'), orderBy('name'))),
                getDocs(query(collection(db, 'products'), orderBy('name'))),
                getDocs(query(collection(db, 'deliveryMen'), orderBy('name'))),
            ]);
            const fetchedSds = sdsSnap.docs.map(d => ({ id: d.id, ...d.data() } as SubDistributor));
            setSds(fetchedSds);
            setCompanies(companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
            setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
            setDeliveryMen(deliveryMenSnap.docs.map(d => ({ id: d.id, ...d.data() } as DeliveryMan)));
            return { sds: fetchedSds };
        } catch (error) {
            toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
            return { sds: [] };
        } finally {
            setIsLoading(false);
        }
    }, [toast]);
    
    const generateLedger = useCallback(async (sdId: string, currentSds: SubDistributor[]) => {
        if (!sdId) {
            setLedgerData([]);
            setOpeningBalance(0);
            return;
        }
        setIsLedgerLoading(true);
        try {
            let sd = currentSds.find(s => s.id === sdId);
             if (!sd) {
                const { sds: refreshedSds } = await fetchData();
                const freshSd = refreshedSds.find(s => s.id === sdId);
                if (!freshSd) {
                   throw new Error("Sub-Distributor not found.");
                }
                sd = freshSd;
            }
            
            const ordersQuery = query(collection(db, 'orders'), where('sdId', '==', sdId));
            const entriesQuery = query(collection(db, 'ledgerEntries'), where('sdId', '==', sdId));
            const vouchersQuery = query(collection(db, 'vouchers'), where('sdId', '==', sdId), where('type', '==', 'SD Loan Repayment'));

            const [ordersSnap, entriesSnap, vouchersSnap] = await Promise.all([
                getDocs(ordersQuery),
                getDocs(entriesQuery),
                getDocs(vouchersQuery)
            ]);
            
            type RawTransaction = { date: Date; docNum: string; description: string; orderQty?: number; debit: number; credit: number; originalDocId: string; orderObject?: Order };
            let allRawTransactions: RawTransaction[] = [];
            
            ordersSnap.docs.forEach(doc => {
                const order = { id: doc.id, ...doc.data() } as Order;
                
                const companyProductIds = selectedCompanyId !== 'all' 
                    ? new Set(products.filter(p => p.companyId === selectedCompanyId).map(p => p.id))
                    : null;
                
                const itemsForCompany = companyProductIds 
                    ? order.items.filter(item => companyProductIds.has(item.productId))
                    : order.items;

                if (itemsForCompany.length > 0 || !companyProductIds) {
                    const totalCartons = itemsForCompany.reduce((sum, item) => sum + (item.cartonQuantity || 0), 0);
                    const totalAmountForCompany = itemsForCompany.reduce((sum, item) => sum + item.netAmount, 0);

                    allRawTransactions.push({
                        date: new Date(order.date),
                        docNum: order.orderId?.slice(-5) || doc.id.slice(-5),
                        description: `Based on Sales Orders ${order.orderId}`,
                        orderQty: totalCartons,
                        debit: selectedCompanyId === 'all' ? order.totalAmount : totalAmountForCompany,
                        credit: 0,
                        originalDocId: doc.id,
                        orderObject: order
                    });

                    const totalReturnValue = (order.returnedItems || []).reduce((acc, item) => {
                        const productMatches = companyProductIds ? companyProductIds.has(item.productId) : true;
                        if(productMatches) return acc + (item.unitPrice * item.returnedQuantity);
                        return acc;
                    }, 0);

                    if (totalReturnValue > 0) {
                         allRawTransactions.push({
                            date: new Date(order.date),
                            docNum: `RTN-${order.orderId?.slice(-5) || doc.id.slice(-5)}`,
                            description: `Sales Return for Order ${order.orderId}`,
                            debit: 0,
                            credit: totalReturnValue,
                            originalDocId: `${doc.id}-return`,
                            orderObject: order
                        });
                    }
                }
            });

            entriesSnap.docs.forEach(doc => {
                const entry = { id: doc.id, ...doc.data() } as LedgerEntry;
                if (selectedCompanyId !== 'all' && entry.companyId && entry.companyId !== selectedCompanyId) {
                    return;
                }
                if (entry.type === 'Amount Received') {
                    allRawTransactions.push({
                        date: new Date(entry.date),
                        docNum: doc.id.slice(-5),
                        description: entry.notes || `Payment received via ${entry.paymentChannel || 'Unknown'}.`,
                        debit: 0,
                        credit: entry.amount,
                        originalDocId: doc.id
                    });
                } else if (entry.type === 'Invoice') {
                    allRawTransactions.push({
                        date: new Date(entry.date),
                        docNum: doc.id.slice(-5),
                        description: entry.notes || `Manual Voucher for ${entry.companyName || 'Unknown Company'} (Debit)`,
                        debit: entry.invoiceValue || entry.amount || 0,
                        credit: 0,
                        originalDocId: doc.id
                    });
                }
            });
            
            vouchersSnap.docs.forEach(doc => {
                 const voucher = { id: doc.id, ...doc.data() } as Voucher;
                 allRawTransactions.push({
                    date: new Date(voucher.date),
                    docNum: voucher.voucherId?.slice(-5) || doc.id.slice(-5),
                    description: voucher.details || `SD Vouchers (Loan Repayment)`,
                    debit: 0,
                    credit: voucher.amount,
                    originalDocId: doc.id
                });
            });

            allRawTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());

            // Calculate Opening Balance
            let openingBal = 0;
            const transactionsBeforeDateRange = allRawTransactions.filter(t => 
                dateRange?.from ? t.date < startOfDay(dateRange.from) : false
            );
            openingBal = transactionsBeforeDateRange.reduce((bal, t) => bal + t.debit - t.credit, 0);

            const transactionsInDateRange = allRawTransactions.filter(t =>
                dateRange?.from ? isWithinInterval(t.date, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to || dateRange.from) }) : true
            );

            let currentBalance = openingBal;
            const transactionsWithBalance = transactionsInDateRange.map(t => {
                currentBalance = currentBalance + t.debit - t.credit;
                return { ...t, docDate: t.date, balance: currentBalance };
            });

            setOpeningBalance(openingBal);
            setLedgerData(transactionsWithBalance);
        } catch (error) {
            console.error("Error generating ledger", error);
            toast({ title: "Error", description: "Could not generate the ledger.", variant: "destructive" });
        }
        setIsLedgerLoading(false);
    }, [toast, dateRange, fetchData, products, selectedCompanyId]);

    useEffect(() => {
        fetchData().then(({ sds }) => {
            if (preselectedSdId && sds.length > 0) {
                generateLedger(preselectedSdId, sds);
            }
        });
    }, [fetchData, preselectedSdId, generateLedger]);
    
    useEffect(() => {
        if(selectedSdId && sds.length > 0) {
            generateLedger(selectedSdId, sds);
        }
    }, [selectedSdId, dateRange, sds, generateLedger]);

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
        let finalValue = newAmount || 0;

        if (tradeOfferType === 'Percentage') {
            adjustment = finalValue * (tradeOfferValue / 100);
        } else if (tradeOfferType === 'Fixed') {
            adjustment = tradeOfferValue;
        } else if (tradeOfferType === 'Per Box' && product && product.pricePerBox > 0) {
            const boxes = finalValue / product.pricePerBox;
            adjustment = boxes * tradeOfferValue;
        } else {
            adjustment = 0;
        }

        finalValue = (newAmount || 0) + adjustment;
        
        setClaimAdjustment(adjustment);
        setInvoiceValue(finalValue);

        if (product && product.pricePerBox > 0) {
            setBoxesWithOffer(finalValue / product.pricePerBox);
            setBoxesWithoutOffer((newAmount || 0) / product.pricePerBox);
        } else {
            setBoxesWithOffer(0);
            setBoxesWithoutOffer(0);
        }

    }, [transactionFormData, products]);
    
    const handleOpenTransactionDialog = (sd: SubDistributor) => {
        setSelectedSdForTransaction(sd);
        setTransactionFormData(initialTransactionData);
        setSdLoanAmount(0);
        setSdLoanDate(new Date());
        setSdLoanDeliveryManId('');
        setSdLoanRepayAccountId('');
        setSdLoanDetails('');
        setIsTransactionDialogOpen(true);
    };

    const handleTransactionSubmit = async () => {
        if (!selectedSdForTransaction || !currentUser) return;
    
        const isVoucherIncluded = transactionFormData.type === 'Amount Received' && sdLoanAmount > 0;
        if (isVoucherIncluded && (!sdLoanDeliveryManId || !sdLoanRepayAccountId || !sdLoanDetails)) {
            toast({ title: "Validation Error", description: "Please fill all fields for the SD Voucher.", variant: "destructive" });
            return;
        }
    
        setIsSubmitting(true);
        try {
            await runTransaction(db, async (transaction) => {
                const sdRef = doc(db, "sds", selectedSdForTransaction.id);
                const isPayment = transactionFormData.type === 'Amount Received';
                
                let receiverAccountRef;
                if (isPayment) {
                    receiverAccountRef = doc(db, "receiverAccounts", transactionFormData.receiverAccount!);
                }
    
                let repayAccountRef;
                if (isVoucherIncluded) {
                    repayAccountRef = doc(db, "receiverAccounts", sdLoanRepayAccountId);
                }
    
                const sdDoc = await transaction.get(sdRef);
                if (!sdDoc.exists()) throw new Error("Sub-Distributor not found.");
                
                let receiverAccountDoc;
                if (receiverAccountRef) {
                    receiverAccountDoc = await transaction.get(receiverAccountRef);
                }
    
                let repayAccountDoc;
                if (repayAccountRef) {
                    repayAccountDoc = await transaction.get(repayAccountRef);
                    if (!repayAccountDoc.exists()) throw new Error(`Repayment account ${sdLoanRepayAccountId} not found.`);
                }
    
                const sdData = sdDoc.data() as SubDistributor;
    
                if (isPayment) {
                    const actualAmountReceived = transactionFormData.amount || 0;
                    const totalCreditToWallet = actualAmountReceived + (isVoucherIncluded ? sdLoanAmount : 0);
    
                    if (totalCreditToWallet <= 0) {
                        throw new Error("Total amount to credit must be positive.");
                    }
    
                    if (receiverAccountDoc && !receiverAccountDoc.exists()) {
                        transaction.set(receiverAccountRef!, { balance: actualAmountReceived });
                    } else if (receiverAccountDoc) {
                        const currentBalance = receiverAccountDoc.data().balance || 0;
                        transaction.update(receiverAccountRef!, { balance: currentBalance + actualAmountReceived });
                    }
    
                    let outstanding = sdData.outstandingAmount || 0;
                    let wallet = sdData.walletBalance || 0;
                    let amountToSettle = totalCreditToWallet;
    
                    if (outstanding > 0) {
                        const amountForDebt = Math.min(amountToSettle, outstanding);
                        outstanding -= amountForDebt;
                        amountToSettle -= amountForDebt;
                    }
    
                    wallet += amountToSettle;
                    transaction.update(sdRef, { outstandingAmount: outstanding, walletBalance: wallet });
    
                } else { // Invoice
                    const newOutstandingAmount = (sdData.outstandingAmount || 0) + invoiceValue;
                    transaction.update(sdRef, { outstandingAmount: newOutstandingAmount });
                }
    
                if (isVoucherIncluded && repayAccountDoc) {
                    const currentRepayBalance = repayAccountDoc.data()?.balance || 0;
                    if (currentRepayBalance < sdLoanAmount) {
                        throw new Error(`Insufficient balance in ${sdLoanRepayAccountId}.`);
                    }
                    transaction.update(repayAccountRef!, { balance: currentRepayBalance - sdLoanAmount });
    
                    const deliveryMan = deliveryMen.find(d => d.id === sdLoanDeliveryManId);
                    const voucherRef = doc(collection(db, 'vouchers'));
                    const voucherData: Omit<Voucher, 'id'| 'voucherId'> & {voucherId?: string} = {
                        date: new Date().toISOString(),
                        amount: sdLoanAmount,
                        type: 'SD Loan Repayment',
                        recordedById: currentUser.uid,
                        recordedByName: currentUser.displayName || '',
                        paidFromAccountId: sdLoanRepayAccountId,
                        paidFromAccountName: sdLoanRepayAccountId,
                        sdId: selectedSdForTransaction.id,
                        sdName: selectedSdForTransaction.name,
                        deliveryManId: sdLoanDeliveryManId,
                        deliveryManName: deliveryMan?.name,
                        loanDate: sdLoanDate?.toISOString(),
                        details: sdLoanDetails,
                        verifyingPersonName: transactionFormData.verifyingPersonName || '',
                    };
                    voucherData.voucherId = `VCH-${voucherRef.id.substring(0,6).toUpperCase()}`;
                    transaction.set(voucherRef, voucherData);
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
                    companyId: selectedCompany?.id || '',
                    companyName: selectedCompany?.name || '',
                    productName: selectedProduct?.name || '',
                    claimAdjustment: isPayment ? 0 : claimAdjustment,
                    invoiceValue: isPayment ? 0 : invoiceValue,
                    balanceAfter: 0,
                };
    
                const newEntryRef = doc(collection(db, 'ledgerEntries'));
                transaction.set(newEntryRef, newEntryData);
            });
    
            toast({ title: "Success", description: "Ledger entry added and balances updated." });
            const { sds: updatedSds } = await fetchData();
            if(selectedSdId === selectedSdForTransaction.id) {
                await generateLedger(selectedSdForTransaction.id, updatedSds);
            }
            setIsTransactionDialogOpen(false);
        } catch (error: any) {
            toast({ title: "Error", description: `Failed to add transaction: ${error.message}`, variant: "destructive" });
        }
        setIsSubmitting(false);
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
        doc.setFont('helvetica', 'normal');
        if (dateRange?.from) {
            doc.text(`From Date: ${format(dateRange.from, 'dd-MMMM-yyyy')}`, 200, yPos + 5, { align: 'right' });
            doc.text(`To Date: ${format(dateRange.to || dateRange.from, 'dd-MMMM-yyyy')}`, 200, yPos + 10, { align: 'right' });
        }
        yPos += 25;

        doc.setTextColor(0, 0, 0);
    
        const body = ledgerData.map(t => [
            format(t.docDate, 'dd-MMM-yyyy'),
            t.docNum,
            t.description,
            t.orderQty || '',
            t.debit > 0 ? t.debit.toFixed(2) : '0.00',
            t.credit > 0 ? t.credit.toFixed(2) : '0.00',
            t.balance.toFixed(2)
        ]);
        
        const openingRow = [
          { content: 'Opening Balance', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: openingBalance.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } }
        ];

        const totalDebit = ledgerData.reduce((sum, t) => sum + t.debit, 0);
        const totalCredit = ledgerData.reduce((sum, t) => sum + t.credit, 0);
        const totalRow = [
             { content: 'Total', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
             { content: totalDebit.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } },
             { content: totalCredit.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } },
             ''
        ];

        const closingBalance = ledgerData.length > 0 ? ledgerData[ledgerData.length - 1].balance : openingBalance;
        const closingRow = [
          { content: 'Closing Balance', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: closingBalance.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } }
        ];

        (doc as any).autoTable({
            startY: yPos,
            head: [['Date', 'Doc Num', 'Description', 'Qty (Cartons)', 'Debit', 'Credit', 'Balance']],
            body: [openingRow, ...body, totalRow, closingRow],
            theme: 'striped',
            headStyles: { ...getHeadStyles(), fontSize: 8, halign: 'center', lineWidth: { top: 0.5, bottom: 0.5 }, lineColor: 0 },
            bodyStyles: { fontSize: 7, halign: 'center' },
            footStyles: { fontSize: 8, fontStyle: 'bold', halign: 'center' },
            columnStyles: {
                2: { halign: 'left', cellWidth: 'auto' },
                3: { halign: 'center' },
                4: { halign: 'right' },
                5: { halign: 'right' },
                6: { halign: 'right' },
            },
        });
        
        let finalYPos = (doc as any).lastAutoTable.finalY + 10;
        addReportFooter(doc, finalYPos);
        doc.save(`ledger_${sd.name}.pdf`);
    };
    
    
    const selectedSd = useMemo(() => sds.find(s => s.id === selectedSdId), [sds, selectedSdId]);

    const closingBalance = useMemo(() => {
        if (ledgerData.length === 0) return openingBalance;
        return ledgerData[ledgerData.length - 1].balance;
    }, [ledgerData, openingBalance]);

    const handleViewBill = (order: Order) => {
      setSelectedOrderBill(order);
      setIsBillDialogOpen(true);
    };

    return (
        <>
            <Card>
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                        <CardTitle className="flex items-center"><BookOpen className="mr-2 h-6 w-6 text-primary"/>SD Ledger</CardTitle>
                        <CardDescription>View detailed ledgers for each Sub-Distributor.</CardDescription>
                        </div>
                         <Button size="sm" onClick={() => selectedSd && handleOpenTransactionDialog(selectedSd)} disabled={!selectedSdId}><PlusCircle className="mr-2 h-4 w-4" /> Add Transaction</Button>
                    </div>
                    <div className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                        <div className="space-y-2">
                            <Label>Select Sub Distributor</Label>
                            <Select onValueChange={(v) => setSelectedSdId(v)} value={selectedSdId} disabled={isLoading}>
                                <SelectTrigger><ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder={isLoading ? 'Loading...' : 'Select an SD'} /></SelectTrigger>
                                <SelectContent><>{sds.map(sd => <SelectItem key={sd.id} value={sd.id}>{sd.name}</SelectItem>)}</>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Filter by Company</Label>
                            <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                                <SelectTrigger><Building2 className="mr-2 h-4 w-4 text-muted-foreground" /><SelectValue placeholder="All Companies"/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Companies</SelectItem>
                                    {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLedgerLoading ? (
                        <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
                    ) : !selectedSdId ? (
                        <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground bg-muted/50 rounded-lg"><Info className="h-12 w-12 mb-4" /><p className="text-lg font-semibold">Please select a Sub Distributor.</p><p>The ledger will be displayed here.</p></div>
                    ) : (
                    <>
                    <div className="p-4 rounded-lg border mb-4">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <AppLogo className="h-16 w-16" />
                                    <div>
                                        <h2 className="text-2xl font-bold text-primary">KM Company Pvt Ltd Islamabad</h2>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <h3 className="text-lg font-bold text-primary">Customer Ledger</h3>
                                    {dateRange?.from && (
                                        <div className="text-sm text-muted-foreground">
                                            <p>From: {format(dateRange.from, 'dd-MMMM-yyyy')}</p>
                                            <p>To: {format(dateRange.to || dateRange.from, 'dd-MMMM-yyyy')}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                           <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <div className="text-sm space-y-1">
                                    <p><span className="font-semibold">SD-ID:</span> {selectedSd?.sdCode || selectedSd?.id}</p>
                                    <p><span className="font-semibold">SD Name:</span> {selectedSd?.name}</p>
                                </div>
                                 <div className="text-sm space-y-1">
                                    <p><span className="font-semibold">SD Address:</span> {selectedSd?.location}</p>
                                    <p><span className="font-semibold">Contact:</span> {selectedSd?.contactPhone}</p>
                                </div>
                                <Card className="bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"><CardHeader className="p-3 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Wallet Balance</CardTitle><Wallet className="w-5 h-5 text-green-600"/></CardHeader><CardContent className="p-3 pt-0"><p className="text-2xl font-bold text-green-700">Rs. {(selectedSd?.walletBalance || 0).toFixed(2)}</p></CardContent></Card>
                                <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"><CardHeader className="p-3 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Outstanding</CardTitle><Wallet className="w-5 h-5 text-red-600"/></CardHeader><CardContent className="p-3 pt-0"><p className="text-2xl font-bold text-red-700">Rs. {(selectedSd?.outstandingAmount || 0).toFixed(2)}</p></CardContent></Card>
                            </div>
                        </div>
                    </div>
                    <Button onClick={handleDownloadLedger} size="sm" variant="outline" disabled={!selectedSdId}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                    <Table className="mt-4">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Doc Num</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="text-center">Qty (Cartons)</TableHead>
                                <TableHead className="text-right">Debit</TableHead>
                                <TableHead className="text-right">Credit</TableHead>
                                <TableHead className="text-right">Balance</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow className="font-bold bg-muted/50">
                                <TableCell colSpan={6} className="text-right">Opening Balance</TableCell>
                                <TableCell className="text-right">{openingBalance.toFixed(2)}</TableCell>
                            </TableRow>
                            {ledgerData.length > 0 ? ledgerData.map(t => (
                                <TableRow key={t.originalDocId}>
                                    <TableCell>{format(t.docDate, 'dd-MMM-yyyy')}</TableCell>
                                    <TableCell>{t.docNum}</TableCell>
                                    <TableCell>
                                        {t.orderObject ? (
                                            <Button variant="link" className="p-0 h-auto" onClick={() => handleViewBill(t.orderObject!)}>
                                                {t.description}
                                            </Button>
                                        ) : (
                                            t.description
                                        )}
                                    </TableCell>
                                    <TableCell className="text-center">{t.orderQty || '-'}</TableCell>
                                    <TableCell className="text-right">{t.debit > 0 ? t.debit.toFixed(2) : '0.00'}</TableCell>
                                    <TableCell className="text-right">{t.credit > 0 ? t.credit.toFixed(2) : '0.00'}</TableCell>
                                    <TableCell className="text-right font-semibold">{t.balance.toFixed(2)}</TableCell>
                                </TableRow>
                            )) : <TableRow><TableCell colSpan={7} className="text-center h-24">No transactions for this period.</TableCell></TableRow>}
                        </TableBody>
                         <TableFooter>
                             <TableRow className="font-bold bg-muted/50 text-lg">
                                <TableCell colSpan={6} className="text-right">Closing Balance</TableCell>
                                <TableCell className="text-right">{closingBalance.toFixed(2)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                    </>
                    )}
                </CardContent>
            </Card>

             <Dialog open={isTransactionDialogOpen} onOpenChange={setIsTransactionDialogOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader><DialogTitle>New Transaction for {selectedSdForTransaction?.name}</DialogTitle></DialogHeader>
                    <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-2">
                        <div><Label htmlFor="date">Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start"><CalendarIcon className="mr-2 h-4 w-4"/>{transactionFormData.date ? format(new Date(transactionFormData.date), "PPP") : "Select date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={new Date(transactionFormData.date)} onSelect={(d) => setTransactionFormData(p => ({...p, date: d?.toISOString() || ''}))} /></PopoverContent></Popover></div>
                         <div><Label>Transaction Type</Label><Select value={transactionFormData.type} onValueChange={(v) => setTransactionFormData(p => ({ ...p, type: v as any, companyId: '' }))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Invoice">Invoice</SelectItem><SelectItem value="Amount Received">Amount Received</SelectItem></SelectContent></Select></div>
                        {transactionFormData.type === 'Invoice' && (<><div><Label>Company</Label><Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}><SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div><div><Label>New Amount (Rs.)</Label><Input type="number" value={transactionFormData.newAmount} onChange={(e) => setTransactionFormData(p => ({...p, newAmount: parseFloat(e.target.value) || 0, amount: parseFloat(e.target.value) || 0}))}/></div><div className="p-3 border rounded-md space-y-3"><Label>Trade Offer</Label><div className="grid grid-cols-2 gap-2"><Select value={transactionFormData.tradeOfferType} onValueChange={(v) => setTransactionFormData(p => ({...p, tradeOfferType: v as any, tradeOfferValue: 0}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Percentage">Percentage</SelectItem><SelectItem value="Fixed">Fixed</SelectItem><SelectItem value="Per Box">Per Box</SelectItem></SelectContent></Select><Input type="number" value={transactionFormData.tradeOfferValue} onChange={(e) => setTransactionFormData(p => ({...p, tradeOfferValue: parseFloat(e.target.value) || 0}))} /></div></div><div className="grid grid-cols-2 gap-2"><div><Label>Product</Label><Select value={transactionFormData.productId} onValueChange={(v) => { const prod = products.find(p => p.id === v); setTransactionFormData(p => ({...p, productId: v, productPrice: prod?.pricePerBox || 0 }))}}><SelectTrigger disabled={!transactionFormData.companyId}><Package className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{filteredProducts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div></div><div className="p-3 border rounded-md space-y-2 bg-muted/50"><h4 className="font-semibold text-sm">Calculations</h4><div className="flex justify-between text-sm"><span className="text-muted-foreground">Claim Adjustment:</span><span className="font-medium">Rs. {claimAdjustment.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Final Invoice Value:</span><span className="font-bold text-primary">Rs. {invoiceValue.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (with offer):</span><span className="font-medium">{boxesWithOffer.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span className="text-muted-foreground">Boxes (without offer):</span><span className="font-medium">{boxesWithoutOffer.toFixed(2)}</span></div></div></>)}
                        {transactionFormData.type === 'Amount Received' && (<div className='border p-3 rounded-md space-y-4'><div><Label>Amount Received (Rs.)</Label><Input type="number" value={transactionFormData.amount} onChange={(e) => setTransactionFormData(p => ({...p, amount: parseFloat(e.target.value) || 0}))} /></div>
                        <div><Label>For Company</Label><Select value={transactionFormData.companyId} onValueChange={(v) => setTransactionFormData(p => ({...p, companyId: v, productId: ''}))}><SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select company..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
                        <div><Label>Receiver Account</Label><Select value={transactionFormData.receiverAccount} onValueChange={(v) => setTransactionFormData(p => ({...p, receiverAccount: v as any}))} disabled={transactionFormData.paymentChannel === 'Cash'}><SelectTrigger><Wallet className="mr-2 h-4 w-4"/><SelectValue/></SelectTrigger><SelectContent>{receiverAccounts.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></div><div><Label>Payment Channel</Label><RadioGroup value={transactionFormData.paymentChannel} onValueChange={(v) => { const channel = v as any; setTransactionFormData(p => ({...p, paymentChannel: channel, receiverAccount: channel === 'Cash' ? 'KM Cash Wallet' : p.receiverAccount })); }} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Bank" id="bank"/><Label htmlFor="bank">Bank</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Mobile" id="mobile" /><Label htmlFor="mobile">Mobile</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Cash" id="cash"/><Label htmlFor="cash">Cash</Label></div></RadioGroup></div>{transactionFormData.paymentChannel === 'Bank' && (<div className="space-y-2 border-t pt-4"><h4 className="font-semibold text-sm">Bank Details</h4><Select value={transactionFormData.bankName} onValueChange={(v) => setTransactionFormData(p => ({...p, bankName: v}))}><SelectTrigger><Banknote className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Bank..."/></SelectTrigger><SelectContent>{banks.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select><Select value={transactionFormData.bankPaymentMethod} onValueChange={(v) => setTransactionFormData(p => ({...p, bankPaymentMethod: v as any}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Bank Draft">Bank Draft</SelectItem><SelectItem value="Online Transfer">Online Transfer</SelectItem></SelectContent></Select>{transactionFormData.bankPaymentMethod === 'Cheque' && <div><Label className="text-xs">Cheque No.</Label><Input value={transactionFormData.chequeNo} onChange={e => setTransactionFormData(p => ({...p, chequeNo: e.target.value}))}/></div>}{transactionFormData.bankPaymentMethod === 'Bank Draft' && <div><Label className="text-xs">DB No.</Label><Input value={transactionFormData.dbNumber} onChange={e => setTransactionFormData(p => ({...p, dbNumber: e.target.value}))}/></div>}{transactionFormData.bankPaymentMethod === 'Online Transfer' && <div><Label className="text-xs">Transaction ID</Label><Input value={transactionFormData.transactionId} onChange={e => setTransactionFormData(p => ({...p, transactionId: e.target.value}))}/></div>}</div>)}{transactionFormData.paymentChannel === 'Mobile' && (<div className="space-y-2 border-t pt-4"><h4 className="font-semibold text-sm">Mobile Payment Details</h4><Select value={transactionFormData.mobileService} onValueChange={(v) => setTransactionFormData(p => ({...p, mobileService: v as any}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{mobileServices.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select><div><Label className="text-xs">Transaction ID</Label><Input value={transactionFormData.transactionId} onChange={e => setTransactionFormData(p => ({...p, transactionId: e.target.value}))}/></div></div>)}{transactionFormData.paymentChannel === 'Cash' && (<div className="space-y-3 border-t pt-4"><h4 className="font-semibold text-sm">Cash Handover Details</h4><div><Label>Handing Over Person Name</Label><Input value={transactionFormData.cashHandingOverPersonName} onChange={e => setTransactionFormData(p => ({...p, cashHandingOverPersonName: e.target.value}))} /></div><div><Label>Handing Over Person CNIC</Label><Input value={transactionFormData.cashHandingOverPersonCnic} onChange={e => setTransactionFormData(p => ({...p, cashHandedOverPersonCnic: e.target.value}))} /></div><div><Label>Handed Over To Person Name</Label><Input value={transactionFormData.cashHandedOverToPersonName} onChange={e => setTransactionFormData(p => ({...p, cashHandedOverToPersonName: e.target.value}))} /></div><div><Label>Handed Over To Person CNIC</Label><Input value={transactionFormData.cashHandedOverToPersonCnic} onChange={e => setTransactionFormData(p => ({...p, cashHandedOverToPersonCnic: e.target.value}))} /></div></div>)}
                                <Accordion type="single" collapsible><AccordionItem value="item-1"><AccordionTrigger>SD Vouchers (Loan Repayment)</AccordionTrigger><AccordionContent className="space-y-4 pt-2"><div><Label>Delivery Person</Label><Select value={sdLoanDeliveryManId} onValueChange={setSdLoanDeliveryManId}><SelectTrigger><User className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{deliveryMen.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div><div><Label>Loan Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start"><CalendarIcon className="mr-2 h-4 w-4"/>{sdLoanDate ? format(sdLoanDate, "PPP") : "Select date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={sdLoanDate} onSelect={setSdLoanDate} /></PopoverContent></Popover></div><div><Label>Loan Value (Rs.)</Label><Input type="number" value={sdLoanAmount} onChange={e => setSdLoanAmount(parseFloat(e.target.value) || 0)} /></div><div><Label>Loan Details</Label><Textarea value={sdLoanDetails} onChange={e => setSdLoanDetails(e.target.value)} placeholder="Reason for the loan (e.g., Fuel)" /></div><div><Label>Repay From Company Account</Label><Select value={sdLoanRepayAccountId} onValueChange={setSdLoanRepayAccountId}><SelectTrigger><Wallet className="mr-2 h-4 w-4"/><SelectValue placeholder="Select account..."/></SelectTrigger><SelectContent>{receiverAccounts.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></div></AccordionContent></AccordionItem></Accordion>
                            </div>
                        )}
                        <div><Label>Notes</Label><Textarea value={transactionFormData.notes} onChange={(e) => setTransactionFormData(p => ({...p, notes: e.target.value}))}/></div><div className="border-t pt-4 space-y-3"><h4 className="font-semibold">Payment Verifying Person</h4><div><Label>Name</Label><Input value={transactionFormData.verifyingPersonName} onChange={e => setTransactionFormData(p => ({...p, verifyingPersonName: e.target.value}))} /></div><div><Label>Role in KM Application</Label><Input value={transactionFormData.verifyingPersonRole} onChange={e => setTransactionFormData(p => ({...p, verifyingPersonRole: e.target.value}))} /></div></div>
                    </div>
                    <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Add Transaction"}</Button></DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader><DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle></DialogHeader>
                    <ScrollArea className="max-h-[70vh]">
                        {selectedOrderBill && <OrderBillView order={selectedOrderBill} products={products} />}
                    </ScrollArea>
                    <DialogFooter className="gap-2 sm:justify-end">
                        <DialogClose asChild>
                        <Button type="button" variant="outline">Close</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
