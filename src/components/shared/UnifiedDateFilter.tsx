
"use client";
import React, { useState, useEffect } from 'react';
import type { DateRange } from "react-day-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarIcon } from 'lucide-react';
import { Calendar } from "@/components/ui/calendar";
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { format, startOfDay, endOfDay, startOfMonth, endOfMonth, startOfYear, endOfYear, getYear, getMonth } from 'date-fns';

interface UnifiedDateFilterProps {
    dateRange?: DateRange;
    setDateRange: (dateRange: DateRange | undefined) => void;
    defaultFilterType?: 'day' | 'range' | 'month' | 'year';
}

export default function UnifiedDateFilter({ dateRange, setDateRange, defaultFilterType = 'month' }: UnifiedDateFilterProps) {
    const [filterType, setFilterType] = useState(defaultFilterType);
    const [selectedYear, setSelectedYear] = useState<number>(getYear(dateRange?.from || new Date()));
    const [selectedMonth, setSelectedMonth] = useState<number>(getMonth(dateRange?.from || new Date()));
    
    const years = Array.from({ length: 10 }, (_, i) => getYear(new Date()) - i);
    const months = Array.from({ length: 12 }, (_, i) => ({ value: i, name: format(new Date(0, i), 'MMMM') }));

    useEffect(() => {
        let from, to;
        switch (filterType) {
            case 'day':
                if (dateRange?.from) {
                    from = startOfDay(dateRange.from);
                    to = endOfDay(dateRange.from);
                }
                break;
            case 'month':
                from = startOfMonth(new Date(selectedYear, selectedMonth));
                to = endOfMonth(from);
                break;
            case 'year':
                from = startOfYear(new Date(selectedYear, 0));
                to = endOfYear(from);
                break;
            case 'range':
                // For range, the user selects directly, so we don't auto-set it here
                // unless it's the initial load.
                if (dateRange?.from && dateRange.to) {
                   from = startOfDay(dateRange.from);
                   to = endOfDay(dateRange.to);
                }
                break;
        }
        if (from && to) {
            setDateRange({ from, to });
        }
    }, [filterType, selectedYear, selectedMonth, setDateRange]);


    return (
        <div className="space-y-2">
            <Label>Filter by Date</Label>
            <Tabs value={filterType} onValueChange={(v) => setFilterType(v as any)}>
                <TabsList className="grid w-full grid-cols-4">
                    <TabsTrigger value="day">Day</TabsTrigger>
                    <TabsTrigger value="range">Range</TabsTrigger>
                    <TabsTrigger value="month">Month</TabsTrigger>
                    <TabsTrigger value="year">Year</TabsTrigger>
                </TabsList>
                
                <TabsContent value="day" className="pt-2">
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal neumorphic-button", !dateRange?.from && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {dateRange?.from ? format(dateRange.from, "PPP") : <span>Pick a day</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                mode="single"
                                selected={dateRange?.from}
                                onSelect={(day) => setDateRange(day ? { from: day, to: day } : undefined)}
                            />
                        </PopoverContent>
                    </Popover>
                </TabsContent>

                <TabsContent value="range" className="pt-2">
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal neumorphic-button", !dateRange && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {dateRange?.from ? (dateRange.to ? `${format(dateRange.from, "LLL dd, y")} - ${format(dateRange.to, "LLL dd, y")}` : format(dateRange.from, "LLL dd, y")) : <span>Pick a date range</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                mode="range"
                                selected={dateRange}
                                onSelect={setDateRange}
                                numberOfMonths={2}
                            />
                        </PopoverContent>
                    </Popover>
                </TabsContent>

                <TabsContent value="month" className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
                        <SelectTrigger className="neumorphic-button"><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                        <SelectContent>
                            {years.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
                        <SelectTrigger className="neumorphic-button"><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                        <SelectContent>
                            {months.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </TabsContent>

                 <TabsContent value="year" className="grid grid-cols-1 gap-4 pt-2">
                     <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
                        <SelectTrigger className="neumorphic-button"><CalendarIcon className="mr-2 h-4 w-4" /><SelectValue/></SelectTrigger>
                        <SelectContent>
                            {years.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </TabsContent>
            </Tabs>
        </div>
    );
}

    