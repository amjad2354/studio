
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Archive, ArrowDownToDot, Package, ShoppingCart, TrendingUp, Loader2, Activity, Building2, Undo2 } from 'lucide-react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Product, CompanyInvoice, Order, Company, CompanyInvoiceItem, OrderItem, ReturnedItem, CompanyReturn } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { ColoredIcon } from '@/components/shared/ColoredIcon';
import { startOfDay, endOfDay, isWithinInterval, startOfMonth, endOfMonth } from 'date-fns';
import { cn } from '@/lib/utils';
import { Label } from '../ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../ui/select';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from 'react-day-picker';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';


interface StockInfo {
    fresh: { cartons: number; boxes: number; value: number };
    damage: { cartons: number; boxes: number; value: number };
    expire: { cartons: number; boxes: number; value: number };
    total: { cartons: number; boxes: number; value: number };
}

interface OverviewStats {
  totalStock: StockInfo;
  todayReceived: StockInfo;
  todayClosing: StockInfo;
  cumulativeSales: StockInfo;
  todayDispatched: { cartons: number; boxes: number };
  returnsFromSd: StockInfo;
  returnsToCompany: StockInfo;
}

const StatCard = ({ title, value, icon, description, onClick, color }: { title: string; value?: string | number | React.ReactNode; icon: React.ElementType; description?: string; onClick?: () => void; color: string; }) => {
    const colorClasses: Record<string, string> = {
        teal: 'bg-teal-100 dark:bg-teal-900/30 border-teal-200 dark:border-teal-800',
        orange: 'bg-orange-100 dark:bg-orange-900/30 border-orange-200 dark:border-orange-800',
        'gentle-peach': 'bg-[#ffadad]/40 border-[#ffadad]/50',
    };
    return (
        <Card className={cn("shadow-neumorphic-out hover:shadow-lg transition-shadow cursor-pointer", colorClasses[color])} onClick={onClick}>
          <CardContent className="flex items-center gap-4 p-6">
            <ColoredIcon icon={icon} color={color as any} />
            <div>
              <p className="text-sm font-medium text-muted-foreground">{title}</p>
              {value !== undefined ? (
                <p className="text-2xl font-bold">{value}</p>
              ) : (
                <div className="h-7" />
              )}
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
          </CardContent>
        </Card>
    );
};

const StockDetailCard = ({ title, data, icon: Icon, color, onClick, hideFresh, hideDamage, hideExpire }: { title: string; data: StockInfo; icon: React.ElementType; color: string; onClick?: () => void; hideFresh?: boolean; hideDamage?: boolean; hideExpire?: boolean; }) => {
    const colorClasses: Record<string, string> = {
        teal: 'bg-teal-50 dark:bg-teal-900/30 border-teal-200 dark:border-teal-800',
        blue: 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800',
        rose: 'bg-rose-50 dark:bg-rose-900/30 border-rose-200 dark:border-rose-800',
        lime: 'bg-lime-50 dark:bg-lime-900/30 border-lime-200 dark:border-lime-800',
        'gentle-peach': 'bg-[#ffadad]/40 border-[#ffadad]/50',
    };

    const DetailRow = ({ label, cartons, boxes, value }: { label: string, cartons: number, boxes: number, value: number }) => (
        <div className="grid grid-cols-3 gap-2 text-sm">
            <span className="font-medium text-muted-foreground">{label}:</span>
            <span className="text-center">{cartons} C, {boxes} B</span>
            <span className="text-right">Rs. {value.toLocaleString()}</span>
        </div>
    );
    
    return (
        <Card className={cn("shadow-neumorphic-out hover:shadow-lg transition-shadow cursor-pointer", colorClasses[color])} onClick={onClick}>
            <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium flex items-center">
                    <Icon className={cn("mr-2 h-5 w-5", `text-${color}-600`)} />
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
                {!hideFresh && <DetailRow label="Fresh Stock" {...data.fresh} />}
                {!hideDamage && <DetailRow label="Damaged Stock" {...data.damage} />}
                {!hideExpire && <DetailRow label="Expired Stock" {...data.expire} />}
                <div className="border-t my-2"></div>
                <DetailRow label="Total" {...data.total} />
            </CardContent>
        </Card>
    );
};


async function getDocsOrEmitError(q: any, collectionPath: string) {
    try {
        return await getDocs(q);
    } catch (error) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: collectionPath,
            operation: 'list',
        }));
        throw error; // Re-throw to be caught by the outer try/catch
    }
}

