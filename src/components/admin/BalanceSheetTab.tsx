
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Loader2, Download, BookOpen } from 'lucide-react';
import type { Voucher, LedgerEntry } from '@/types';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportFooter, addReportHeader, getHeadStyles } from '@/lib/pdfUtils';
import { format, startOfMonth, endOfMonth, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from "react-day-picker";
import { Button } from '../ui/button';

type Transaction = {
  date: Date;
  description: string;
  debit: number;
  credit: number;
  account: string;
};

export default function BalanceSheetTab() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const vouchersQuery = query(collection(db, 'vouchers'), orderBy('date', 'desc'));
      const ledgerEntriesQuery = query(collection(db, 'ledgerEntries'), where('type', '==', 'Amount Received'), orderBy('date', 'desc'));
      
      const [vouchersSnap, ledgerEntriesSnap] = await Promise.all([
        getDocs(vouchersQuery),
        getDocs(ledgerEntriesQuery),
      ]);

      const debits: Transaction[] = vouchersSnap.docs.map(d => {
        const voucher = d.data() as Voucher;
        return {
          date: new Date(voucher.date),
          description: `Voucher: ${voucher.type} - ${voucher.payeeName || voucher.companyName || voucher.employeeName || voucher.purpose || voucher.assetName || 'N/A'}`,
          debit: voucher.amount,
          credit: 0,
          account: voucher.paidFromAccountName || 'N/A'
        };
      });

      const credits: Transaction[] = ledgerEntriesSnap.docs.map(d => {
        const entry = d.data() as LedgerEntry;
        return {
          date: new Date(entry.date),
          description: `Payment from ${entry.sdName}`,
          debit: 0,
          credit: entry.amount,
          account: entry.receiverAccount || 'N/A'
        };
      });
      
      const all = [...debits, ...credits].sort((a, b) => a.date.getTime() - b.date.getTime());
      setAllTransactions(all);

    } catch (error) {
      console.error("Failed to fetch balance sheet data", error);
      toast({ title: 'Error', description: 'Failed to fetch balance sheet data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const { transactionsInPeriod, totalDebit, totalCredit } = useMemo(() => {
    const filtered = allTransactions.filter(t => 
      dateRange?.from ? isWithinInterval(t.date, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to || dateRange.from) }) : true
    );

    const totals = filtered.reduce((acc, t) => {
        acc.debit += t.debit;
        acc.credit += t.credit;
        return acc;
    }, {debit: 0, credit: 0});

    return { transactionsInPeriod: filtered, totalDebit: totals.debit, totalCredit: totals.credit };
  }, [allTransactions, dateRange]);
  
  const handleDownloadPdf = () => {
     const doc = new jsPDF();
     addReportHeader(doc, 'Company Balance Sheet', dateRange);

     (doc as any).autoTable({
        head: [['Date', 'Description', 'Account', 'Debit (Rs.)', 'Credit (Rs.)']],
        body: transactionsInPeriod.map(t => [
            format(t.date, 'PP'),
            t.description,
            t.account,
            t.debit > 0 ? t.debit.toFixed(2) : '-',
            t.credit > 0 ? t.credit.toFixed(2) : '-',
        ]),
        foot: [[
            { content: 'Total for Period', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: `Rs. ${totalDebit.toFixed(2)}`, styles: { fontStyle: 'bold' } },
            { content: `Rs. ${totalCredit.toFixed(2)}`, styles: { fontStyle: 'bold' } },
        ]],
        startY: 45,
        headStyles: getHeadStyles(),
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] },
     });
     
     addReportFooter(doc);
     doc.save('Balance_Sheet.pdf');
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-start">
            <div>
                <CardTitle className="text-xl font-headline flex items-center"><BookOpen className="mr-2 h-5 w-5 text-primary" /> Company Balance Sheet</CardTitle>
                <CardDescription>A complete log of all payments made (debits) and received (credits) by the company.</CardDescription>
            </div>
            <Button onClick={handleDownloadPdf} variant="outline" size="sm" disabled={transactionsInPeriod.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
        </div>
        <div className="pt-4">
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
            <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
                {transactionsInPeriod.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-24 text-center">No transactions found for this period.</TableCell></TableRow>
                ) : (
                    transactionsInPeriod.map((t, index) => (
                        <TableRow key={index}>
                            <TableCell>{format(t.date, 'PP')}</TableCell>
                            <TableCell>{t.description}</TableCell>
                            <TableCell>{t.account}</TableCell>
                            <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                            <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                        </TableRow>
                    ))
                )}
            </TableBody>
            <TableFooter>
                <TableRow className="font-bold text-base bg-muted">
                    <TableCell colSpan={3} className="text-right">Total for Period</TableCell>
                    <TableCell className="text-right text-red-600">Rs. {totalDebit.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-green-600">Rs. {totalCredit.toFixed(2)}</TableCell>
                </TableRow>
            </TableFooter>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
