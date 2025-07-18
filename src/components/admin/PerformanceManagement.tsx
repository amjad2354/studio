"use client";
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TrendingUp, UserCheck, Calendar } from 'lucide-react';
import OrderBookerPerformanceTab from './reports/OrderBookerPerformanceTab';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DateRange } from "react-day-picker";
import { getYear, getMonth, format, startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';

export default function PerformanceManagement() {
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [selectedYear, setSelectedYear] = useState<number>(getYear(new Date()));
  const [selectedMonth, setSelectedMonth] = useState<number>(getMonth(new Date()));
  const [filterType, setFilterType] = useState('month');

  const years = Array.from({ length: 5 }, (_, i) => getYear(new Date()) - i);
  const months = Array.from({ length: 12 }, (_, i) => ({ value: i, name: format(new Date(0, i), 'MMMM') }));

  useEffect(() => {
    if (filterType === 'month') {
        const from = startOfMonth(new Date(selectedYear, selectedMonth));
        const to = endOfMonth(new Date(selectedYear, selectedMonth));
        setDateRange({ from, to });
    }
  }, [selectedYear, selectedMonth, filterType]);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <TrendingUp className="mr-2 h-6 w-6 text-primary" /> Performance Reports
        </CardTitle>
        <CardDescription>Analyze performance metrics for your team for a selected period.</CardDescription>
        <Tabs value={filterType} onValueChange={setFilterType} className="pt-4">
            <TabsList>
                <TabsTrigger value="month">Month & Year</TabsTrigger>
                <TabsTrigger value="range">Date Range</TabsTrigger>
            </TabsList>
            <TabsContent value="month" className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
                    <SelectTrigger><Calendar className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                    <SelectContent>
                        {years.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
                    </SelectContent>
                </Select>
                <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
                    <SelectTrigger><Calendar className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                    <SelectContent>
                        {months.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </TabsContent>
            <TabsContent value="range" className="pt-2">
                 <Popover>
                    <PopoverTrigger asChild>
                      <Button id="date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !dateRange && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}</> : format(dateRange.from, "LLL dd, y")) : <span>Pick a date range</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} />
                    </PopoverContent>
                  </Popover>
            </TabsContent>
        </Tabs>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="order-booker" className="w-full">
          <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-5 mb-6">
            <TabsTrigger value="order-booker" className="flex items-center gap-2">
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
