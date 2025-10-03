
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowRight, Wallet, Building, Archive, Inbox, TrendingUp, TrendingDown, BookOpen, Target as TargetIcon } from 'lucide-react';
import type { Company, SubDistributor, Product, ReceiverAccount, Voucher, Order, Target } from '@/types';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { startOfMonth, endOfMonth, startOfYear, endOfYear, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

interface KmInsightsProps {
  setActiveView: (view: string, data?: any) => void;
}

interface StockQuantity {
    fresh: { cartons: number; boxes: number; };
    damage: { cartons: number; boxes: number; };
    expire: { cartons: number; boxes: number; };
    total: { cartons: number; boxes: number; };
}

interface InsightData {
  companyLedgers: { id: string; name: string; balance: number }[];
  sdLedgers: { id: string; name: string; balance: number }[];
  inventoryValues: { fresh: number; damage: number; expire: number; total: number };
  stockQuantities: StockQuantity;
  inHandCash: { banks: { name: string; balance: number }[]; mobileWallets: { name: string; balance: number }[]; kmWallet: number; total: number };
  internalLoans: number;
  investments: number;
  expenses: { month: any; year: any };
  sales: { daily: number; monthly: number; yearly: number };
  profits: { daily: number; monthly: number; yearly: number };
  targets: Target[];
}

const InsightCard = ({ title, value, onClick, icon: Icon, details, color }: { title: string; value: string | number; onClick?: () => void; icon: React.ElementType; details?: { label: string; value: string | number }[], color: string; }) => {
    const colorClasses: Record<string, string> = {
        purple: 'bg-purple-50 dark:bg-purple-900/10 border-purple-100 dark:border-purple-900/20',
        blue: 'bg-blue-50 dark:bg-blue-900/10 border-blue-100 dark:border-blue-900/20',
        teal: 'bg-teal-50 dark:bg-teal-900/10 border-teal-100 dark:border-teal-900/20',
        green: 'bg-green-50 dark:bg-green-900/10 border-green-100 dark:border-green-900/20',
        orange: 'bg-orange-50 dark:bg-orange-900/10 border-orange-100 dark:border-orange-900/20',
    };

    return (
        <Card className={cn("hover:shadow-lg transition-shadow cursor-pointer flex flex-col", colorClasses[color])} onClick={onClick}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="flex-grow">
                <div className="text-2xl font-bold">{typeof value === 'number' ? `Rs. ${value.toLocaleString()}` : value}</div>
                {details && (
                  <div className="mt-2 space-y-1">
                    {details.map(d => (
                      <div key={d.label} className="text-xs text-muted-foreground flex justify-between">
                        <span>{d.label}</span>
                        <span className="font-medium">{typeof d.value === 'number' ? `Rs. ${d.value.toLocaleString()}` : d.value}</span>
                      </div>
                    ))}
                  </div>
                )}
            </CardContent>
        </Card>
    );
};

export default function KmInsights({ setActiveView }: KmInsightsProps) {
  const [data, setData] = useState<InsightData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [
          companiesSnap, sdsSnap, productsSnap, accountsSnap, vouchersSnap, ordersSnap, targetsSnap, companyInvoicesSnap, companyReturnsSnap, ledgerEntriesSnap
        ] = await Promise.all([
          getDocs(collection(db, 'companies')),
          getDocs(collection(db, 'sds')),
          getDocs(collection(db, 'products')),
          getDocs(collection(db, 'receiverAccounts')),
          getDocs(collection(db, 'vouchers')),
          getDocs(collection(db, 'orders')),
          getDocs(collection(db, 'targets')),
          getDocs(collection(db, 'companyInvoices')),
          getDocs(collection(db, 'companyReturns')),
          getDocs(collection(db, 'ledgerEntries')),
        ]);

        const companies = companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company));
        const sds = sdsSnap.docs.map(d => ({ id: d.id, ...d.data() } as SubDistributor));
        const products = productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product));
        const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as ReceiverAccount));
        const vouchers = vouchersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Voucher));
        const orders = ordersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Order));
        const targets = targetsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Target));
        const companyInvoices = companyInvoicesSnap.docs.map(d => d.data());
        const companyReturns = companyReturnsSnap.docs.map(d => d.data());
        const ledgerEntries = ledgerEntriesSnap.docs.map(d => d.data());

        // Calculations
        const companyLedgers = companies.map(c => {
          const invoicesTotal = companyInvoices.filter(i => i.companyId === c.id).reduce((sum, i) => sum + i.totalAmount, 0);
          const paymentsTotal = vouchers.filter(v => v.companyId === c.id && v.type === 'Company Payment').reduce((sum, v) => sum + v.amount, 0);
          const returnsTotal = companyReturns.filter(r => r.companyId === c.id).reduce((sum, r) => sum + r.totalReturnValue, 0);
          return { id: c.id, name: c.name, balance: invoicesTotal - paymentsTotal - returnsTotal };
        });

        const sdLedgers = sds.map(sd => ({ id: sd.id, name: sd.name, balance: sd.outstandingAmount }));
        
        const inventoryValues = products.reduce((acc, p) => {
          const stock = p.stock || { fresh: 0, damage: 0, expire: 0 };
          const price = p.purchasePrice || 0;
          acc.fresh += (stock.fresh || 0) * price;
          acc.damage += (stock.damage || 0) * price;
          acc.expire += (stock.expire || 0) * price;
          acc.total = acc.fresh + acc.damage + acc.expire;
          return acc;
        }, { fresh: 0, damage: 0, expire: 0, total: 0 });

        const initialStockQuantities = {
            fresh: { cartons: 0, boxes: 0, totalBoxes: 0 },
            damage: { cartons: 0, boxes: 0, totalBoxes: 0 },
            expire: { cartons: 0, boxes: 0, totalBoxes: 0 },
        };
        const stockQuantitiesInBoxes = products.reduce((acc, p) => {
            const stock = p.stock || { fresh: 0, damage: 0, expire: 0 };
            acc.fresh.totalBoxes += stock.fresh || 0;
            acc.damage.totalBoxes += stock.damage || 0;
            acc.expire.totalBoxes += stock.expire || 0;
            return acc;
        }, initialStockQuantities);

        const calculateCartonsAndBoxes = (totalBoxes: number) => {
            let totalCartons = 0;
            let remainingBoxes = 0;
            
            // This is an approximation as boxesPerCarton can vary by product
            // We'll calculate total cartons from each product and sum them up
            products.forEach(p => {
                const boxesOfThisProduct = p.stock?.fresh || 0; // Assuming fresh for calc, needs refinement if type-specific needed
                if(p.boxesPerCarton > 0){
                    totalCartons += Math.floor(boxesOfThisProduct / p.boxesPerCarton);
                    remainingBoxes += boxesOfThisProduct % p.boxesPerCarton;
                } else {
                    remainingBoxes += boxesOfThisProduct;
                }
            });
            // This logic is complex because boxesPerCarton varies.
            // For a simple display, let's just sum up total boxes of all types
            // and calculate total cartons based on an average or just show boxes.
            // The user wants cartons AND boxes.
            let totalFreshCartons = 0, totalFreshBoxes = 0;
            let totalDamageCartons = 0, totalDamageBoxes = 0;
            let totalExpireCartons = 0, totalExpireBoxes = 0;

            products.forEach(p => {
                const bpc = p.boxesPerCarton || 1;
                if(p.stock?.fresh) {
                    totalFreshCartons += Math.floor(p.stock.fresh / bpc);
                    totalFreshBoxes += p.stock.fresh % bpc;
                }
                if(p.stock?.damage) {
                    totalDamageCartons += Math.floor(p.stock.damage / bpc);
                    totalDamageBoxes += p.stock.damage % bpc;
                }
                 if(p.stock?.expire) {
                    totalExpireCartons += Math.floor(p.stock.expire / bpc);
                    totalExpireBoxes += p.stock.expire % bpc;
                }
            });
            
            // Consolidate remaining boxes into cartons where possible
            const totalBoxesSum = totalFreshBoxes + totalDamageBoxes + totalExpireBoxes;
            // This part is tricky without a standard carton size. Let's just sum them up.

            return {
                fresh: { cartons: totalFreshCartons, boxes: totalFreshBoxes },
                damage: { cartons: totalDamageCartons, boxes: totalDamageBoxes },
                expire: { cartons: totalExpireCartons, boxes: totalExpireBoxes },
                total: {
                    cartons: totalFreshCartons + totalDamageCartons + totalExpireCartons,
                    boxes: totalFreshBoxes + totalDamageBoxes + totalExpireBoxes,
                }
            };
        };
        const stockQuantities = calculateCartonsAndBoxes(0);

        
        const banks = accounts.filter(a => a.id.toLowerCase().includes('bank'));
        const mobileWallets = accounts.filter(a => a.id.toLowerCase().includes('easypaisa') || a.id.toLowerCase().includes('jazz cash'));
        const kmWallet = accounts.find(a => a.id.toLowerCase().includes('km cash wallet'));
        const inHandCash = {
            banks: banks.map(a => ({ name: a.id, balance: a.balance })),
            mobileWallets: mobileWallets.map(a => ({ name: a.id, balance: a.balance })),
            kmWallet: kmWallet?.balance || 0,
            total: accounts.reduce((sum, a) => sum + a.balance, 0),
        };
        
        const internalLoans = vouchers.filter(v => v.type === 'Internal Loan').reduce((sum, v) => v.loanDirection === 'Loan Received by KM' ? sum + v.amount : sum - v.amount, 0);
        const investments = vouchers.filter(v => v.type === 'Investment').reduce((sum, v) => sum + v.amount, 0);

        const now = new Date();
        const todayRange = { start: startOfDay(now), end: endOfDay(now) };
        const monthRange = { start: startOfMonth(now), end: endOfMonth(now) };
        const yearRange = { start: startOfYear(now), end: endOfYear(now) };

        const getSumForPeriod = (data: Order[], period: { start: Date, end: Date }, field: 'totalAmount') =>
            data.filter(item => isWithinInterval(new Date(item.date), period)).reduce((sum, item) => sum + (item[field] || 0), 0);
        
        const sales = {
            daily: getSumForPeriod(orders, todayRange, 'totalAmount'),
            monthly: getSumForPeriod(orders, monthRange, 'totalAmount'),
            yearly: getSumForPeriod(orders, yearRange, 'totalAmount'),
        };

        const calculateProfit = (orderList: Order[]) => orderList.reduce((totalProfit, order) => {
            const orderProfit = (order.items || []).reduce((itemProfit, item) => {
                const product = products.find(p => p.id === item.productId);
                const purchasePrice = (product?.purchasePrice || 0) * (item.totalBoxes || 0);
                return itemProfit + (item.netAmount - purchasePrice);
            }, 0);
            return totalProfit + orderProfit;
        }, 0);

        const profits = {
            daily: calculateProfit(orders.filter(o => isWithinInterval(new Date(o.date), todayRange))),
            monthly: calculateProfit(orders.filter(o => isWithinInterval(new Date(o.date), monthRange))),
            yearly: calculateProfit(orders.filter(o => isWithinInterval(new Date(o.date), yearRange))),
        };

        const expenseCategories = {
            Salaries: (v: Voucher) => v.type === 'Employee Salary',
            Taxes: (v: Voucher) => v.type === 'Taxation',
            Other: (v: Voucher) => ['Miscellaneous Expense', 'Fuel Payment', 'Utility Bill', 'Maintenance'].includes(v.type),
        };
        const getExpenses = (period: {start: Date, end: Date}) => {
            const periodVouchers = vouchers.filter(v => isWithinInterval(new Date(v.date), period));
            return {
                salaries: periodVouchers.filter(expenseCategories.Salaries).reduce((s, v) => s + v.amount, 0),
                taxes: periodVouchers.filter(expenseCategories.Taxes).reduce((s, v) => s + v.amount, 0),
                other: periodVouchers.filter(expenseCategories.Other).reduce((s, v) => s + v.amount, 0),
            };
        };

        const expenses = {
            month: getExpenses(monthRange),
            year: getExpenses(yearRange),
        };
        
        setData({ companyLedgers, sdLedgers, inventoryValues, stockQuantities, inHandCash, internalLoans, investments, expenses, sales, profits, targets });

      } catch (error) {
        console.error("Error fetching KM Insights data:", error);
        toast({ title: 'Error', description: 'Failed to load KM Insights data.', variant: 'destructive' });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  if (isLoading || !data) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /><p className="ml-4 text-lg">Gathering KM Insights...</p></div>;
  }
  
  const { companyLedgers, sdLedgers, inventoryValues, stockQuantities, inHandCash, internalLoans, investments, expenses, sales, profits, targets } = data;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>KM Insights Dashboard</CardTitle>
          <CardDescription>A complete financial and operational overview of KM Company.</CardDescription>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <InsightCard title="Total In-Hand Cash" value={inHandCash.total} icon={Wallet} color="purple" />
        <InsightCard title="Total Inventory Value" value={inventoryValues.total} icon={Archive} color="blue" />
        <InsightCard 
          title="Total Sales (Yearly)" 
          value={sales.yearly} 
          icon={TrendingUp}
          color="green"
          details={[
            { label: "Today", value: sales.daily },
            { label: "This Month", value: sales.monthly }
          ]}
        />
        <InsightCard 
          title="Total Profit (Yearly)" 
          value={profits.yearly} 
          icon={TrendingUp} 
          color="teal"
          details={[
            { label: "Today", value: profits.daily },
            { label: "This Month", value: profits.monthly }
          ]}
        />
      </div>

      <Accordion type="multiple" className="w-full space-y-4">
        <AccordionItem value="item-1">
            <AccordionTrigger className="text-lg font-semibold p-4 bg-muted rounded-lg"><BookOpen className="mr-2 h-5 w-5 text-primary"/>Ledgers</AccordionTrigger>
            <AccordionContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
                 <Card><CardHeader><CardTitle>Company Ledgers</CardTitle></CardHeader><CardContent>
                    <Table>
                        <TableHeader><TableRow><TableHead>Company</TableHead><TableHead className="text-right">Balance (Payable)</TableHead></TableRow></TableHeader>
                        <TableBody>{companyLedgers.map(l => <TableRow key={l.id} className="cursor-pointer hover:bg-muted" onClick={() => setActiveView('company-ledger', { companyId: l.id, companyName: l.name })}><TableCell>{l.name}</TableCell><TableCell className="text-right font-semibold">Rs. {l.balance.toLocaleString()}</TableCell></TableRow>)}</TableBody>
                    </Table>
                 </CardContent></Card>
                 <Card><CardHeader><CardTitle>SD Ledgers (Outstanding)</CardTitle></CardHeader><CardContent>
                    <Table>
                        <TableHeader><TableRow><TableHead>Sub-Distributor</TableHead><TableHead className="text-right">Balance (Receivable)</TableHead></TableRow></TableHeader>
                        <TableBody>{sdLedgers.map(l => <TableRow key={l.id} className="cursor-pointer hover:bg-muted" onClick={() => setActiveView('sd-ledger', { sdId: l.id })}><TableCell>{l.name}</TableCell><TableCell className="text-right font-semibold">Rs. {l.balance.toLocaleString()}</TableCell></TableRow>)}</TableBody>
                    </Table>
                 </CardContent></Card>
            </AccordionContent>
        </AccordionItem>

        <AccordionItem value="item-2">
            <AccordionTrigger className="text-lg font-semibold p-4 bg-muted rounded-lg"><Archive className="mr-2 h-5 w-5 text-primary"/>Inventory & Stock</AccordionTrigger>
            <AccordionContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card><CardHeader><CardTitle>Inventory Value</CardTitle></CardHeader><CardContent className="space-y-2">
                    <div className="flex justify-between"><span>Fresh Stock Value:</span><span className="font-semibold">Rs. {inventoryValues.fresh.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>Damaged Stock Value:</span><span className="font-semibold">Rs. {inventoryValues.damage.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>Expired Stock Value:</span><span className="font-semibold">Rs. {inventoryValues.expire.toLocaleString()}</span></div>
                    <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total Value:</span><span>Rs. {inventoryValues.total.toLocaleString()}</span></div>
                </CardContent></Card>
                <Card><CardHeader><CardTitle>Stock Quantity</CardTitle></CardHeader><CardContent className="space-y-2">
                    <div className="flex justify-between"><span>Fresh Stock:</span><span className="font-semibold">{stockQuantities.fresh.cartons.toLocaleString()} C, {stockQuantities.fresh.boxes.toLocaleString()} B</span></div>
                    <div className="flex justify-between"><span>Damaged Stock:</span><span className="font-semibold">{stockQuantities.damage.cartons.toLocaleString()} C, {stockQuantities.damage.boxes.toLocaleString()} B</span></div>
                    <div className="flex justify-between"><span>Expired Stock:</span><span className="font-semibold">{stockQuantities.expire.cartons.toLocaleString()} C, {stockQuantities.expire.boxes.toLocaleString()} B</span></div>
                     <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total:</span><span>{stockQuantities.total.cartons.toLocaleString()} C, {stockQuantities.total.boxes.toLocaleString()} B</span></div>
                </CardContent></Card>
            </AccordionContent>
        </AccordionItem>
        
         <AccordionItem value="item-3">
            <AccordionTrigger className="text-lg font-semibold p-4 bg-muted rounded-lg"><Wallet className="mr-2 h-5 w-5 text-primary"/>Cash & Loans</AccordionTrigger>
            <AccordionContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
                 <Card><CardHeader><CardTitle>In-Hand Cash Accounts</CardTitle></CardHeader><CardContent>
                    <div className="space-y-2">
                        {inHandCash.banks.map(a => <div className="flex justify-between" key={a.name}><span>{a.name}:</span><span className="font-semibold">Rs. {a.balance.toLocaleString()}</span></div>)}
                        {inHandCash.mobileWallets.map(a => <div className="flex justify-between" key={a.name}><span>{a.name}:</span><span className="font-semibold">Rs. {a.balance.toLocaleString()}</span></div>)}
                        <div className="flex justify-between"><span>KM Wallet:</span><span className="font-semibold">Rs. {inHandCash.kmWallet.toLocaleString()}</span></div>
                        <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total Cash:</span><span>Rs. {inHandCash.total.toLocaleString()}</span></div>
                    </div>
                 </CardContent></Card>
                 <Card><CardHeader><CardTitle>Loans & Investments</CardTitle></CardHeader><CardContent className="space-y-4">
                    <div className="flex justify-between"><span>Net Internal Loans:</span><span className="font-semibold">Rs. {internalLoans.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>Total Investments:</span><span className="font-semibold">Rs. {investments.toLocaleString()}</span></div>
                 </CardContent></Card>
            </AccordionContent>
        </AccordionItem>
        
        <AccordionItem value="item-4">
            <AccordionTrigger className="text-lg font-semibold p-4 bg-muted rounded-lg"><TrendingUp className="mr-2 h-5 w-5 text-primary"/>Sales, Profits & Expenses</AccordionTrigger>
            <AccordionContent className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card><CardHeader><CardTitle>Sales</CardTitle></CardHeader><CardContent className="space-y-2">
                    <div className="flex justify-between"><span>Today:</span><span className="font-semibold">Rs. {sales.daily.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>This Month:</span><span className="font-semibold">Rs. {sales.monthly.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>This Year:</span><span className="font-semibold">Rs. {sales.yearly.toLocaleString()}</span></div>
                </CardContent></Card>
                 <Card><CardHeader><CardTitle>Profits</CardTitle></CardHeader><CardContent className="space-y-2">
                    <div className="flex justify-between"><span>Today:</span><span className="font-semibold">Rs. {profits.daily.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>This Month:</span><span className="font-semibold">Rs. {profits.monthly.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span>This Year:</span><span className="font-semibold">Rs. {profits.yearly.toLocaleString()}</span></div>
                </CardContent></Card>
                 <Card><CardHeader><CardTitle>Expenses</CardTitle></CardHeader><CardContent className="space-y-2">
                    <p className="font-medium">This Month</p>
                    <div className="flex justify-between text-sm"><span>Salaries:</span><span className="font-semibold">Rs. {expenses.month.salaries.toLocaleString()}</span></div>
                    <div className="flex justify-between text-sm"><span>Taxes:</span><span className="font-semibold">Rs. {expenses.month.taxes.toLocaleString()}</span></div>
                    <div className="flex justify-between text-sm"><span>Other:</span><span className="font-semibold">Rs. {expenses.month.other.toLocaleString()}</span></div>
                    <p className="font-medium pt-2 border-t">This Year</p>
                    <div className="flex justify-between text-sm"><span>Salaries:</span><span className="font-semibold">Rs. {expenses.year.salaries.toLocaleString()}</span></div>
                    <div className="flex justify-between text-sm"><span>Taxes:</span><span className="font-semibold">Rs. {expenses.year.taxes.toLocaleString()}</span></div>
                    <div className="flex justify-between text-sm"><span>Other:</span><span className="font-semibold">Rs. {expenses.year.other.toLocaleString()}</span></div>
                 </CardContent></Card>
            </AccordionContent>
        </AccordionItem>

         <AccordionItem value="item-5">
            <AccordionTrigger className="text-lg font-semibold p-4 bg-muted rounded-lg"><TargetIcon className="mr-2 h-5 w-5 text-primary"/>Targets</AccordionTrigger>
            <AccordionContent className="pt-4">
                 <Card>
                    <CardHeader><CardTitle>Targets Summary</CardTitle></CardHeader>
                    <CardContent><Button onClick={() => setActiveView('targets')}>Go to Targets Page</Button></CardContent>
                 </Card>
            </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
