
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Loader2, Download, BookOpen } from 'lucide-react';
import type { CompanyInvoice, Voucher } from '@/types';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format } from 'date-fns';
import { AppLogo } from '../shared/AppLogo';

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

export default function CompanyLedger({ companyId, companyName }: CompanyLedgerProps) {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
    
    const fetchData = useCallback(async () => {
        if (!companyId) return;
        setIsLoading(true);
        try {
            const invoicesQuery = query(collection(db, 'companyInvoices'), where('companyId', '==', companyId));
            const vouchersQuery = query(collection(db, 'vouchers'), where('companyId', '==', companyId), where('type', '==', 'Company Payment'));

            const [invoicesSnap, vouchersSnap] = await Promise.all([
                getDocs(invoicesQuery),
                getDocs(vouchersQuery)
            ]);

            const allTransactionsRaw = [];

            invoicesSnap.forEach(d => {
                const invoice = d.data() as CompanyInvoice;
                allTransactionsRaw.push({
                    date: new Date(invoice.date),
                    docNum: invoice.invoiceNumber?.slice(-5) || d.id.slice(-5),
                    description: `Invoice #${invoice.invoiceNumber}`,
                    debit: 0,
                    credit: invoice.totalAmount,
                });
            });

            vouchersSnap.forEach(d => {
                const voucher = d.data() as Voucher;
                allTransactionsRaw.push({
                    date: new Date(voucher.date),
                    docNum: voucher.voucherId?.slice(-5) || d.id.substring(0, 6),
                    description: `Payment Voucher #${voucher.voucherId || d.id.substring(0, 6)}`,
                    debit: voucher.amount,
                    credit: 0,
                });
            });
            
            allTransactionsRaw.sort((a, b) => a.date.getTime() - b.date.getTime());

            let runningBalance = 0; // Opening balance starts at 0 for now
            const transactionsWithBalance = allTransactionsRaw.map(t => {
                runningBalance = runningBalance + t.credit - t.debit;
                return { 
                    docDate: t.date,
                    docNum: t.docNum,
                    description: t.description,
                    debit: t.debit,
                    credit: t.credit,
                    balance: runningBalance 
                };
            });
            setTransactions(transactionsWithBalance);

        } catch (error) {
            console.error("Failed to fetch company ledger", error);
            toast({ title: 'Error', description: 'Failed to fetch company ledger.', variant: 'destructive' });
        }
        setIsLoading(false);
    }, [companyId, toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const { totalDebit, totalCredit, closingBalance } = useMemo(() => {
        const totals = transactions.reduce((acc, t) => {
            acc.debit += t.debit;
            acc.credit += t.credit;
            return acc;
        }, { debit: 0, credit: 0 });
        
        return {
            totalDebit: totals.debit,
            totalCredit: totals.credit,
            closingBalance: transactions.length > 0 ? transactions[transactions.length - 1].balance : 0
        };
    }, [transactions]);
    
    const handleDownloadPdf = () => {
        if (!companyName) return;
        const doc = new jsPDF();
    
        // Header
        doc.setFontSize(22);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(41, 128, 185); // A nice blue color
        doc.text('KM Company Pvt Ltd-Rwp/ISB-Sole', 105, 15, { align: 'center' });
    
        // Logo Circle
        doc.setFillColor(41, 128, 185);
        doc.circle(187.5, 15.5, 7.5, 'F');
        
        // Logo Text
        doc.setFontSize(16);
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.text('KM', 187.5, 16.5, { align: 'center' });

        // Sub-Header
        let yPos = 35;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(`Company Ledger: ${companyName}`, 14, yPos);
        doc.text(`Date: ${format(new Date(), 'dd-MMMM-yyyy')}`, 200, yPos, { align: 'right' });
        yPos += 15;

        // Table Data
        const body = [
            // Manually add opening balance row to the body
            [{ content: 'Opening Balance', colSpan: 5, styles: { halign: 'right', fontStyle: 'bold' } }, { content: 'Rs. 0.00', styles: { fontStyle: 'bold', halign: 'right' } }],
            // Map through transactions for the rest of the body
            ...transactions.map(t => [
                format(t.docDate, 'dd-MMM-yyyy'),
                t.docNum,
                t.description,
                t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-',
                t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-',
                `Rs. ${t.balance.toFixed(2)}`
            ])
        ];

        const totalRow = [
            { content: 'Totals', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: `Rs. ${totalDebit.toFixed(2)}`, styles: { fontStyle: 'bold', halign: 'right' } },
            { content: `Rs. ${totalCredit.toFixed(2)}`, styles: { fontStyle: 'bold', halign: 'right' } },
            '' // Empty cell for balance column
        ];

        const closingRow = [
            { content: 'Closing Balance', colSpan: 5, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: `Rs. ${closingBalance.toFixed(2)}`, styles: { fontStyle: 'bold', halign: 'right' } }
        ];

        (doc as any).autoTable({
            head: [['Document Date', 'Doc Num', 'Description', 'Debit (Paid)', 'Credit (Invoiced)', 'Balance (Payable)']],
            body: body,
            foot: [totalRow, closingRow], // Use the foot option for summary rows
            startY: yPos,
            headStyles: getHeadStyles(),
            footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0], halign: 'right' },
            theme: 'striped',
            didDrawPage: (data: any) => addReportFooter(doc, data.cursor.y + 15),
            columnStyles: {
                3: { halign: 'right' },
                4: { halign: 'right' },
                5: { halign: 'right' },
            }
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
                    <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={transactions.length === 0}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
                </div>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Document Date</TableHead>
                            <TableHead>Doc Num</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="text-right">Debit (Paid)</TableHead>
                            <TableHead className="text-right">Credit (Invoiced)</TableHead>
                            <TableHead className="text-right">Balance (Payable)</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow className="font-bold bg-muted/20">
                            <TableCell colSpan={5} className="text-right">Opening Balance</TableCell>
                            <TableCell className="text-right">Rs. 0.00</TableCell>
                        </TableRow>
                        {transactions.length === 0 ? (
                            <TableRow><TableCell colSpan={6} className="text-center h-24">No transactions found.</TableCell></TableRow>
                        ) : (
                            transactions.map((t, index) => (
                                <TableRow key={index}>
                                    <TableCell>{format(t.docDate, 'PP')}</TableCell>
                                    <TableCell>{t.docNum}</TableCell>
                                    <TableCell>{t.description}</TableCell>
                                    <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                    <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs. {t.balance.toFixed(2)}</TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                    <TableFooter>
                        <TableRow className="font-bold bg-muted/50">
                            <TableCell colSpan={3} className="text-right">Totals</TableCell>
                            <TableCell className="text-right text-red-600">Rs. {totalDebit.toFixed(2)}</TableCell>
                            <TableCell className="text-right text-green-600">Rs. {totalCredit.toFixed(2)}</TableCell>
                            <TableCell></TableCell>
                        </TableRow>
                        <TableRow className="font-bold text-lg bg-muted">
                            <TableCell colSpan={5} className="text-right">Closing Balance</TableCell>
                            <TableCell className="text-right">Rs. {closingBalance.toFixed(2)}</TableCell>
                        </TableRow>
                    </TableFooter>
                </Table>
            </CardContent>
        </Card>
    );
}


    