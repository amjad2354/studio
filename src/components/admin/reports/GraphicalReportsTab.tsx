
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, PieChart } from 'lucide-react';
import type { Order, Product, Company } from '@/types';
import { collection, getDocs, query, where, QueryConstraint } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { isWithinInterval, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { Pie, Cell, ResponsiveContainer, PieChart as RechartsPieChart, Legend } from "recharts";

interface GraphicalReportsTabProps {
  dateRange?: DateRange;
  storeId?: string;
  companyId?: string;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#AF19FF', '#FF19AF'];

export default function GraphicalReportsTab({ dateRange, storeId, companyId }: GraphicalReportsTabProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const queryConstraints: QueryConstraint[] = [];
      if (storeId) {
        queryConstraints.push(where("storeId", "==", storeId));
      }

      const ordersQuery = query(collection(db, "orders"), ...queryConstraints);
      
      const [ordersSnapshot, productsSnapshot, companiesSnapshot] = await Promise.all([
          getDocs(ordersQuery),
          getDocs(collection(db, "products")),
          getDocs(collection(db, "companies"))
      ]);

      setOrders(ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      setProducts(productsSnapshot.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
      setCompanies(companiesSnapshot.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
    } catch (error) {
      toast({ title: "Error", description: "Could not fetch report data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser, storeId]);
  
  useEffect(() => {
      fetchData();
  }, [fetchData]);

  const filteredOrders = useMemo(() => {
    const companyProductIds = companyId ? products.filter(p => p.companyId === companyId).map(p => p.id) : null;
    return orders.filter(order => {
      const orderDate = new Date(order.date);
      const matchesDate = dateRange?.from && dateRange?.to ? isWithinInterval(orderDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;
      const matchesCompany = !companyProductIds || order.items.some(item => companyProductIds.includes(item.productId));
      return matchesDate && matchesCompany;
    });
  }, [orders, products, dateRange, companyId]);

  const salesByCompanyData = useMemo(() => {
    const sales: Record<string, number> = {};
    filteredOrders.forEach(order => {
      order.items.forEach(item => {
        const product = products.find(p => p.id === item.productId);
        if (product) {
          const companyName = companies.find(c => c.id === product.companyId)?.name || 'Unknown Company';
          sales[companyName] = (sales[companyName] || 0) + item.netAmount;
        }
      });
    });
    return Object.entries(sales).map(([name, value]) => ({ name, value }));
  }, [filteredOrders, products, companies]);

  if (isLoading) {
    return <div className="flex items-center justify-center h-96"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center"><PieChart className="mr-2 h-5 w-5 text-primary"/> Sales by Company</CardTitle>
          <CardDescription>Breakdown of total sales value by supplier company for the selected period.</CardDescription>
        </CardHeader>
        <CardContent>
          {salesByCompanyData.length > 0 ? (
            <ChartContainer config={{}} className="mx-auto aspect-square h-[300px]">
              <RechartsPieChart>
                <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                <Pie data={salesByCompanyData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                  {salesByCompanyData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Legend />
              </RechartsPieChart>
            </ChartContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-muted-foreground">No sales data to display for this period.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
