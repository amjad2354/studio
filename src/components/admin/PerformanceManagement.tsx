
"use client";
import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TrendingUp, UserCheck } from 'lucide-react';
import OrderBookerPerformanceTab from './reports/OrderBookerPerformanceTab';
import type { DateRange } from "react-day-picker";
import { startOfMonth, endOfMonth } from 'date-fns';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';

export default function PerformanceManagement() {
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  
  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <TrendingUp className="mr-2 h-6 w-6 text-primary" /> Performance Reports
        </CardTitle>
        <CardDescription>Analyze performance metrics for your team for a selected period.</CardDescription>
        <div className="pt-4">
            <UnifiedDateFilter dateRange={dateRange} setDateRange={setDateRange} />
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="order-booker" className="w-full">
          <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-5 mb-6">
            <TabsTrigger value="order-booker" className="flex items-center gap-2" index={0}>
              <UserCheck className="h-4 w-4" /> Order Booker
            </TabsTrigger>
            {/* Add other performance tabs here in the future */}
          </TabsList>
          <TabsContent value="order-booker">
            <OrderBookerPerformanceTab dateRange={dateRange} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
