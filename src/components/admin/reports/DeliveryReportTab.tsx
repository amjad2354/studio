
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Truck, Loader2, Download, Calendar as CalendarIcon, User } from 'lucide-react';
import type { Delivery, UserProfile } from '@/types';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, isAfter, isBefore, startOfDay, endOfDay, isWithinInterval } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";

export default function DeliveryReportTab() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrderBooker, setSelectedOrderBooker] = useState('all');
  const [date, setDate] = useState<DateRange | undefined>();

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const deliveriesQuery = query(collection(db, "deliveries"), orderBy("date", "desc"));
        const deliveriesSnapshot = await getDocs(deliveriesQuery);
        const fetchedDeliveries = deliveriesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Delivery));
        setDeliveries(fetchedDeliveries);

        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnapshot = await getDocs(orderBookersQuery);
        setOrderBookers(orderBookersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));

      } catch (error) {
        console.error("Error fetching deliveries for report:", error);
        toast({ title: "Error", description: "Could not fetch report data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);
  
  const filteredDeliveries = deliveries.filter(delivery => {
    const deliveryDate = new Date(delivery.date);
    const matchesSearch = (delivery.shopName || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesOrderBooker = selectedOrderBooker === 'all' || delivery.orderBookerId === selectedOrderBooker;
    
    // Date filtering logic
    const fromDate = date?.from ? startOfDay(date.from) : null;
    const toDate = date?.to ? endOfDay(date.to) : null;
    let matchesDate = true;
    if (fromDate && toDate) {
      matchesDate = isWithinInterval(deliveryDate, { start: fromDate, end: toDate });
    } else if (fromDate) {
      matchesDate = isAfter(deliveryDate, fromDate);
    } else if (toDate) {
      matchesDate = isBefore(deliveryDate, toDate);
    }

    return matchesSearch && matchesOrderBooker && matchesDate;
  });


  const handleDownloadPdf = () => {
    const input = document.getElementById('delivery-report-card');
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');

      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
        elementsToHide.forEach(el => (el as HTMLElement).style.display = '');

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgProps = pdf.getImageProperties(imgData);
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save('Delivery_Report.pdf');
      });
    }
  };

  const totalDeliveries = filteredDeliveries.length;
  const totalDeliveryValue = filteredDeliveries.reduce((sum, d) => sum + d.totalAmount, 0);

  const deliveriesByOrderBooker = filteredDeliveries.reduce((acc, delivery) => {
    const orderBookerName = delivery.orderBookerName || delivery.orderBookerId || 'Unknown Order Booker';
    if (!acc[orderBookerName]) {
        acc[orderBookerName] = { count: 0, totalValue: 0 };
    }
    acc[orderBookerName].count++;
    acc[orderBookerName].totalValue += delivery.totalAmount;
    return acc;
  }, {} as Record<string, { count: number, totalValue: number }>);

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading delivery report...</p></div>;
  }

  return (
    <Card id="delivery-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              <Truck className="mr-2 h-5 w-5 text-primary" /> Delivery Summary
            </CardTitle>
            <CardDescription>Overview of delivery activities.</CardDescription>
          </div>
          <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline">
            <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 no-print">
          <Input 
            placeholder="Search by shop name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Select value={selectedOrderBooker} onValueChange={setSelectedOrderBooker}>
            <SelectTrigger>
                <User className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by order booker" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Order Bookers</SelectItem>
                {orderBookers.map(d => (
                    <SelectItem key={d.uid} value={d.uid}>{d.displayName}</SelectItem>
                ))}
            </SelectContent>
          </Select>
           <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "justify-start text-left font-normal",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "LLL dd, y")} -{" "}
                      {format(date.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date range</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={setDate}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Deliveries (Filtered)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-primary">{totalDeliveries}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Value (Filtered)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-accent">Rs. {totalDeliveryValue.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Deliveries by Order Booker</h3>
            {Object.keys(deliveriesByOrderBooker).length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No delivery data found for the selected filters.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Order Booker Name</TableHead>
                        <TableHead className="text-right">Number of Deliveries</TableHead>
                        <TableHead className="text-right">Total Value Delivered (Rs.)</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {Object.entries(deliveriesByOrderBooker).map(([name, data]) => (
                        <TableRow key={name}>
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell className="text-right">{data.count}</TableCell>
                        <TableCell className="text-right">{data.totalValue.toFixed(2)}</TableCell>
                        </TableRow>
                    ))}
                    </TableBody>
                </Table>
            </div>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