export default function WMOverview({ setActiveView }: { setActiveView: (view: string, data?: any) => void; }) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [allCompanies, setAllCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [returnTypeFilter, setReturnTypeFilter] = useState<'from_sd' | 'to_company'>('from_sd');


  const fetchStats = useCallback(async () => {
    if (!currentUser || !currentUser.assignedStoreIds || currentUser.assignedStoreIds.length === 0) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const storeId = currentUser.assignedStoreIds[0];
      
      const companiesQuery = collection(db, "companies");
      const companiesSnap = await getDocsOrEmitError(companiesQuery, 'companies');
      const fetchedCompanies = companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company));
      setAllCompanies(fetchedCompanies);

      const productsQueryConstraints = [where("assignedStoreId", "==", storeId)];
      if (selectedCompanyId !== 'all') {
        productsQueryConstraints.push(where("companyId", "==", selectedCompanyId));
      }
      const productsQuery = query(collection(db, "products"), ...productsQueryConstraints);

      const invoicesQueryConstraints = [where("storeId", "==", storeId)];
      if (selectedCompanyId !== 'all') {
        invoicesQueryConstraints.push(where("companyId", "==", selectedCompanyId));
      }
      const invoicesQuery = query(collection(db, "companyInvoices"), ...invoicesQueryConstraints);
      
      const ordersQuery = query(collection(db, "orders"), where("storeId", "==", storeId));
      const companyReturnsQuery = query(collection(db, "companyReturns"), where("storeId", "==", storeId));
      
      const [productsSnap, invoicesSnap, ordersSnap, companyReturnsSnap] = await Promise.all([
        getDocsOrEmitError(productsQuery, 'products'),
        getDocsOrEmitError(invoicesQuery, 'companyInvoices'),
        getDocsOrEmitError(ordersQuery, 'orders'),
        getDocsOrEmitError(companyReturnsQuery, 'companyReturns'),
      ]);

      const allProducts = productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product));
      const allInvoices = invoicesSnap.docs.map(i => i.data() as CompanyInvoice);
      const allOrders = ordersSnap.docs.map(o => o.data() as Order);
      const allCompanyReturns = companyReturnsSnap.docs.map(cr => cr.data() as CompanyReturn);


      const filteredStartDate = dateRange?.from ? startOfDay(dateRange.from) : startOfMonth(new Date());
      const filteredEndDate = dateRange?.to ? endOfDay(dateRange.to) : endOfMonth(new Date());
      
      const companyProductIds = selectedCompanyId === 'all' ? null : new Set(allProducts.map(p => p.id));

      const filteredInvoices = allInvoices.filter(i => 
        isWithinInterval(new Date(i.date), { start: filteredStartDate, end: filteredEndDate })
      );
      const filteredOrders = allOrders.filter(o => 
        isWithinInterval(new Date(o.date), { start: filteredStartDate, end: filteredEndDate }) &&
        (!companyProductIds || o.items.some(item => companyProductIds.has(item.productId)))
      );
       const filteredCompanyReturns = allCompanyReturns.filter(cr =>
        isWithinInterval(new Date(cr.date), { start: filteredStartDate, end: filteredEndDate }) &&
        (!companyProductIds || cr.items.some(item => companyProductIds.has(item.productId)))
      );

      const calculateStockInfo = (items: { product: Product, quantity: number, type: 'fresh' | 'damage' | 'expire'}[]): StockInfo => {
        const info: StockInfo = {
            fresh: { cartons: 0, boxes: 0, value: 0 },
            damage: { cartons: 0, boxes: 0, value: 0 },
            expire: { cartons: 0, boxes: 0, value: 0 },
            total: { cartons: 0, boxes: 0, value: 0 }
        };

        const productQuantities: Record<string, { fresh: number, damage: number, expire: number }> = {};

        items.forEach(item => {
            if (!productQuantities[item.product.id]) {
                productQuantities[item.product.id] = { fresh: 0, damage: 0, expire: 0 };
            }
            productQuantities[item.product.id][item.type] += item.quantity;
            info[item.type].value += item.quantity * (item.product.purchasePrice || 0);
            info.total.value += item.quantity * (item.product.purchasePrice || 0);
        });

        Object.entries(productQuantities).forEach(([productId, quantities]) => {
            const product = allProducts.find(p => p.id === productId);
            if (!product) return;
            const bpc = product.boxesPerCarton > 0 ? product.boxesPerCarton : 1;
            
            for (const type of ['fresh', 'damage', 'expire'] as const) {
                const totalBoxesForType = quantities[type];
                info[type].cartons += Math.floor(totalBoxesForType / bpc);
                info[type].boxes += totalBoxesForType % bpc;
            }
        });
        
        info.total.cartons = info.fresh.cartons + info.damage.cartons + info.expire.cartons;
        info.total.boxes = info.fresh.boxes + info.damage.boxes + info.expire.boxes;

        return info;
      };

      const totalStock = calculateStockInfo(allProducts.flatMap(p => [
          { product: p, quantity: p.stock?.fresh || 0, type: 'fresh' },
          { product: p, quantity: p.stock?.damage || 0, type: 'damage' },
          { product: p, quantity: p.stock?.expire || 0, type: 'expire' }
      ]));
      
      const todayReceivedItems = filteredInvoices.flatMap(inv => inv.items.map(i => ({ product: allProducts.find(p => p.id === i.productId)!, quantity: i.totalBoxes, type: 'fresh' as const }))).filter(i => i.product);
      const todayReceived = calculateStockInfo(todayReceivedItems);
      
      const dispatchedItems = filteredOrders.flatMap(ord => ord.items.map(i => ({ product: allProducts.find(p => p.id === i.productId)!, quantity: i.totalBoxes || 0, type: 'fresh' as const }))).filter(i => i.product);
      
      const todayDispatchedBoxes = dispatchedItems.reduce((sum, item) => sum + item.quantity, 0);
      let dispatchedCartons = 0;
      let dispatchedRemainingBoxes = 0;
      
      const productQuantitiesDispatch: Record<string, number> = {};
      dispatchedItems.forEach(item => {
          productQuantitiesDispatch[item.product.id] = (productQuantitiesDispatch[item.product.id] || 0) + item.quantity;
      });

      Object.entries(productQuantitiesDispatch).forEach(([productId, quantity]) => {
          const product = allProducts.find(p => p.id === productId);
          if (product && product.boxesPerCarton > 0) {
              dispatchedCartons += Math.floor(quantity / product.boxesPerCarton);
              dispatchedRemainingBoxes += quantity % product.boxesPerCarton;
          } else {
              dispatchedRemainingBoxes += quantity;
          }
      });
      
      const todayClosing: StockInfo = {
          fresh: { cartons: totalStock.fresh.cartons + todayReceived.fresh.cartons, boxes: totalStock.fresh.boxes + todayReceived.fresh.boxes, value: totalStock.fresh.value + todayReceived.fresh.value },
          damage: { cartons: totalStock.damage.cartons, boxes: totalStock.damage.boxes, value: totalStock.damage.value },
          expire: { cartons: totalStock.expire.cartons, boxes: totalStock.expire.boxes, value: totalStock.expire.value },
          total: { cartons: 0, boxes: 0, value: 0}
      };
      todayClosing.total.cartons = todayClosing.fresh.cartons + todayClosing.damage.cartons + todayClosing.expire.cartons;
      todayClosing.total.boxes = todayClosing.fresh.boxes + todayClosing.damage.boxes + todayClosing.expire.boxes;
      todayClosing.total.value = todayClosing.fresh.value + todayClosing.damage.value + todayClosing.expire.value;


      const cumulativeSales = calculateStockInfo(dispatchedItems);
      
      const returnsFromSdItems: { product: Product, quantity: number, type: ReturnedItem['stockType']}[] = filteredOrders.flatMap(o => o.returnedItems || []).map(ri => ({
          product: allProducts.find(p => p.id === ri.productId)!,
          quantity: ri.returnedQuantity,
          type: ri.stockType
      })).filter(i => i.product);

      const returnsToCompanyItems: { product: Product, quantity: number, type: 'fresh' | 'damage' | 'expire'}[] = filteredCompanyReturns.flatMap(cr => cr.items.map(i => ({
        product: allProducts.find(p => p.id === i.productId)!,
        quantity: i.totalBoxes,
        type: i.stockType,
      }))).filter(i => i.product);

      setStats({
        totalStock,
        todayReceived,
        todayClosing,
        cumulativeSales,
        todayDispatched: { cartons: dispatchedCartons, boxes: dispatchedRemainingBoxes },
        returnsFromSd: calculateStockInfo(returnsFromSdItems),
        returnsToCompany: calculateStockInfo(returnsToCompanyItems),
      });

    } catch (error: any) {
      if (!(error instanceof FirestorePermissionError)) {
          console.error("Error fetching WM overview stats:", error);
          toast({ title: "Error", description: "Could not fetch dashboard statistics.", variant: "destructive" });
      }
    }
    setIsLoading(false);
  }, [toast, currentUser, selectedCompanyId, dateRange]);


  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const returnsData = returnTypeFilter === 'from_sd' ? stats?.returnsFromSd : stats?.returnsToCompany;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-3">
            <ColoredIcon icon={Activity} color="bold-purple" size="lg" />
            <div>
              <h1 className="text-2xl font-bold">Warehouse Dashboard</h1>
              <p className="text-muted-foreground">
                Overview for store: {currentUser?.assignedStoreNames?.[0] || 'N/A'}
              </p>
            </div>
        </div>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
                <Label>Filter by Company</Label>
                <Select onValueChange={setSelectedCompanyId} value={selectedCompanyId}>
                    <SelectTrigger>
                        <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder="All Companies" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Companies</SelectItem>
                        {allCompanies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
        </CardContent>
      </Card>


      {isLoading || !stats ? (
        <div className="flex items-center justify-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="ml-3 text-lg">Loading statistics...</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
            <StockDetailCard title="Total Stock in Warehouse" data={stats.totalStock} icon={Archive} color="teal" onClick={() => setActiveView('total-stock')} />
            <StatCard 
                title="Today Dispatched Stock" 
                value={`${stats.todayDispatched.cartons} C, ${stats.todayDispatched.boxes} B`} 
                icon={ShoppingCart} 
                color="orange" 
                description="Units sent out today based on orders" 
                onClick={() => setActiveView('dispatched-stock')}
            />
            <StockDetailCard title="Today Received Stock" data={stats.todayReceived} icon={ArrowDownToDot} color="blue" hideExpire={true} onClick={() => setActiveView('received-stock')} />
            <StockDetailCard title="Today Closing Stock" data={stats.todayClosing} icon={Package} color="rose" onClick={() => setActiveView('closing-stock')}/>
            <StockDetailCard title="Cumulative Sales" data={stats.cumulativeSales} icon={TrendingUp} color="lime" hideDamage={true} hideExpire={true} onClick={() => setActiveView('cumulative-sales')}/>
             
            <Card className={cn("shadow-neumorphic-out hover:shadow-lg transition-shadow", "bg-gentle-peach")} onClick={() => setActiveView('returns')}>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-base font-medium flex items-center">
                        <Undo2 className={cn("mr-2 h-5 w-5", `text-gentle-peach`)} />
                        Returns (Qty & Value)
                    </CardTitle>
                     <RadioGroup value={returnTypeFilter} onValueChange={(v) => setReturnTypeFilter(v as any)} className="flex gap-2">
                        <Label htmlFor="from_sd" className="text-xs flex items-center gap-1 cursor-pointer"><RadioGroupItem value="from_sd" id="from_sd" /> From SD</Label>
                        <Label htmlFor="to_company" className="text-xs flex items-center gap-1 cursor-pointer"><RadioGroupItem value="to_company" id="to_company" /> To Company</Label>
                    </RadioGroup>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                    {returnsData ? (
                        <>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                                <span className="font-medium text-muted-foreground">Fresh Stock:</span>
                                <span className="text-center">{returnsData.fresh.cartons} C, {returnsData.fresh.boxes} B</span>
                                <span className="text-right">Rs. {returnsData.fresh.value.toLocaleString()}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                                <span className="font-medium text-muted-foreground">Damaged Stock:</span>
                                <span className="text-center">{returnsData.damage.cartons} C, {returnsData.damage.boxes} B</span>
                                <span className="text-right">Rs. {returnsData.damage.value.toLocaleString()}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                                <span className="font-medium text-muted-foreground">Expired Stock:</span>
                                <span className="text-center">{returnsData.expire.cartons} C, {returnsData.expire.boxes} B</span>
                                <span className="text-right">Rs. {returnsData.expire.value.toLocaleString()}</span>
                            </div>
                            <div className="border-t my-2"></div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                                <span className="font-medium text-muted-foreground">Total:</span>
                                <span className="text-center">{returnsData.total.cartons} C, {returnsData.total.boxes} B</span>
                                <span className="text-right">Rs. {returnsData.total.value.toLocaleString()}</span>
                            </div>
                        </>
                    ) : (
                        <p>No return data available.</p>
                    )}
                </CardContent>
            </Card>
        </div>
      )}
    </div>
  );
}
