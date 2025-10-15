
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Download, Building2 } from 'lucide-react';
import type { Order, CompanyReturn, Product, Company } from '@/types';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { startOfMonth, endOfMonth, isWithinInterval, startOfDay, endOfDay, format } from 'date-fns';
import type { DateRange } from "react-day-picker";
import UnifiedDateFilter from '@/components/shared/UnifiedDateFilter';
import { Button } from '@/components/ui/button';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function ReturnsReportView() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(true);
    const [allProducts, setAllProducts] = useState<Product[]>([]);
    const [allCompanies, setAllCompanies] = useState<Company[]>([]);
    const [allOrders, setAllOrders] = useState<Order[]>([]);
    const [allCompanyReturns, setAllCompanyReturns] = useState<CompanyReturn[]>([]);
    
    const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    
    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [productsSnap, companiesSnap, ordersSnap, companyReturnsSnap] = await Promise.all([
                getDocs(collection(db, 'products')),
                getDocs(collection(db, 'companies')),
                getDocs(query(collection(db, 'orders'), where('returnedItems', '!=', []))),
                getDocs(collection(db, 'companyReturns'))
            ]);
            setAllProducts(productsSnap.docs.map(d => ({id: d.id, ...d.data()}) as Product));
            setAllCompanies(companiesSnap.docs.map(c => ({id: c.id, ...c.data()}) as Company));
            setAllOrders(ordersSnap.docs.map(o => ({id: o.id, ...o.data()}) as Order));
            setAllCompanyReturns(companyReturnsSnap.docs.map(cr => ({id: cr.id, ...cr.data()}) as CompanyReturn));
        } catch (error) {
            toast({ title: "Error", description: 'Failed to fetch report data.', variant: 'destructive' });
        }
        setIsLoading(false);
    }, [toast]);
    
    useEffect(() => {
        fetchData();
    }, [fetchData]);
    
    const sdReturns = useMemo(() => {
        return allOrders
            .filter(o => dateRange?.from ? isWithinInterval(new Date(o.date), {start: startOfDay(dateRange.from), end: endOfDay(dateRange.to || dateRange.from)}) : true)
            .flatMap(o => (o.returnedItems || []).map(ri => ({
                orderId: o.orderId,
                sdName: o.sdName,
                date: o.date,
                ...ri
            })))
            .filter(item => {
                if(selectedCompanyId === 'all') return true;
                const product = allProducts.find(p => p.id === item.productId);
                return product?.companyId === selectedCompanyId;
            });
    }, [allOrders, dateRange, selectedCompanyId, allProducts]);

    const companyReturns = useMemo(() => {
        return allCompanyReturns
            .filter(cr => dateRange?.from ? isWithinInterval(new Date(cr.date), {start: startOfDay(dateRange.from), end: endOfDay(dateRange.to || dateRange.from)}) : true)
            .filter(cr => selectedCompanyId === 'all' || cr.companyId === selectedCompanyId);
    }, [allCompanyReturns, dateRange, selectedCompanyId]);
    
    const handleDownloadPdf = (type: 'sd' | 'company') => {
        const doc = new jsPDF();
        const title = type === 'sd' ? 'Returns from SDs Report' : 'Returns to Companies Report';
        addHeaderWithLogo(doc, title, dateRange);

        if (type === 'sd') {
            (doc as any).autoTable({
                head: [['Date', 'Order ID', 'SD Name', 'Product', 'Qty', 'Stock Type', 'Value (Rs.)']],
                body: sdReturns.map(r => [
                    format(new Date(r.date), 'PP'),
                    r.orderId,
                    r.sdName,
                    allProducts.find(p => p.id === r.productId)?.name || r.productId,
                    r.returnedQuantity,
                    r.stockType,
                    (r.returnedQuantity * r.unitPrice).toFixed(2)
                ]),
                startY: 45,
                headStyles: getHeadStyles(),
                didDrawPage: () => addReportFooter(doc),
            });
        } else {
             (doc as any).autoTable({
                head: [['Date', 'Return ID', 'Company', 'Product', 'Qty (Boxes)', 'Stock Type', 'Value (Rs.)']],
                body: companyReturns.flatMap(cr => cr.items.map(item => [
                    format(new Date(cr.date), 'PP'),
                    cr.returnId,
                    cr.companyName,
                    item.productName,
                    item.boxQuantity,
                    item.stockType,
                    (item.boxQuantity * (allProducts.find(p=>p.id===item.productId)?.purchasePrice || 0)).toFixed(2)
                ])),
                startY: 45,
                headStyles: getHeadStyles(),
                didDrawPage: () => addReportFooter(doc),
            });
        }

        addReportFooter(doc);
        doc.save(`Returns_Report_${type}.pdf`);
    };

    if (isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /></div>;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Returns Report</CardTitle>
                <CardDescription>Detailed view of all product returns.</CardDescription>
                <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Filter by Company</Label>
                        <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                            <SelectTrigger><Building2 className="mr-2 h-4 w-4" /><SelectValue placeholder="All Companies"/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Companies</SelectItem>
                                {allCompanies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
                </div>
            </CardHeader>
            <CardContent>
                <Tabs defaultValue="from_sd">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="from_sd">Returns from SDs</TabsTrigger>
                        <TabsTrigger value="to_company">Returns to Companies</TabsTrigger>
                    </TabsList>
                    <TabsContent value="from_sd" className="mt-4">
                        <Button onClick={() => handleDownloadPdf('sd')} variant="outline" size="sm" className="mb-4"><Download className="mr-2 h-4 w-4"/>Download PDF</Button>
                        <Table>
                            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Order ID</TableHead><TableHead>SD Name</TableHead><TableHead>Product</TableHead><TableHead>Qty</TableHead><TableHead>Stock Type</TableHead><TableHead className="text-right">Value</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {sdReturns.length === 0 ? <TableRow><TableCell colSpan={7} className="h-24 text-center">No returns from SDs in this period.</TableCell></TableRow>
                                : sdReturns.map((r, i) => (
                                    <TableRow key={i}><TableCell>{format(new Date(r.date), 'PP')}</TableCell><TableCell>{r.orderId}</TableCell><TableCell>{r.sdName}</TableCell><TableCell>{allProducts.find(p=>p.id === r.productId)?.name}</TableCell><TableCell>{r.returnedQuantity}</TableCell><TableCell>{r.stockType}</TableCell><TableCell className="text-right">Rs. {(r.returnedQuantity * r.unitPrice).toFixed(2)}</TableCell></TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TabsContent>
                    <TabsContent value="to_company" className="mt-4">
                        <Button onClick={() => handleDownloadPdf('company')} variant="outline" size="sm" className="mb-4"><Download className="mr-2 h-4 w-4"/>Download PDF</Button>
                        <Table>
                           <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Return ID</TableHead><TableHead>Company</TableHead><TableHead>Product</TableHead><TableHead>Qty (Boxes)</TableHead><TableHead>Stock Type</TableHead><TableHead className="text-right">Value</TableHead></TableRow></TableHeader>
                            <TableBody>
                                 {companyReturns.length === 0 ? <TableRow><TableCell colSpan={7} className="h-24 text-center">No returns to companies in this period.</TableCell></TableRow>
                                : companyReturns.flatMap(cr => cr.items.map((item, i) => (
                                    <TableRow key={`${cr.id}-${i}`}><TableCell>{format(new Date(cr.date), 'PP')}</TableCell><TableCell>{cr.returnId}</TableCell><TableCell>{cr.companyName}</TableCell><TableCell>{item.productName}</TableCell><TableCell>{item.boxQuantity}</TableCell><TableCell>{item.stockType}</TableCell><TableCell className="text-right">Rs. {(item.boxQuantity * (allProducts.find(p=>p.id===item.productId)?.purchasePrice || 0)).toFixed(2)}</TableCell></TableRow>
                                )))}
                            </TableBody>
                        </Table>
                    </TabsContent>
                </Tabs>
            </CardContent>
        </Card>
    );
}
