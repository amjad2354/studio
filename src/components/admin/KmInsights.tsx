
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowRight, Wallet, Building, Archive, Inbox, TrendingUp, TrendingDown, BookOpen, Target as TargetIcon, Building2 as CompanyIcon } from 'lucide-react';
import type { Company, SubDistributor, Product, ReceiverAccount, Voucher, Order, Target, LedgerEntry, CompanyReturn, CompanyInvoice } from '@/types';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { startOfMonth, endOfMonth, startOfYear, endOfYear, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';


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
  totalInventoryValue: number;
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
        amber: 'bg-[#ecca9a]/20 border-[#ecca9a]/30',
        teal: 'bg-[#219ebc]/20 border-[#219ebc]/30',
        orange: 'bg-[#fdba74]/20 border-[#fdba74]/30',
        'soft-pink': 'bg-[#f8bbd0]/20 border-[#f8bbd0]/30',
        rose: 'bg-[#ff80ab]/20 border-[#ff80ab]/30',
        'light-pink': 'bg-[#ffadad]/20 border-[#ffadad]/10',
        'pale-pink': 'bg-[#efcada]/20 border-[#efcada]/30',
        lavender: 'bg-[#e1bee7]/20 border-[#e1bee7]/30',
        khaki: 'bg-[#cdca9f]/20 border-[#cdca9f]/30',
        'dark-green': 'bg-[#00796b]/20 border-[#00796b]/20',
        magenta: 'bg-[#ff0090]/20 border-[#ff0090]/20',
        'royal-blue': 'bg-[#0f52ba]/20 border-[#0f52ba]/20',
        cyan: 'bg-[#00e5ff]/20 border-[#00e5ff]/20',
        mint: 'bg-[#e5f4d5]/20 border-[#e5f4d5]/30',
        purple: 'bg-[#bc13fe]/20 border-[#bc13fe]/30',
        'hot-pink': 'bg-[#cf2d71]/20 border-[#cf2d71]/30',
        gold: 'bg-[#ffaa33]/20 border-[#ffaa33]/30',
        brown: 'bg-[#5e2912]/20 border-[#5e2912]/30',
        mauve: 'bg-[#985672]/20 border-[#985672]/30',
        lime: 'bg-[#a7c74f]/20 border-[#a7c74f]/30',
        'light-green': 'bg-[#bcecac]/20 border-[#bcecac]/30',
        'dark-orange': 'bg-[#ff9500]/20 border-[#ff9500]/30',
        olive: 'bg-[#dddd9b]/20 border-[#dddd9b]/30',
        emerald: 'bg-[#06d6a0]/20 border-[#06d6a0]/30',
        'light-hot-pink': 'bg-[#ffb6c1]/20 border-[#ffb6c1]/30',
        'bright-orange': 'bg-[#ff9900]/20 border-[#ff9900]/30',
        grey: 'bg-[#b1b1b1]/20 border-[#b1b1b1]/30',
        'dark-khaki': 'bg-[#c4b49c]/20 border-[#c4b49c]/30',
    };

    return (
        <Card className={cn("hover:shadow-lg transition-shadow cursor-pointer flex flex-col", colorClasses[color] || 'bg-card')} onClick={onClick}>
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
  const [selectedCompanyId, setSelectedCompanyId] = useState('all');
  const [allCompanies, setAllCompanies] = useState<Company[]>([]);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [
        companiesSnap, sdsSnap, productsSnap, accountsSnap, vouchersSnap, ordersSnap, targetsSnap, companyInvoicesSnap, companyReturnsSnap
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
      ]);
      
      const companies = companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company));
      setAllCompanies(companies);
      
      const allSds = sdsSnap.docs.map(d => ({ id: d.id, ...d.data() } as SubDistributor));
      const allProducts = productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product));
      const allAccounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as ReceiverAccount));
      const allVouchers = vouchersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Voucher));
      const allOrders = ordersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Order));
      const allTargets = targetsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Target));
      const allCompanyInvoices = companyInvoicesSnap.docs.map(d => d.data() as CompanyInvoice);
      const allCompanyReturns = companyReturnsSnap.docs.map(d => d.data() as CompanyReturn);

      // --- Calculations for filtered cards ---
      const filteredCompanyIds = selectedCompanyId === 'all' ? companies.map(c => c.id) : [selectedCompanyId];
      
      const companyLedgers = companies.filter(c => filteredCompanyIds.includes(c.id)).map(c => {
        const invoicesTotal = allCompanyInvoices.filter(i => i.companyId === c.id).reduce((sum, i) => sum + i.totalAmount, 0);
        const paymentsTotal = allVouchers.filter(v => v.companyId === c.id && v.type === 'Company Payment').reduce((sum, v) => sum + v.amount, 0);
        const returnsTotal = allCompanyReturns.filter(r => r.companyId === c.id).reduce((sum, r) => sum + r.totalReturnValue, 0);
        return { id: c.id, name: c.name, balance: invoicesTotal - paymentsTotal - returnsTotal };
      });
      
      const filteredSds = allSds.filter(sd => sd.assignedCompanyIds && sd.assignedCompanyIds.some(id => filteredCompanyIds.includes(id)));
      const sdLedgers = filteredSds.map(sd => ({ id: sd.id, name: sd.name, balance: sd.outstandingAmount }));

      const filteredProducts = allProducts.filter(p => filteredCompanyIds.includes(p.companyId));
      
      const inventoryValues = filteredProducts.reduce((acc, p) => {
        const stock = p.stock || { fresh: 0, damage: 0, expire: 0 };
        const price = p.purchasePrice || 0;
        acc.fresh += (stock.fresh || 0) * price;
        acc.damage += (stock.damage || 0) * price;
        acc.expire += (stock.expire || 0) * price;
        acc.total = acc.fresh + acc.damage + acc.expire;
        return acc;
      }, { fresh: 0, damage: 0, expire: 0, total: 0 });

      const totalInventoryValue = allProducts.reduce((acc, p) => {
        const stock = p.stock || { fresh: 0, damage: 0, expire: 0 };
        const totalStock = (stock.fresh || 0) + (stock.damage || 0) + (stock.expire || 0);
        return acc + (totalStock * (p.purchasePrice || 0));
      }, 0);

      const calculateCartonsAndBoxes = (products: Product[]) => {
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
      const stockQuantities = calculateCartonsAndBoxes(filteredProducts);
      
      // --- Calculations for UNFILTERED cards ---
      const banks = allAccounts.filter(a => a.id.toLowerCase().includes('bank'));
      const mobileWallets = allAccounts.filter(a => a.id.toLowerCase().includes('easypaisa') || a.id.toLowerCase().includes('jazz cash'));
      const kmWallet = allAccounts.find(a => a.id.toLowerCase().includes('km cash wallet'));
      const inHandCash = {
          banks: banks.map(a => ({ name: a.id, balance: a.balance })),
          mobileWallets: mobileWallets.map(a => ({ name: a.id, balance: a.balance })),
          kmWallet: kmWallet?.balance || 0,
          total: allAccounts.reduce((sum, a) => sum + a.balance, 0),
      };
      
      const internalLoans = allVouchers.filter(v => v.type === 'Internal Loan').reduce((sum, v) => v.loanDirection === 'Loan Received by KM' ? sum + v.amount : sum - v.amount, 0);
      const investments = allVouchers.filter(v => v.type === 'Investment').reduce((sum, v) => sum + v.amount, 0);

      const expenseCategories = {
          Salaries: (v: Voucher) => v.type === 'Employee Salary',
          Taxes: (v: Voucher) => v.type === 'Taxation',
          Other: (v: Voucher) => ['Miscellaneous Expense', 'Fuel Payment', 'Utility Bill', 'Maintenance'].includes(v.type),
      };
      const getExpenses = (period: {start: Date, end: Date}) => {
          const periodVouchers = allVouchers.filter(v => isWithinInterval(new Date(v.date), period));
          return {
              salaries: periodVouchers.filter(expenseCategories.Salaries).reduce((s, v) => s + v.amount, 0),
              taxes: periodVouchers.filter(expenseCategories.Taxes).reduce((s, v) => s + v.amount, 0),
              other: periodVouchers.filter(expenseCategories.Other).reduce((s, v) => s + v.amount, 0),
          };
      };
      const monthRangeForExpenses = { start: startOfMonth(new Date()), end: endOfMonth(new Date()) };
      const yearRangeForExpenses = { start: startOfYear(new Date()), end: endOfYear(new Date()) };
      const expenses = {
          month: getExpenses(monthRangeForExpenses),
          year: getExpenses(yearRangeForExpenses),
      };
      
      // --- Calculations for FILTERED Sales & Profit cards ---
      const companyProductIds = selectedCompanyId === 'all' ? null : new Set(allProducts.filter(p => p.companyId === selectedCompanyId).map(p => p.id));
      const filteredOrders = companyProductIds
        ? allOrders.filter(order => order.items.some(item => companyProductIds.has(item.productId)))
        : allOrders;
      
      const now = new Date();
      const todayRange = { start: startOfDay(now), end: endOfDay(now) };
      const monthRange = { start: startOfMonth(now), end: endOfMonth(now) };
      const yearRange = { start: startOfYear(now), end: endOfYear(now) };

      const getSumForPeriod = (data: Order[], period: { start: Date, end: Date }, field: 'totalAmount') =>
          data.filter(item => isWithinInterval(new Date(item.date), period)).reduce((sum, item) => sum + (item[field] || 0), 0);

      const sales = {
          daily: getSumForPeriod(filteredOrders, todayRange, 'totalAmount'),
          monthly: getSumForPeriod(filteredOrders, monthRange, 'totalAmount'),
          yearly: getSumForPeriod(filteredOrders, yearRange, 'totalAmount'),
      };

      const calculateProfit = (orderList: Order[]) => orderList.reduce((totalProfit, order) => {
          const orderProfit = (order.items || []).reduce((itemProfit, item) => {
              const product = allProducts.find(p => p.id === item.productId);
              if (!product) return itemProfit;
              
              if (selectedCompanyId !== 'all' && product.companyId !== selectedCompanyId) return itemProfit;

              const purchasePriceForItems = (product.purchasePrice || 0) * (Number(item.totalBoxes) || 0);
              return itemProfit + (item.netAmount - purchasePriceForItems);
          }, 0);
          return totalProfit + orderProfit;
      }, 0);

      const profits = {
          daily: calculateProfit(filteredOrders.filter(o => isWithinInterval(new Date(o.date), todayRange))),
          monthly: calculateProfit(filteredOrders.filter(o => isWithinInterval(new Date(o.date), monthRange))),
          yearly: calculateProfit(filteredOrders.filter(o => isWithinInterval(new Date(o.date), yearRange))),
      };
      
      setData({ companyLedgers, sdLedgers, inventoryValues, totalInventoryValue, stockQuantities, inHandCash, internalLoans, investments, expenses, sales, profits, targets: allTargets });

    } catch (error) {
      console.error("Error fetching KM Insights data:", error);
      toast({ title: 'Error', description: 'Failed to load KM Insights data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast, selectedCompanyId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (isLoading || !data) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /><p className="ml-4 text-lg">Gathering KM Insights...</p></div>;
  }
  
  const { companyLedgers, sdLedgers, inventoryValues, totalInventoryValue, stockQuantities, inHandCash, internalLoans, investments, expenses, sales, profits, targets } = data;

  return (
    <div className="space-y-6">
      <Card className={cn(insightCardColor('dark-khaki'))}>
        <CardHeader>
          <CardTitle>KM Insights Dashboard</CardTitle>
          <CardDescription>A complete financial and operational overview of KM Company.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="max-w-xs space-y-2">
                <Label htmlFor="company-filter">Filter by Company</Label>
                <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                    <SelectTrigger id="company-filter">
                        <CompanyIcon className="mr-2 h-4 w-4" />
                        <SelectValue placeholder="All Companies" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Companies</SelectItem>
                        {allCompanies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                </Select>
                 <p className="text-xs text-muted-foreground">Applies to ledgers, inventory, sales, and profits cards below.</p>
            </div>
        </CardContent>
      </Card>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <InsightCard title="Total In-Hand Cash" value={inHandCash.total} icon={Wallet} color="amber" onClick={() => setActiveView('payments')} />
        <InsightCard title="Total Inventory Value" value={totalInventoryValue} icon={Archive} color="teal" onClick={() => setActiveView('products')} />
        <InsightCard 
          title="Total Sales (Yearly)" 
          value={sales.yearly} 
          icon={TrendingUp}
          color="orange"
          details={[
            { label: "Today", value: sales.daily },
            { label: "This Month", value: sales.monthly }
          ]}
          onClick={() => setActiveView('sales-summary')}
        />
        <InsightCard 
          title="Total Profit (Yearly)" 
          value={profits.yearly} 
          icon={TrendingUp} 
          color="soft-pink"
          details={[
            { label: "Today", value: profits.daily },
            { label: "This Month", value: profits.monthly }
          ]}
           onClick={() => setActiveView('sales-summary')}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className={cn(insightCardColor('rose'))}>
              <CardHeader><CardTitle>Company Ledgers (Payable)</CardTitle></CardHeader>
              <CardContent>
                <ScrollArea className="h-64">
                    <Table>
                        <TableBody>{companyLedgers.map(l => <TableRow key={l.id} className="cursor-pointer hover:bg-muted" onClick={() => setActiveView('company-ledger', { companyId: l.id, companyName: l.name })}><TableCell>{l.name}</TableCell><TableCell className="text-right font-semibold">Rs. {l.balance.toLocaleString()}</TableCell></TableRow>)}</TableBody>
                    </Table>
                </ScrollArea>
              </CardContent>
          </Card>
          <Card className={cn(insightCardColor('light-pink'))}>
              <CardHeader><CardTitle>SD Ledgers (Receivable)</CardTitle></CardHeader>
              <CardContent>
                 <ScrollArea className="h-64">
                    <Table>
                        <TableBody>{sdLedgers.map(l => <TableRow key={l.id} className="cursor-pointer hover:bg-muted" onClick={() => setActiveView('sd-ledger', { sdId: l.id })}><TableCell>{l.name}</TableCell><TableCell className="text-right font-semibold">Rs. {l.balance.toLocaleString()}</TableCell></TableRow>)}</TableBody>
                    </Table>
                  </ScrollArea>
              </CardContent>
          </Card>
      </div>

       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className={cn(insightCardColor('pale-pink'))} onClick={() => setActiveView('products')}><CardHeader><CardTitle>Filtered Inventory Value</CardTitle></CardHeader><CardContent className="space-y-2">
                <div className="flex justify-between"><span>Fresh Stock Value:</span><span className="font-semibold">Rs. {inventoryValues.fresh.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>Damaged Stock Value:</span><span className="font-semibold">Rs. {inventoryValues.damage.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>Expired Stock Value:</span><span className="font-semibold">Rs. {inventoryValues.expire.toLocaleString()}</span></div>
                <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total Filtered Value:</span><span>Rs. {inventoryValues.total.toLocaleString()}</span></div>
            </CardContent></Card>
            <Card className={cn(insightCardColor('lavender'))} onClick={() => setActiveView('products')}><CardHeader><CardTitle>Filtered Stock Quantity</CardTitle></CardHeader><CardContent className="space-y-2">
                <div className="flex justify-between"><span>Fresh Stock:</span><span className="font-semibold">{stockQuantities.fresh.cartons.toLocaleString()} C, {stockQuantities.fresh.boxes.toLocaleString()} B</span></div>
                <div className="flex justify-between"><span>Damaged Stock:</span><span className="font-semibold">{stockQuantities.damage.cartons.toLocaleString()} C, {stockQuantities.damage.boxes.toLocaleString()} B</span></div>
                <div className="flex justify-between"><span>Expired Stock:</span><span className="font-semibold">{stockQuantities.expire.cartons.toLocaleString()} C, {stockQuantities.expire.boxes.toLocaleString()} B</span></div>
                 <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total Filtered:</span><span>{stockQuantities.total.cartons.toLocaleString()} C, {stockQuantities.total.boxes.toLocaleString()} B</span></div>
            </CardContent></Card>
      </div>
      
       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className={cn(insightCardColor('khaki'))} onClick={() => setActiveView('payments')}><CardHeader><CardTitle>In-Hand Cash Accounts</CardTitle></CardHeader><CardContent>
                <div className="space-y-2">
                    {inHandCash.banks.map(a => <div className="flex justify-between" key={a.name}><span>{a.name}:</span><span className="font-semibold">Rs. {a.balance.toLocaleString()}</span></div>)}
                    {inHandCash.mobileWallets.map(a => <div className="flex justify-between" key={a.name}><span>{a.name}:</span><span className="font-semibold">Rs. {a.balance.toLocaleString()}</span></div>)}
                    <div className="flex justify-between"><span>KM Wallet:</span><span className="font-semibold">Rs. {inHandCash.kmWallet.toLocaleString()}</span></div>
                    <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total Cash:</span><span>Rs. {inHandCash.total.toLocaleString()}</span></div>
                </div>
            </CardContent></Card>
            <Card className={cn(insightCardColor('dark-green'))} onClick={() => setActiveView('payments')}><CardHeader><CardTitle>Loans & Investments</CardTitle></CardHeader><CardContent className="space-y-4">
                <div className="flex justify-between"><span>Net Internal Loans:</span><span className="font-semibold">Rs. {internalLoans.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>Total Investments:</span><span className="font-semibold">Rs. {investments.toLocaleString()}</span></div>
            </CardContent></Card>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className={cn(insightCardColor('magenta'))} onClick={() => setActiveView('sales-summary')}><CardHeader><CardTitle>Sales</CardTitle></CardHeader><CardContent className="space-y-2">
                <div className="flex justify-between"><span>Today:</span><span className="font-semibold">Rs. {sales.daily.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>This Month:</span><span className="font-semibold">Rs. {sales.monthly.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>This Year:</span><span className="font-semibold">Rs. {sales.yearly.toLocaleString()}</span></div>
            </CardContent></Card>
             <Card className={cn(insightCardColor('royal-blue'))} onClick={() => setActiveView('sales-summary')}><CardHeader><CardTitle>Profits</CardTitle></CardHeader><CardContent className="space-y-2">
                <div className="flex justify-between"><span>Today:</span><span className="font-semibold">Rs. {profits.daily.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>This Month:</span><span className="font-semibold">Rs. {profits.monthly.toLocaleString()}</span></div>
                <div className="flex justify-between"><span>This Year:</span><span className="font-semibold">Rs. {profits.yearly.toLocaleString()}</span></div>
            </CardContent></Card>
             <Card className={cn(insightCardColor('cyan'))} onClick={() => setActiveView('payments')}><CardHeader><CardTitle>Expenses</CardTitle></CardHeader><CardContent className="space-y-2">
                <p className="font-medium">This Month</p>
                <div className="flex justify-between text-sm"><span>Salaries:</span><span className="font-semibold">Rs. {expenses.month.salaries.toLocaleString()}</span></div>
                <div className="flex justify-between text-sm"><span>Taxes:</span><span className="font-semibold">Rs. {expenses.month.taxes.toLocaleString()}</span></div>
                <div className="flex justify-between text-sm"><span>Other:</span><span className="font-semibold">Rs. {expenses.month.other.toLocaleString()}</span></div>
                <p className="font-medium pt-2 border-t">This Year</p>
                <div className="flex justify-between text-sm"><span>Salaries:</span><span className="font-semibold">Rs. {expenses.year.salaries.toLocaleString()}</span></div>
                <div className="flex justify-between text-sm"><span>Taxes:</span><span className="font-semibold">Rs. {expenses.year.taxes.toLocaleString()}</span></div>
                <div className="flex justify-between text-sm"><span>Other:</span><span className="font-semibold">Rs. {expenses.year.other.toLocaleString()}</span></div>
             </CardContent></Card>
      </div>

       <Card className={cn(insightCardColor('mint'))}>
            <CardHeader>
                <CardTitle className="flex items-center"><TargetIcon className="mr-2 h-5 w-5 text-primary"/>Targets</CardTitle>
                <CardDescription>A summary of sales targets. Click to go to the main Targets page.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={() => setActiveView('targets')} className={cn(insightCardColor('purple'))}>Go to Targets Page</Button>
            </CardContent>
       </Card>
    </div>
  );
}

function insightCardColor(color: string): string {
    const colorClasses: Record<string, string> = {
        amber: 'bg-[#ecca9a]/20 border-[#ecca9a]/30',
        teal: 'bg-[#219ebc]/20 border-[#219ebc]/30',
        orange: 'bg-[#fdba74]/20 border-[#fdba74]/30',
        'soft-pink': 'bg-[#f8bbd0]/20 border-[#f8bbd0]/30',
        rose: 'bg-[#ff80ab]/20 border-[#ff80ab]/30',
        'light-pink': 'bg-[#ffadad]/20 border-[#ffadad]/10',
        'pale-pink': 'bg-[#efcada]/20 border-[#efcada]/30',
        lavender: 'bg-[#e1bee7]/20 border-[#e1bee7]/30',
        khaki: 'bg-[#cdca9f]/20 border-[#cdca9f]/30',
        'dark-green': 'bg-[#00796b]/20 border-[#00796b]/20',
        magenta: 'bg-[#ff0090]/20 border-[#ff0090]/20',
        'royal-blue': 'bg-[#0f52ba]/20 border-[#0f52ba]/20',
        cyan: 'bg-[#00e5ff]/20 border-[#00e5ff]/20',
        mint: 'bg-[#e5f4d5]/20 border-[#e5f4d5]/30',
        purple: 'bg-[#bc13fe]/20 border-[#bc13fe]/30',
        'hot-pink': 'bg-[#cf2d71]/20 border-[#cf2d71]/30',
        gold: 'bg-[#ffaa33]/20 border-[#ffaa33]/30',
        brown: 'bg-[#5e2912]/20 border-[#5e2912]/30',
        mauve: 'bg-[#985672]/20 border-[#985672]/30',
        lime: 'bg-[#a7c74f]/20 border-[#a7c74f]/30',
        'light-green': 'bg-[#bcecac]/20 border-[#bcecac]/30',
        'dark-orange': 'bg-[#ff9500]/20 border-[#ff9500]/30',
        olive: 'bg-[#dddd9b]/20 border-[#dddd9b]/30',
        emerald: 'bg-[#06d6a0]/20 border-[#06d6a0]/30',
        'light-hot-pink': 'bg-[#ffb6c1]/20 border-[#ffb6c1]/30',
        'bright-orange': 'bg-[#ff9900]/20 border-[#ff9900]/30',
        grey: 'bg-[#b1b1b1]/20 border-[#b1b1b1]/30',
        'dark-khaki': 'bg-[#c4b49c]/20 border-[#c4b49c]/30',
    };
    return colorClasses[color] || 'bg-card';
}
