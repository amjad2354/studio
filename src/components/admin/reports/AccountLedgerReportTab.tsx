

"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Loader2, Download, Wallet, Info } from 'lucide-react';
import type { LedgerEntry, Voucher, ReceiverAccount } from '@/types';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import type { DateRange } from "react-day-picker";
import { Label } from '@/components/ui/label';

interface AccountLedgerReportTabProps {
  dateRange?: DateRange;
  preselectedAccountId?: string;
}

type AccountTransaction = {
  date: Date;
  details: string;
  debit: number;
  credit: number;
  type: 'Voucher' | 'SD Payment';
};

export default function AccountLedgerReportTab({ dateRange, preselectedAccountId }: AccountLedgerReportTabProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [accounts, setAccounts] = useState<ReceiverAccount[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(preselectedAccountId || '');
  
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [accountsSnap, vouchersSnap, ledgerEntriesSnap] = await Promise.all([
        getDocs(collection(db, 'receiverAccounts')),
        getDocs(collection(db, 'vouchers')),
        getDocs(collection(db, 'ledgerEntries'))
      ]);
      setAccounts(accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as ReceiverAccount)));
      setVouchers(vouchersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Voucher)));
      setLedgerEntries(ledgerEntriesSnap.docs.map(d => ({ id: d.id, ...d.data() } as LedgerEntry)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch account data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);
  
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const { transactions, openingBalance, closingBalance } = useMemo(() => {
    if (!selectedAccountId) return { transactions: [], openingBalance: 0, closingBalance: 0 };
    
    const allTransactions: AccountTransaction[] = [
        ...vouchers
            .filter(v => (v.paidFromAccountId === selectedAccountId) || (v.type === 'Internal Loan' && v.loanDirection === 'Loan Received by KM' && v.receivingKmAccount === selectedAccountId))
            .map(v => {
                const isDebit = v.paidFromAccountId === selectedAccountId;
                return {
                    date: new Date(v.date),
                    details: v.details || `Voucher: ${v.type} - ${v.companyName || v.employeeName || v.purpose || v.lenderName}`,
                    debit: isDebit ? v.amount : 0,
                    credit: !isDebit ? v.amount : 0,
                    type: 'Voucher' as const,
                };
            }),
        ...ledgerEntries.filter(e => e.receiverAccount === selectedAccountId && e.type === 'Amount Received').map(e => ({
            date: new Date(e.date),
            details: e.notes || `Payment from ${e.sdName}`,
            debit: 0,
            credit: e.amount,
            type: 'SD Payment' as const,
        }))
    ];

    allTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());
    
    const openingBal = allTransactions
      .filter(t => dateRange?.from ? t.date < startOfDay(dateRange.from) : false)
      .reduce((balance, t) => balance - t.debit + t.credit, 0);
      
    const transactionsInPeriod = allTransactions.filter(t => 
        dateRange?.from && dateRange?.to ? isWithinInterval(t.date, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true
    );
    
    const closingBal = transactionsInPeriod.reduce((balance, t) => balance - t.debit + t.credit, openingBal);

    return { 
      transactions: transactionsInPeriod, 
      openingBalance: openingBal,
      closingBalance: closingBal
    };
  }, [selectedAccountId, vouchers, ledgerEntries, dateRange]);

  let runningBalance = openingBalance;
  
  const handleDownloadPdf = async () => {
    if (!selectedAccountId) return;
    const doc = new jsPDF();
    await addHeaderWithLogo(doc, `Account Ledger for ${selectedAccountId}`, dateRange);

    let balance = openingBalance;
    const body = transactions.map(t => {
        balance = balance - t.debit + t.credit;
        return [
            format(t.date, 'dd-MMM-yyyy'),
            t.details,
            t.debit > 0 ? t.debit.toFixed(2) : '-',
            t.credit > 0 ? t.credit.toFixed(2) : '-',
            balance.toFixed(2)
        ];
    });

    (doc as any).autoTable({
        head: [['Date', 'Details', 'Debit (Rs.)', 'Credit (Rs.)', 'Balance (Rs.)']],
        body: [
            [{ content: 'Opening Balance', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' }}, { content: openingBalance.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' }}],
            ...body
        ],
        foot: [[
            { content: 'Closing Balance', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } }, 
            { content: closingBalance.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' }}
        ]],
        startY: 45,
        headStyles: getHeadStyles(),
        theme: 'striped',
        didDrawPage: () => addReportFooter(doc)
    });

    addReportFooter(doc);
    doc.save(`Account_Ledger_${selectedAccountId}.pdf`);
  };


  if (isLoading) {
    return <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
  }
  
  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-xl font-headline flex items-center"><Wallet className="mr-2 h-5 w-5 text-primary" /> Account Ledger</CardTitle>
              <CardDescription>View a detailed transaction history for any bank or mobile account.</CardDescription>
            </div>
            <Button onClick={handleDownloadPdf} size="sm" variant="outline" disabled={!selectedAccountId || transactions.length === 0}><Download className="mr-2 h-4 w-4"/> Download PDF</Button>
        </div>
        <div className="pt-4 max-w-sm">
            <Label>Select Account</Label>
             <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
                <SelectTrigger><Wallet className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue placeholder="Choose an account..."/></SelectTrigger>
                <SelectContent>
                    {accounts.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.id} (Balance: Rs. {acc.balance.toFixed(2)})</SelectItem>)}
                </SelectContent>
             </Select>
        </div>
      </CardHeader>
      <CardContent>
        {!selectedAccountId ? (
            <div className="text-center py-10 text-muted-foreground"><Info className="mx-auto h-10 w-10 mb-2"/>Please select an account to view its ledger.</div>
        ) : (
            <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
                <TableBody>
                    <TableRow className="font-semibold bg-muted/50"><TableCell colSpan={4} className="text-right">Opening Balance</TableCell><TableCell className="text-right">Rs. {openingBalance.toFixed(2)}</TableCell></TableRow>
                    {transactions.length === 0 ? <TableRow><TableCell colSpan={5} className="text-center h-24">No transactions for this period.</TableCell></TableRow>
                    : transactions.map((t, index) => {
                        runningBalance = runningBalance - t.debit + t.credit;
                        return (
                            <TableRow key={index}>
                                <TableCell>{format(t.date, 'dd-MMM-yyyy')}</TableCell>
                                <TableCell>{t.details}</TableCell>
                                <TableCell className="text-right text-red-600">{t.debit > 0 ? `Rs. ${t.debit.toFixed(2)}` : '-'}</TableCell>
                                <TableCell className="text-right text-green-600">{t.credit > 0 ? `Rs. ${t.credit.toFixed(2)}` : '-'}</TableCell>
                                <TableCell className="text-right font-medium">Rs. {runningBalance.toFixed(2)}</TableCell>
                            </TableRow>
                        )
                    })}
                </TableBody>
                <TableFooter>
                    <TableRow className="font-semibold bg-muted/50">
                        <TableCell colSpan={4} className="text-right">Closing Balance</TableCell>
                        <TableCell className="text-right">Rs. {closingBalance.toFixed(2)}</TableCell>
                    </TableRow>
                </TableFooter>
            </Table>
        )}
      </CardContent>
    </Card>
  )
}
