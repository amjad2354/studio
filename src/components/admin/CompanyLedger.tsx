
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Loader2, Download, BookOpen } from 'lucide-react';
import type { CompanyInvoice, Voucher, CompanyReturn } from '@/types';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format, startOfMonth, endOfMonth, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { AppLogo } from '../shared/AppLogo';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from "react-day-picker";
import { Label } from '../ui/label';

interface CompanyLedgerProps {
  companyId?: string;
  companyName?: string;
}

type LedgerTransaction = {
  docDate: Date;
  docNum: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
};

type RawTransaction = {
    date: Date;
    docNum: string;
    description: string;
    debit: number;
    credit: number;
};


export default function CompanyLedger({ companyId, companyName }: CompanyLedgerProps) {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [allTransactions, setAllTransactions] = useState<RawTransaction[]>([]);
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    
    const fetchData = useCallback(async () => {
        if (!companyId) return;
        setIsLoading(true);
        try {
            const invoicesQuery = query(collection(db, 'companyInvoices'), where('companyId', '==', companyId));
            const vouchersQuery = query(collection(db, 'vouchers'), where('companyId', '==', companyId), where('type', '==', 'Company Payment'));
            const returnsQuery = query(collection(db, 'companyReturns'), where('companyId', '==', companyId));

            const [invoicesSnap, vouchersSnap, returnsSnap] = await Promise.all([
                getDocs(invoicesQuery),
                getDocs(vouchersQuery),
                getDocs(returnsQuery),
            ]);

            const allTransactionsRaw: RawTransaction[] = [];

            invoicesSnap.forEach(d => {
                const invoice = d.data() as CompanyInvoice;
                allTransactionsRaw.push({
                    date: new Date(invoice.date),
                    docNum: invoice.invoiceNumber?.slice(-5) || d.id.slice(-5),
                    description: `On base of Order Place: ${invoice.invoiceNumber}`,
                    debit: 0,
                    credit: invoice.totalAmount,
                });
            });

            vouchersSnap.forEach(d => {
                const voucher = d.data() as Voucher;
                let paymentDetail = '';
                if (voucher.companyPaymentMethod === 'Bank') {
                    switch (voucher.bankPaymentMethod) {
                        case 'Online Transfer': paymentDetail = `Slip No: ${voucher.slipNo}`; break;
                        case 'Cheque': paymentDetail = `Cheque No: ${voucher.chequeNo}`; break;
                        case 'Bank Draft': paymentDetail = `DB No: ${voucher.dbNumber}`; break;
                        case 'Pay Order': paymentDetail = `Pay Order No: ${voucher.payOrderNo}`; break;
                    }
                } else if (voucher.companyPaymentMethod === 'Mobile') {
                    paymentDetail = `Transaction ID: ${voucher.transactionId}`;
                }
                const description = `Payment via ${voucher.companyPaymentMethod} (${paymentDetail})`;

                allTransactionsRaw.push({
                    date: new Date(voucher.date),
                    docNum: voucher.voucherId?.slice(-5) || d.id.substring(0, 6),
                    description: description,
                    debit: voucher.amount,
                    credit: 0,
                });
            });

            returnsSnap.forEach(d => {
                const returnData = d.data() as CompanyReturn;
                allTransactionsRaw.push({
                    date: new Date(returnData.date),
                    docNum: returnData.returnId?.slice(-5) || d.id.substring(0, 6),
                    description: `Return to Company #${returnData.returnId}`,
                    debit: returnData.totalReturnValue,
                    credit: 0,
                });
            });
            
            allTransactionsRaw.sort((a, b) => a.date.getTime() - b.date.getTime());
            setAllTransactions(allTransactionsRaw);

        } catch (error) {
            console.error("Failed to fetch company ledger", error);
            toast({ title: 'Error', description: 'Failed to fetch company ledger.', variant: 'destructive' });
        }
        setIsLoading(false);
    }, [companyId, toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const { transactions, openingBalance, closingBalance, totalDebit, totalCredit } = useMemo(() => {
        const transactionsBeforeDateRange = allTransactions.filter(t => 
            dateRange?.from ? t.date < startOfDay(dateRange.from) : false
        );
        const openingBal = transactionsBeforeDateRange.reduce((bal, t) => bal + t.credit - t.debit, 0);

        const transactionsInDateRange = allTransactions.filter(t =>
            dateRange?.from ? isWithinInterval(t.date, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to || dateRange.from) }) : true
        );
        
        let currentBalance = openingBal;
        const transactionsWithBalance = transactionsInDateRange.map(t => {
            currentBalance = currentBalance + t.credit - t.debit;
            return { ...t, docDate: t.date, balance: currentBalance };
        });

        const totals = transactionsInDateRange.reduce((acc, t) => {
            acc.debit += t.debit;
            acc.credit += t.credit;
            return acc;
        }, { debit: 0, credit: 0 });

        return {
            transactions: transactionsWithBalance,
            openingBalance: openingBal,
            closingBalance: currentBalance,
            totalDebit: totals.debit,
            totalCredit: totals.credit
        };
    }, [allTransactions, dateRange]);
    
    const handleDownloadPdf = () => {
        if (!companyName || !companyId) return;
        const doc = new jsPDF();
    
        doc.setFontSize(22);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(41, 128, 185);
        doc.text('KM Company Pvt Ltd-Rwp/ISB-Sole', 105, 15, { align: 'center' });
    
        doc.setFillColor(41, 128, 185);
        doc.circle(187.5, 15.5, 7.5, 'F');
        
        doc.setFontSize(16);
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.text('KM', 187.5, 16.5, { align: 'center' });

        let yPos = 35;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(`Company Ledger: ${companyName}`, 14, yPos);
        const dateTitle = dateRange?.from ? `${format(dateRange.from, 'dd-MM-yyyy')} to ${format(dateRange.to || dateRange.from, 'dd-MM-yyyy')}` : 'All Time';
        doc.text(`Date Range: ${dateTitle}`, 200, yPos, { align: 'right' });
        yPos += 15;
        
        const tableBody: (string|number)[][] = [
             ['', '', { content: 'Opening Balance', styles: { fontStyle: 'bold', halign: 'right' } }, '', '', `Rs. ${openingBalance.toFixed(2)}`],
            ...transactions.map(t => [
                format(t.docDate, 'dd-MMM-yyyy'),
                t.docNum,
                t.description,
                t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-',
                t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-',
                `Rs. ${t.balance.toFixed(2)}`
            ]),
        ];

        (doc as any).autoTable({
            head: [['Document Date', 'Doc Num', 'Description', 'Debit (Paid/Returned)', 'Credit (Invoiced)', 'Balance (Payable)']],
            body: tableBody,
            foot: [
                ['', '', 'Totals for Period', `Rs. ${totalDebit.toFixed(2)}`, `Rs. ${totalCredit.toFixed(2)}`, ''],
                ['', '', 'Closing Balance', '', '', `Rs. ${closingBalance.toFixed(2)}`],
            ],
            startY: yPos,
            headStyles: getHeadStyles(),
            footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] },
            theme: 'striped',
            columnStyles: {
                2: { halign: 'left' },
                3: { halign: 'right' },
                4: { halign: 'right' },
                5: { halign: 'right' },
            },
            didDrawPage: (data: any) => addReportFooter(doc, data.cursor.y + 15),
        });

        addReportFooter(doc);
        doc.save(`Ledger_${companyName.replace(/ /g, '_')}.pdf`);
    };

    if (isLoading) {
        return <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex justify-between items-start">
                    <div>
                        <CardTitle className="text-xl font-headline flex items-center"><BookOpen className="mr-2 h-5 w-5 text-primary" /> Company Ledger: {companyName}</CardTitle>
                        <CardDescription>A summary of invoices and payments for this company.</CardDescription>
                    </div>
                    <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={!companyId}>
                        <Download className="mr-2 h-4 w-4"/> Download PDF
                    </Button>
                </div>
                 <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="space-y-2">
                        <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
                    </div>
                 </div>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Document Date</TableHead>
                            <TableHead>Doc Num</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="text-right">Debit (Paid/Returned)</TableHead>
                            <TableHead className="text-right">Credit (Invoiced)</TableHead>
                            <TableHead className="text-right">Balance (Payable)</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow className="font-bold bg-muted/20">
                            <TableCell colSpan={5} className="text-right">Opening Balance</TableCell>
                            <TableCell className="text-right">Rs. ${openingBalance.toFixed(2)}</TableCell>
                        </TableRow>
                        {transactions.length === 0 ? (
                            <TableRow><TableCell colSpan={6} className="text-center h-24">No transactions found for the selected period.</TableCell></TableRow>
                        ) : (
                            transactions.map((t, index) => (
                                <TableRow key={`${t.docNum}-${index}`}>
                                    <TableCell>{format(t.docDate, 'PP')}</TableCell>
                                    <TableCell>{t.docNum}</TableCell>
                                    <TableCell>{t.description}</TableCell>
                                    <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                    <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs. ${t.balance.toFixed(2)}</TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                    <TableFooter>
                        <TableRow className="font-bold bg-muted/50">
                            <TableCell colSpan={3} className="text-right">Totals for Period</TableCell>
                            <TableCell className="text-right text-red-600">Rs. ${totalDebit.toFixed(2)}</TableCell>
                            <TableCell className="text-right text-green-600">Rs. ${totalCredit.toFixed(2)}</TableCell>
                            <TableCell></TableCell>
                        </TableRow>
                        <TableRow className="font-bold text-lg bg-muted">
                            <TableCell colSpan={5} className="text-right">Closing Balance</TableCell>
                            <TableCell className="text-right">Rs. ${closingBalance.toFixed(2)}</TableCell>
                        </TableRow>
                    </TableFooter>
                </Table>
            </CardContent>
        </Card>
    );
}
