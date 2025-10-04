
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ShoppingBag, Loader2, Download, User, MapPin } from 'lucide-react';
import type { Order, UserProfile, Area, SubDistributor, Product } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { useAuth } from '@/hooks/useAuth';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

interface OrderReportTabProps {
  storeId: string;
  dateRange?: DateRange;
  companyId?: string;
}

export default function OrderReportTab({ storeId, dateRange, companyId }: OrderReportTabProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tsos, setTsos] = useState<UserProfile[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTso, setSelectedTso] = useState('all');
  const [selectedArea, setSelectedArea] = useState('all');

  useEffect(() => {
    if (!currentUser || !storeId) return;

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const ordersQuery = query(
          collection(db, "orders"),
          where("storeId", "==", storeId)
        );
        
        const [ordersSnapshot, usersSnapshot, areasSnapshot, sdsSnapshot, productsSnapshot] = await Promise.all([
            getDocs(ordersQuery),
            getDocs(query(collection(db, "users"), where("role", "==", "tso"))),
            getDocs(collection(db, "areas")),
            getDocs(collection(db, "sds")),
            getDocs(collection(db, "products"))
        ]);

        const fetchedOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
        setOrders(fetchedOrders.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
        setTsos(usersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
        setSds(sdsSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as SubDistributor)));
        setProducts(productsSnapshot.docs.map(p => ({id: p.id, ...p.data()} as Product)));

      } catch (error) {
        console.error("Error fetching orders for report:", error);
        toast({ title: "Error", description: "Could not fetch report data for this store.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser, storeId]);
  
  const filteredOrders = useMemo(() => {
    const companyProductIds = companyId ? products.filter(p => p.companyId === companyId).map(p => p.id) : null;

    return orders.filter(order => {
      const orderDate = new Date(order.date);
      const matchesSearch = (order.sdName || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesTso = selectedTso === 'all' || order.tsoId === selectedTso;
      
      const sdAreaId = sds.find(s => s.id === order.sdId)?.areaId;
      const matchesArea = selectedArea === 'all' || sdAreaId === selectedArea;

      const matchesDate = dateRange?.from && dateRange?.to ? isWithinInterval(orderDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to) }) : true;

      const matchesCompany = !companyProductIds || order.items.some(item => companyProductIds.includes(item.productId));

      return matchesSearch && matchesTso && matchesArea && matchesDate && matchesCompany;
    });
  }, [orders, products, searchTerm, selectedTso, selectedArea, dateRange, sds, companyId]);

  const totalOrders = filteredOrders.length;
  const totalOrderValue = filteredOrders.reduce((sum, d) => sum + d.totalAmount, 0);

  const ordersByTso = useMemo(() => {
    return filteredOrders.reduce((acc, order) => {
      const tsoName = order.tsoName || order.tsoId || 'Unknown TSO';
      if (!acc[tsoName]) {
          acc[tsoName] = { count: 0, totalValue: 0 };
      }
      acc[tsoName].count++;
      acc[tsoName].totalValue += order.totalAmount;
      return acc;
    }, {} as Record<string, { count: number, totalValue: number }>);
  }, [filteredOrders]);

  const handleDownloadPdf = async () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    const dateTitle = dateRange?.from && dateRange?.to ? `${format(dateRange.from, 'PP')} to ${format(dateRange.to, 'PP')}` : 'All Time';
    await addHeaderWithLogo(doc, `Order Summary Report - ${dateTitle}`);
    
    const summaryText = [
        `TSO: ${selectedTso === 'all' ? 'All TSOs' : tsos.find(b => b.uid === selectedTso)?.displayName || 'N/A'}`,
        `Area: ${selectedArea === 'all' ? 'All Areas' : areas.find(a => a.id === selectedArea)?.name || 'N/A'}`,
        `Total Orders (Filtered): ${totalOrders}`,
        `Total Value (Filtered): Rs. ${totalOrderValue.toFixed(2)}`
    ];
    doc.setFontSize(10);
    doc.text(summaryText, 14, 50);
    
    (doc as any).autoTable({
        head: [['S.No.', 'TSO Name', 'Number of Orders', 'Total Value Ordered (Rs.)']],
        body: Object.entries(ordersByTso).map(([name, data], i) => [
            i + 1,
            name,
            data.count,
            data.totalValue.toFixed(2)
        ]),
        startY: 75,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        columnStyles: {
            0: { cellWidth: 10 },
        },
        didDrawPage: () => addReportFooter(doc),
    });

    addReportFooter(doc);
    doc.save('Order_Report.pdf');
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading order report...</p></div>;
  }

  return (
    <Card id="order-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              <ShoppingBag className="mr-2 h-5 w-5 text-primary" /> Order Summary
            </CardTitle>
            <CardDescription>Overview of ordering activities.</CardDescription>
          </div>
          <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline" disabled={Object.keys(ordersByTso).length === 0}>
            <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 no-print">
          <Input 
            placeholder="Search by SD name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Select value={selectedTso} onValueChange={setSelectedTso}>
            <SelectTrigger>
                <User className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by TSO" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All TSOs</SelectItem>
                {tsos.map(d => (
                    <SelectItem key={d.uid} value={d.uid}>{d.displayName}</SelectItem>
                ))}
            </SelectContent>
          </Select>
           <Select value={selectedArea} onValueChange={setSelectedArea}>
            <SelectTrigger>
                <MapPin className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Filter by area" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Areas</SelectItem>
                {areas.map(area => (
                    <SelectItem key={area.id} value={area.id}>{area.name}</SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Orders (Filtered)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-primary">{totalOrders}</p>
                </CardContent>
            </Card>
            <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-medium">Total Value (Filtered)</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold text-accent">Rs. {totalOrderValue.toFixed(2)}</p>
                </CardContent>
            </Card>
        </div>

        <div>
            <h3 className="text-lg font-semibold mb-2">Orders by TSO</h3>
            {Object.keys(ordersByTso).length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No order data found for the selected filters.</p>
            ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>TSO Name</TableHead>
                        <TableHead className="text-right">Number of Orders</TableHead>
                        <TableHead className="text-right">Total Value Ordered (Rs.)</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {Object.entries(ordersByTso).map(([name, data]) => (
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
