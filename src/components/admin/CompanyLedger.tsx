
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Loader2, Download, BookOpen, Building2 } from 'lucide-react';
import type { CompanyInvoice, Voucher } from '@/types';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format } from 'date-fns';

interface CompanyLedgerProps {
  companyId?: string;
  companyName?: string;
}

type Transaction = {
  date: Date;
  details: string;
  debit: number; // Amount we paid to the company
  credit: number; // Amount we received from the company (e.g., invoice value)
};

export default function CompanyLedger({ companyId, companyName }: CompanyLedgerProps) {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    
    const fetchData = useCallback(async () => {
        if (!companyId) return;
        setIsLoading(true);
        try {
            const invoicesQuery = query(collection(db, 'companyInvoices'), where('companyId', '==', companyId), orderBy('date', 'desc'));
            const vouchersQuery = query(collection(db, 'vouchers'), where('companyId', '==', companyId), where('type', '==', 'Company Payment'), orderBy('date', 'desc'));

            const [invoicesSnap, vouchersSnap] = await Promise.all([
                getDocs(invoicesQuery),
                getDocs(vouchersQuery)
            ]);

            const invoiceTransactions: Transaction[] = invoicesSnap.docs.map(d => {
                const invoice = d.data() as CompanyInvoice;
                return {
                    date: new Date(invoice.date),
                    details: `Invoice #${invoice.invoiceNumber}`,
                    debit: 0,
                    credit: invoice.totalAmount,
                };
            });

            const voucherTransactions: Transaction[] = vouchersSnap.docs.map(d => {
                const voucher = d.data() as Voucher;
                return {
                    date: new Date(voucher.date),
                    details: `Payment Voucher #${voucher.voucherId || d.id.substring(0, 6)}`,
                    debit: voucher.amount,
                    credit: 0,
                };
            });
            
            const allTransactions = [...invoiceTransactions, ...voucherTransactions].sort((a, b) => a.date.getTime() - b.date.getTime());
            setTransactions(allTransactions);

        } catch (error) {
            toast({ title: 'Error', description: 'Failed to fetch company ledger.', variant: 'destructive' });
        }
        setIsLoading(false);
    }, [companyId, toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const { totalDebit, totalCredit, balance } = useMemo(() => {
        const totals = transactions.reduce((acc, t) => {
            acc.debit += t.debit;
            acc.credit += t.credit;
            return acc;
        }, { debit: 0, credit: 0 });
        
        return {
            totalDebit: totals.debit,
            totalCredit: totals.credit,
            balance: totals.credit - totals.debit // Balance from our perspective (Payable)
        };
    }, [transactions]);
    
    const handleDownloadPdf = () => {
        const doc = new jsPDF();
        addReportHeader(doc, `Ledger for ${companyName}`);

        (doc as any).autoTable({
            head: [['Date', 'Details', 'Debit (Paid)', 'Credit (Invoiced)', 'Balance (Payable)']],
            body: transactions.map((t, i) => {
                const runningBalance = transactions.slice(0, i + 1).reduce((bal, curr) => bal + curr.credit - curr.debit, 0);
                return [
                    format(t.date, 'dd-MMM-yyyy'),
                    t.details,
                    `Rs. ${t.debit.toFixed(2)}`,
                    `Rs. ${t.credit.toFixed(2)}`,
                    `Rs. ${runningBalance.toFixed(2)}`
                ];
            }),
            startY: 35,
            headStyles: getHeadStyles(),
            foot: [[
                { content: 'Totals', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } },
                `Rs. ${totalDebit.toFixed(2)}`,
                `Rs. ${totalCredit.toFixed(2)}`,
                `Rs. ${balance.toFixed(2)}`
            ]],
            footStyles: { fontStyle: 'bold' },
            theme: 'striped',
            didDrawPage: () => addReportFooter(doc)
        });

        addReportFooter(doc);
        doc.save(`Ledger_${companyName}.pdf`);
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
                    <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={transactions.length === 0}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                </div>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Debit (Paid)</TableHead><TableHead className="text-right">Credit (Invoiced)</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {transactions.length === 0 ? <TableRow><TableCell colSpan={4} className="text-center h-24">No transactions found.</TableCell></TableRow>
                        : transactions.map((t, index) => (
                            <TableRow key={index}>
                                <TableCell>{format(t.date, 'PP')}</TableCell>
                                <TableCell>{t.details}</TableCell>
                                <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                    <TableFooter>
                        <TableRow className="font-bold bg-muted/50">
                            <TableCell colSpan={2} className="text-right">Totals</TableCell>
                            <TableCell className="text-right text-red-600">Rs. {totalDebit.toFixed(2)}</TableCell>
                            <TableCell className="text-right text-green-600">Rs. {totalCredit.toFixed(2)}</TableCell>
                        </TableRow>
                        <TableRow className="font-bold text-lg">
                            <TableCell colSpan={3} className="text-right">Current Balance (Payable)</TableCell>
                            <TableCell className="text-right">Rs. {balance.toFixed(2)}</TableCell>
                        </TableRow>
                    </TableFooter>
                </Table>
            </CardContent>
        </Card>
    );
}
