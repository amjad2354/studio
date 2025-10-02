
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, BarChart, Download, FileText, AlertCircle, Info, Printer, Building2 } from 'lucide-react';
import type { Order, Product, Company } from '@/types';
import { collection, getDocs, query, where, documentId } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { startOfMonth, endOfMonth, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import type { DateRange } from "react-day-picker";
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import OrderBillView from '../shared/OrderBillView';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '../ui/label';


interface SummaryData {
    totalSold: { cartons: number; boxes: number; };
    companyWiseNetSale: { name: string; netSale: number; }[];
    productWiseNetSale: { name: string; netSale: number; boxesSold: number; }[];
    totalGst: { gst18: number; further4: number; total: number; };
    totalDistPriceExclGst: number;
    totalAdvanceTax: { filer: number; nonFiler: number; total: number; };
    taxExemptedOrders: Order[];
    totalTradeOfferAmount: number;
    tsNonTsSale: { ts: number; nonTs: number; };
    profitSummary: { productWise: { name: string; profit: number; }[]; orderWise: { id: string; profit: number; }[]; totalProfit: number; };
}

export default function SalesSummary() {
    const { toast } = useToast();
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    const [summaryData, setSummaryData] = useState<SummaryData | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [allProducts, setAllProducts] = useState<Product[]>([]);
    const [allCompanies, setAllCompanies] = useState<Company[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
    
    const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
    const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

    const calculateSummary = useCallback(async (orders: Order[], products: Product[], companies: Company[]) => {
        if (orders.length === 0) {
            setSummaryData({
                totalSold: { cartons: 0, boxes: 0 },
                companyWiseNetSale: [], productWiseNetSale: [],
                totalGst: { gst18: 0, further4: 0, total: 0 },
                totalDistPriceExclGst: 0,
                totalAdvanceTax: { filer: 0, nonFiler: 0, total: 0 },
                taxExemptedOrders: [], totalTradeOfferAmount: 0,
                tsNonTsSale: { ts: 0, nonTs: 0 },
                profitSummary: { productWise: [], orderWise: [], totalProfit: 0 }
            });
            return;
        }

        const productMap = new Map(products.map(p => [p.id, p]));
        let totalSoldCartons = 0, totalSoldBoxes = 0;
        const companySales: Record<string, number> = {};
        const productSales: Record<string, { netSale: number; boxesSold: number; profit: number; }> = {};
        let totalGst18 = 0, totalGst4 = 0, totalDistPrice = 0;
        let totalFilerTax = 0, totalNonFilerTax = 0;
        const taxExemptedOrders: Order[] = [];
        let totalTradeOffer = 0;
        let tsSale = 0, nonTsSale = 0;
        const orderProfits: { id: string, profit: number }[] = [];
        let totalProfit = 0;

        for (const order of orders) {
            let orderProfit = 0;
            if (order.taxStatus === 'exempted') taxExemptedOrders.push(order);

            for (const item of order.items) {
                const product = productMap.get(item.productId);
                if (!product) continue;

                totalSoldCartons += Number(item.cartonQuantity) || 0;
                totalSoldBoxes += Number(item.totalBoxes) || 0;
                
                const companyId = product.companyId;
                companySales[companyId] = (companySales[companyId] || 0) + item.netAmount;
                
                if (!productSales[product.id]) productSales[product.id] = { netSale: 0, boxesSold: 0, profit: 0 };
                productSales[product.id].netSale += item.netAmount;
                productSales[product.id].boxesSold += Number(item.totalBoxes) || 0;
                
                const purchasePriceForItems = (product.purchasePrice || 0) * (Number(item.totalBoxes) || 0);
                const itemProfit = item.netAmount - purchasePriceForItems;
                productSales[product.id].profit += itemProfit;
                orderProfit += itemProfit;
                
                totalGst18 += item.gst18 || 0;
                totalGst4 += item.furtherTax4 || 0;
                totalDistPrice += item.distPriceExclGst || 0;
                
                if (order.taxStatus === 'filer') totalFilerTax += item.advanceTax || 0;
                if (order.taxStatus === 'non-filer') totalNonFilerTax += item.advanceTax || 0;
                
                // Correct Trade Offer Calculation
                let itemTradeOffer = 0;
                const salePricePerBox = (product.purchasePrice || 0) + ((product.purchasePrice || 0) * (product.salePricePercentage / 100));
                const tradeOfferInputValue = Number(item.tradeOfferValue) || 0;

                if (item.tradeOfferType === 'fixed') {
                    itemTradeOffer = tradeOfferInputValue * item.totalBoxes;
                } else if (item.tradeOfferType === 'percentage') {
                    const basisPrice = item.tradeOfferBasis === 'TP' ? product.tradePrice : salePricePerBox;
                    itemTradeOffer = (basisPrice * (tradeOfferInputValue / 100)) * item.totalBoxes;
                }
                itemTradeOffer += Number(item.tradeOfferFixed) || 0;

                totalTradeOffer += itemTradeOffer;
                
                if (product.productType === 'TS') tsSale += item.netAmount;
                else nonTsSale += item.netAmount;
            }
            orderProfits.push({ id: order.orderId || order.id, profit: orderProfit });
            totalProfit += orderProfit;
        }

        const companyMap = new Map(companies.map(c => [c.id, c.name]));

        setSummaryData({
            totalSold: { cartons: Math.floor(totalSoldCartons), boxes: Math.floor(totalSoldBoxes) },
            companyWiseNetSale: Object.entries(companySales).map(([id, sale]) => ({ name: companyMap.get(id) || 'Unknown', netSale: sale })),
            productWiseNetSale: Object.entries(productSales).map(([id, data]) => ({ name: productMap.get(id)?.name || 'Unknown', netSale: data.netSale, boxesSold: data.boxesSold })),
            totalGst: { gst18: totalGst18, further4: totalGst4, total: totalGst18 + totalGst4 },
            totalDistPriceExclGst: totalDistPrice,
            totalAdvanceTax: { filer: totalFilerTax, nonFiler: totalNonFilerTax, total: totalFilerTax + totalNonFilerTax },
            taxExemptedOrders,
            totalTradeOfferAmount: totalTradeOffer,
            tsNonTsSale: { ts: tsSale, nonTs: nonTsSale },
            profitSummary: {
                productWise: Object.entries(productSales).map(([id, data]) => ({ name: productMap.get(id)?.name || 'Unknown', profit: data.profit })),
                orderWise: orderProfits,
                totalProfit
            }
        });
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            if (!dateRange?.from) {
                setError("Please select a valid date range.");
                return;
            }
            setIsLoading(true);
            setError(null);
            setSummaryData(null);

            try {
                const startDate = startOfDay(dateRange.from);
                const endDate = endOfDay(dateRange.to || dateRange.from);

                const q = query(collection(db, 'orders'),
                    where('date', '>=', startDate.toISOString()),
                    where('date', '<=', endDate.toISOString())
                );
                const ordersSnapshot = await getDocs(q);
                let orders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));

                const productsSnapshot = await getDocs(collection(db, 'products'));
                const products = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
                setAllProducts(products);
                
                const companiesSnapshot = await getDocs(collection(db, 'companies'));
                const companies = companiesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company));
                setAllCompanies(companies);

                if (selectedCompanyId !== 'all') {
                    const companyProductIds = new Set(products.filter(p => p.companyId === selectedCompanyId).map(p => p.id));
                    orders = orders.filter(order => order.items.some(item => companyProductIds.has(item.productId)));
                }

                if (orders.length === 0) {
                    await calculateSummary([], [], []);
                    setIsLoading(false);
                    return;
                }
                
                await calculateSummary(orders, products, companies);
            } catch (err) {
                console.error("Error fetching sales summary data:", err);
                setError("Could not fetch sales summary data. Please try again.");
                toast({ title: "Error", description: "Failed to fetch sales summary data.", variant: "destructive" });
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, [dateRange, toast, calculateSummary, selectedCompanyId]);
    
    const colorClasses: Record<string, string> = {
        purple: 'bg-purple-50 dark:bg-purple-900/10 border-purple-100 dark:border-purple-900/20',
        blue: 'bg-blue-50 dark:bg-blue-900/10 border-blue-100 dark:border-blue-900/20',
        teal: 'bg-teal-50 dark:bg-teal-900/10 border-teal-100 dark:border-teal-900/20',
        green: 'bg-green-50 dark:bg-green-900/10 border-green-100 dark:border-green-900/20',
        orange: 'bg-orange-50 dark:bg-orange-900/10 border-orange-100 dark:border-orange-900/20',
        indigo: 'bg-indigo-50 dark:bg-indigo-900/10 border-indigo-100 dark:border-indigo-900/20',
        red: 'bg-red-50 dark:bg-red-900/10 border-red-100 dark:border-red-900/20',
        cyan: 'bg-cyan-50 dark:bg-cyan-900/10 border-cyan-100 dark:border-cyan-900/20',
        pink: 'bg-pink-50 dark:bg-pink-900/10 border-pink-100 dark:border-pink-900/20',
        lime: 'bg-lime-50 dark:bg-lime-900/10 border-lime-100 dark:border-lime-900/20',
    };

    const handleDownloadPdf = (section: 'all' | 'company' | 'product' | 'exempted' | 'profit') => {
        if (!summaryData) return;
        const doc = new jsPDF();
        
        const addSummaryData = (yPos: number) => {
            doc.setFontSize(10);
            const summaryLines = [
                `Total Sold: ${summaryData.totalSold.cartons} Cartons, ${summaryData.totalSold.boxes} Boxes`,
                `Total GST Collected: Rs. ${summaryData.totalGst.total.toFixed(2)}`,
                `Total Advance Tax: Rs. ${summaryData.totalAdvanceTax.total.toFixed(2)}`,
                `Total Profit: Rs. ${summaryData.profitSummary.totalProfit.toFixed(2)}`,
            ];
            doc.text(summaryLines, 14, yPos, { lineHeightFactor: 1.5 });
            return yPos + (summaryLines.length * 7);
        };
        
        let finalY = 40;
        let reportTitle = '';

        switch(section) {
            case 'all': reportTitle = 'Overall Sales Summary'; break;
            case 'company': reportTitle = 'Company Wise Net Sale'; break;
            case 'product': reportTitle = 'Product Wise Net Sale'; break;
            case 'profit': reportTitle = 'Product Wise Profit'; break;
            case 'exempted': reportTitle = 'Tax Exempted Orders'; break;
        }
        
        addReportHeader(doc, reportTitle, dateRange);

        if (section === 'all') {
            finalY = addSummaryData(50);
        }

        if (section === 'all' || section === 'company') {
            (doc as any).autoTable({
                head: [['Company Name', 'Net Sale (Rs.)']],
                body: summaryData.companyWiseNetSale.map(c => [c.name, c.netSale.toFixed(2)]),
                startY: finalY + 5,
                headStyles: getHeadStyles(),
                columnStyles: { 0: { cellWidth: 'auto' } }
            });
            finalY = (doc as any).lastAutoTable.finalY;
        }

        if (section === 'all' || section === 'product') {
            (doc as any).autoTable({
                head: [['Product Name', 'Boxes Sold', 'Net Sale (Rs.)']],
                body: summaryData.productWiseNetSale.map(p => [p.name, p.boxesSold, p.netSale.toFixed(2)]),
                startY: finalY + 10,
                headStyles: getHeadStyles(),
            });
            finalY = (doc as any).lastAutoTable.finalY;
        }

        if (section === 'all' || section === 'profit') {
            (doc as any).autoTable({
                head: [['Product Name', 'Profit (Rs.)']],
                body: summaryData.profitSummary.productWise.map(p => [p.name, p.profit.toFixed(2)]),
                startY: finalY + 10,
                headStyles: getHeadStyles(),
            });
             finalY = (doc as any).lastAutoTable.finalY;
        }

        if (section === 'all' || section === 'exempted') {
            (doc as any).autoTable({
                head: [['Order ID', 'SD Name', 'Total Amount (Rs.)']],
                body: summaryData.taxExemptedOrders.map(o => [o.orderId, o.sdName, o.totalAmount.toFixed(2)]),
                startY: finalY + 10,
                headStyles: getHeadStyles(),
            });
        }
        
        addReportFooter(doc);
        doc.save(`Sales_Summary_${section}_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    const handleViewBill = (order: Order) => {
        setSelectedOrderBill(order);
        setIsBillDialogOpen(true);
    };

    const renderTable = (title: string, data: { name: string; value: number | string; details?: string, order?: Order }[], color: string, onDownload: () => void) => (
        <Card className={cn(colorClasses[color] || 'bg-card')}>
            <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{title}</CardTitle>
                <Button variant="outline" size="sm" onClick={onDownload} disabled={data.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download
                </Button>
            </CardHeader>
            <CardContent>
                 <ScrollArea className="h-64">
                    <Table>
                        <TableBody>
                            {data.map((row, i) => (
                                <TableRow key={i}>
                                    <TableCell className="font-medium">
                                        {row.order ? (
                                            <Button variant="link" className="p-0 h-auto" onClick={() => handleViewBill(row.order!)}>
                                                {row.name}
                                            </Button>
                                        ) : (
                                            row.name
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">{row.value}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </ScrollArea>
            </CardContent>
        </Card>
    );

    return (
        <>
            <div className="space-y-6">
                <Card className="shadow-lg">
                    <CardHeader>
                        <div className="flex justify-between items-start">
                            <div>
                                <CardTitle className="text-2xl font-headline flex items-center"><BarChart className="mr-2 h-6 w-6 text-primary"/> Sales Summary</CardTitle>
                                <CardDescription>An overview of sales performance for the selected period.</CardDescription>
                            </div>
                            <Button onClick={() => handleDownloadPdf('all')} variant="outline" disabled={!summaryData || isLoading}>
                                <Download className="mr-2 h-4 w-4"/> Download Overall Summary
                            </Button>
                        </div>
                        <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
                            <div className="space-y-2">
                                <Label>Filter by Company</Label>
                                <Select onValueChange={setSelectedCompanyId} value={selectedCompanyId} disabled={isLoading}>
                                    <SelectTrigger id="company-select">
                                        <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                                        <SelectValue placeholder={isLoading ? "Loading..." : "All Companies"} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Companies</SelectItem>
                                        {allCompanies.map(company => (
                                            <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </CardHeader>
                </Card>

                {isLoading ? (
                    <div className="flex items-center justify-center p-10"><Loader2 className="h-10 w-10 animate-spin text-primary"/><p className="ml-3 text-lg">Calculating summary...</p></div>
                ) : error ? (
                    <Card className="border-destructive"><CardHeader><CardTitle className="flex items-center text-destructive"><AlertCircle className="mr-2"/>Error</CardTitle><CardDescription>{error}</CardDescription></CardHeader></Card>
                ) : !summaryData || summaryData.totalSold.boxes === 0 ? (
                    <Card className={colorClasses.blue}><CardHeader><CardTitle className="flex items-center"><Info className="mr-2"/>No Data</CardTitle><CardDescription>No sales data found for the selected filters.</CardDescription></CardHeader></Card>
                ) : (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <Card className={colorClasses.blue}><CardHeader><CardTitle>Total Sold</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{summaryData.totalSold.cartons} <span className="text-sm font-normal">Cartons</span></p><p className="text-lg">{summaryData.totalSold.boxes} <span className="text-sm font-normal">Boxes</span></p></CardContent></Card>
                            <Card className={colorClasses.purple}><CardHeader><CardTitle>Total GST Collected</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">Rs. {summaryData.totalGst.total.toFixed(2)}</p><p className="text-sm">18%: {summaryData.totalGst.gst18.toFixed(2)} | 4%: {summaryData.totalGst.further4.toFixed(2)}</p></CardContent></Card>
                            <Card className={colorClasses.orange}><CardHeader><CardTitle>Total Advance Tax</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">Rs. {summaryData.totalAdvanceTax.total.toFixed(2)}</p><p className="text-sm">Filer: {summaryData.totalAdvanceTax.filer.toFixed(2)} | Non-Filer: {summaryData.totalAdvanceTax.nonFiler.toFixed(2)}</p></CardContent></Card>
                            <Card className={colorClasses.green}><CardHeader><CardTitle>Total Profit</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">Rs. {summaryData.profitSummary.totalProfit.toFixed(2)}</p><p className="text-sm">Net difference of sale and purchase price</p></CardContent></Card>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <Card className={colorClasses.indigo}><CardHeader><CardTitle>Dist. Price (Excl. GST)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">Rs. {summaryData.totalDistPriceExclGst.toFixed(2)}</p></CardContent></Card>
                            <Card className={colorClasses.red}><CardHeader><CardTitle>Trade Offer Deduction</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">Rs. {summaryData.totalTradeOfferAmount.toFixed(2)}</p></CardContent></Card>
                            <Card className={colorClasses.cyan}><CardHeader><CardTitle>TS Product Sales</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">Rs. {summaryData.tsNonTsSale.ts.toFixed(2)}</p></CardContent></Card>
                            <Card className={colorClasses.pink}><CardHeader><CardTitle>Non-TS Product Sales</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">Rs. {summaryData.tsNonTsSale.nonTs.toFixed(2)}</p></CardContent></Card>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {renderTable("Company Wise Net Sale", summaryData.companyWiseNetSale.map(c => ({ name: c.name, value: `Rs. ${c.netSale.toFixed(2)}` })), "teal", () => handleDownloadPdf('company'))}
                            {renderTable("Product Wise Net Sale", summaryData.productWiseNetSale.map(p => ({ name: p.name, value: `Rs. ${p.netSale.toFixed(2)}`, details: `${p.boxesSold} boxes` })), "lime", () => handleDownloadPdf('product'))}
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {renderTable("Product Wise Profit", summaryData.profitSummary.productWise.map(p => ({ name: p.name, value: `Rs. ${p.profit.toFixed(2)}` })), "green", () => handleDownloadPdf('profit'))}
                            {renderTable("Tax Exempted Orders", summaryData.taxExemptedOrders.map(o => ({ name: o.orderId || o.id, value: `Rs. ${o.totalAmount.toFixed(2)}`, details: o.sdName, order: o })), "orange", () => handleDownloadPdf('exempted'))}
                        </div>
                    </div>
                )}
            </div>
            
            <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle>
                    </DialogHeader>
                    <ScrollArea className="max-h-[70vh]">
                        {selectedOrderBill && <OrderBillView order={selectedOrderBill} products={allProducts} />}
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

