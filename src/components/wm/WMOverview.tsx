
"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Archive, ArrowDownToDot, Package, ShoppingCart, TrendingUp, Loader2, Activity, Building2, Undo2 } from 'lucide-react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Product, CompanyInvoice, Order, Company } from '@/types';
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
  returns: { quantity: number; value: number; };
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

export default function WMOverview({ setActiveView }: { setActiveView: (view: string) => void; }) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [allCompanies, setAllCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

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

      const invoicesQuery = query(collection(db, "companyInvoices"), where("storeId", "==", storeId));
      const ordersQuery = query(collection(db, "orders"), where("storeId", "==", storeId));
      
      const [productsSnap, invoicesSnap, ordersSnap] = await Promise.all([
        getDocsOrEmitError(productsQuery, 'products'),
        getDocsOrEmitError(invoicesQuery, 'companyInvoices'),
        getDocsOrEmitError(ordersQuery, 'orders'),
      ]);

      const allProducts = productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product));
      const allInvoices = invoicesSnap.docs.map(i => i.data() as CompanyInvoice);
      const allOrders = ordersSnap.docs.map(o => o.data() as Order);

      const filteredStartDate = dateRange?.from ? startOfDay(dateRange.from) : startOfMonth(new Date());
      const filteredEndDate = dateRange?.to ? endOfDay(dateRange.to) : endOfMonth(new Date());
      
      const companyProductIds = selectedCompanyId === 'all' ? null : new Set(allProducts.map(p => p.id));

      const filteredInvoices = allInvoices.filter(i => 
        isWithinInterval(new Date(i.date), { start: filteredStartDate, end: filteredEndDate }) &&
        (!companyProductIds || i.companyId === selectedCompanyId)
      );
      const filteredOrders = allOrders.filter(o => 
        isWithinInterval(new Date(o.date), { start: filteredStartDate, end: filteredEndDate }) &&
        (!companyProductIds || o.items.some(item => companyProductIds.has(item.productId)))
      );
      
      const calculateStockInfo = (items: (Product | { item: CompanyInvoiceItem | OrderItem, product: Product })[]): StockInfo => {
          const info: StockInfo = {
              fresh: { cartons: 0, boxes: 0, value: 0 },
              damage: { cartons: 0, boxes: 0, value: 0 },
              expire: { cartons: 0, boxes: 0, value: 0 },
              total: { cartons: 0, boxes: 0, value: 0 }
          };
          items.forEach(data => {
            let product: Product;
            let boxes: number;
            let stockType: 'fresh' | 'damage' | 'expire' = 'fresh';

            if ('stock' in data) { // It's a Product object
                product = data;
                info.fresh.boxes += product.stock?.fresh || 0;
                info.damage.boxes += product.stock?.damage || 0;
                info.expire.boxes += product.stock?.expire || 0;
            } else { // It's an item from an order or invoice
                product = data.product;
                boxes = (data.item as any).totalBoxes || 0;
                // Assuming received/dispatched stock is 'fresh'
                info.fresh.boxes += boxes;
            }
          });

          // Convert boxes to cartons and calculate values
          for (const type of ['fresh', 'damage', 'expire'] as const) {
              let totalBoxesForType = info[type].boxes;
              let totalValueForType = 0;
              allProducts.forEach(p => {
                  const boxesOfTypeInProduct = (p.stock && p.stock[type]) || 0;
                   if (items.some(item => ('productId' in item && item.productId === p.id) || ('id' in item && item.id === p.id))) {
                      totalValueForType += boxesOfTypeInProduct * (p.purchasePrice || 0);
                  }
              });
              
              const cartons = Math.floor(totalBoxesForType / (allProducts[0]?.boxesPerCarton || 1));
              const remainingBoxes = totalBoxesForType % (allProducts[0]?.boxesPerCarton || 1);
              info[type] = { cartons, boxes: remainingBoxes, value: totalValueForType };

              info.total.cartons += cartons;
              info.total.boxes += remainingBoxes;
              info.total.value += totalValueForType;
          }

          return info;
      };

      const totalStock = calculateStockInfo(allProducts);
      const todayReceivedItems = filteredInvoices.flatMap(inv => inv.items.map(i => ({ item: i, product: allProducts.find(p => p.id === i.productId)! })));
      const todayReceived = calculateStockInfo(todayReceivedItems.filter(i => i.product));
      
      const dispatchedItems = filteredOrders.flatMap(ord => ord.items.map(i => ({ item: i, product: allProducts.find(p => p.id === i.productId)! }))).filter(i => i.product);
      
      let totalDispatchedBoxes = 0;
      
      dispatchedItems.forEach(({ item, product }) => {
          totalDispatchedBoxes += item.totalBoxes || 0;
      });

      const avgBoxesPerCarton = allProducts.length > 0 ? allProducts.reduce((sum, p) => sum + (p.boxesPerCarton || 1), 0) / allProducts.length : 1;
      const totalDispatchedCartons = Math.floor(totalDispatchedBoxes / avgBoxesPerCarton);
      const remainingDispatchedBoxes = totalDispatchedBoxes % avgBoxesPerCarton;
      
      const todayClosing: StockInfo = {
          fresh: { cartons: totalStock.fresh.cartons + todayReceived.fresh.cartons, boxes: totalStock.fresh.boxes + todayReceived.fresh.boxes, value: totalStock.fresh.value + todayReceived.fresh.value },
          damage: { cartons: totalStock.damage.cartons, boxes: totalStock.damage.boxes, value: totalStock.damage.value },
          expire: { cartons: totalStock.expire.cartons, boxes: totalStock.expire.boxes, value: totalStock.expire.value },
          total: { cartons: 0, boxes: 0, value: 0}
      };
      todayClosing.total.cartons = todayClosing.fresh.cartons + todayClosing.damage.cartons + todayClosing.expire.cartons;
      todayClosing.total.boxes = todayClosing.fresh.boxes + todayClosing.damage.boxes + todayClosing.expire.boxes;
      todayClosing.total.value = todayClosing.fresh.value + todayClosing.damage.value + todayClosing.expire.value;


      const cumulativeSalesOrders = selectedCompanyId === 'all' ? allOrders : allOrders.filter(o => !companyProductIds || o.items.some(item => companyProductIds.has(item.productId)));
      const cumulativeSales = calculateStockInfo(cumulativeSalesOrders.flatMap(ord => ord.items.map(i => ({ item: i, product: allProducts.find(p => p.id === i.productId)! }))).filter(i => i.product));
      
      const returns = filteredOrders.reduce((acc, order) => {
        (order.returnedItems || []).forEach(item => {
            acc.quantity += item.returnedQuantity;
            acc.value += item.returnedQuantity * item.unitPrice;
        });
        return acc;
      }, { quantity: 0, value: 0 });

      setStats({
        totalStock,
        todayReceived,
        todayClosing,
        cumulativeSales,
        todayDispatched: { cartons: totalDispatchedCartons, boxes: remainingDispatchedBoxes },
        returns,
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
            <StockDetailCard title="Today Received Stock" data={stats.todayReceived} icon={ArrowDownToDot} color="blue" hideExpire={true} hideDamage={true} onClick={() => setActiveView('received-stock')} />
            <StockDetailCard title="Today Closing Stock" data={stats.todayClosing} icon={Package} color="rose" onClick={() => setActiveView('closing-stock')}/>
            <StockDetailCard title="Cumulative Sales" data={stats.cumulativeSales} icon={TrendingUp} color="lime" hideDamage={true} hideExpire={true} onClick={() => setActiveView('cumulative-sales')}/>
            <StatCard 
                title="Returns (Qty & Value)"
                value={`Rs. ${stats.returns.value.toLocaleString()}`}
                icon={Undo2} 
                description={`${stats.returns.quantity} items returned`}
                color="gentle-peach"
            />
        </div>
      )}
    </div>
  );
}
