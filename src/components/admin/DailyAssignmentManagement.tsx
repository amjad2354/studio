

"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Route, Loader2, Calendar as CalendarIcon, UserSquare, ClipboardList, FileBarChart2, Printer, Download, Landmark, FileBadge, Truck, Globe, Locate, Milestone, Map as MapIcon, ShoppingCart as ShoppingCartIcon, MapPin } from 'lucide-react';
import type { UserProfile, Area, DeliveryMan, DeliveryManAssignment, Product, Order, Store, ReturnedItem, SubDistributor, Region, Zone, Territory, Town, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, isValid, startOfDay, endOfDay, isSameDay, isWithinInterval } from "date-fns";
import { cn } from "@/lib/utils";
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, Timestamp, query, where, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '../ui/scroll-area';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { Input } from '../ui/input';

interface BillingData {
    orders: Order[];
    totals: {
        totalAmount: number;
        amountPaid: number;
        outstanding: number;
        totalReturnValue: number;
        returnedCartons: number;
        returnedBoxes: number;
        previousBalance: number;
    };
    productSummary: {
      productId: string;
      productName: string;
      totalBoxes: number;
    }[];
}

interface FilterState {
    regionId: string;
    zoneId: string;
    areaId: string;
    territoryId: string;
    townId: string;
    sdId: string;
}

export default function DailyAssignmentManagement() {
  const [deliveryManAssignments, setDeliveryManAssignments] = useState<DeliveryManAssignment[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [deliveryMen, setDeliveryMen] = useState<DeliveryMan[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  
  const [deliveryManDutyDate, setDeliveryManDutyDate] = useState<Date | undefined>(new Date());
  
  const [regions, setRegions] = useState<Region[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [towns, setTowns] = useState<Town[]>([]);

  // State for Delivery Man Assignment Dialog
  const [isDeliveryManDialogOpen, setIsDeliveryManDialogOpen] = useState(false);
  const [editingDeliveryManAssignment, setEditingDeliveryManAssignment] = useState<DeliveryManAssignment | null>(null);
  const [deliveryManFormData, setDeliveryManFormData] = useState<{ date: Date | undefined, deliveryManId: string, assignedOrderBookerIds: string[], assignedAreaIds: string[] }>({
    date: new Date(),
    deliveryManId: "",
    assignedOrderBookerIds: [],
    assignedAreaIds: [],
  });
  
  const [filters, setFilters] = useState<FilterState>({ regionId: 'all', zoneId: 'all', areaId: 'all', territoryId: 'all', townId: 'all', sdId: 'all' });
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [summaryData, setSummaryData] = useState({ totalCartons: 0, totalBoxes: 0 });


  // State for Reports Dialog
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [isReportLoading, setIsReportLoading] = useState(false);
  const [reportData, setReportData] = useState<{
    data: BillingData | null;
    assignment: DeliveryManAssignment | null;
  }>({ data: null, assignment: null });


  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [deliveryManAssignmentsSnap, usersSnap, areasSnap, deliveryMenSnap, productsSnap, companiesSnap, ordersSnap, sdsSnap, regionsSnap, zonesSnap, territoriesSnap, townsSnap] = await Promise.all([
        getDocs(collection(db, "deliveryManAssignments")),
        getDocs(query(collection(db, "users"), where("role", "==", "tso"))),
        getDocs(collection(db, "areas")),
        getDocs(collection(db, "deliveryMen")),
        getDocs(collection(db, "products")),
        getDocs(collection(db, "companies")),
        getDocs(query(collection(db, "orders"))),
        getDocs(collection(db, "sds")),
        getDocs(collection(db, "regions")),
        getDocs(collection(db, "zones")),
        getDocs(collection(db, "territories")),
        getDocs(collection(db, "towns")),
      ]);

      setDeliveryManAssignments(deliveryManAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DeliveryManAssignment)));
      setOrderBookers(usersSnap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      setAreas(areasSnap.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
      setDeliveryMen(deliveryMenSnap.docs.map(s => ({ id: s.id, ...s.data() } as DeliveryMan)));
      setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
      setCompanies(companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
      setOrders(ordersSnap.docs.map(o => ({ id: o.id, ...o.data() } as Order)));
      setSds(sdsSnap.docs.map(s => ({ id: s.id, ...s.data() } as SubDistributor)));
      setRegions(regionsSnap.docs.map(r => ({ id: r.id, ...r.data() } as Region)));
      setZones(zonesSnap.docs.map(z => ({ id: z.id, ...z.data() } as Zone)));
      setTerritories(territoriesSnap.docs.map(t => ({ id: t.id, ...t.data() } as Territory)));
      setTowns(townsSnap.docs.map(t => ({ id: t.id, ...t.data() } as Town)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch initial data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  const filteredDeliveryManAssignments = useMemo(() => {
    if (!deliveryManDutyDate) {
      return [];
    }
    const selectedDate = startOfDay(deliveryManDutyDate);
    return deliveryManAssignments.filter(a => isSameDay(new Date(a.date), selectedDate));
  }, [deliveryManAssignments, deliveryManDutyDate]);

  const selectedDeliveryManDetails = useMemo(() => {
    if (!deliveryManFormData.deliveryManId) return null;
    return deliveryMen.find(dm => dm.id === deliveryManFormData.deliveryManId);
  }, [deliveryManFormData.deliveryManId, deliveryMen]);

  const handleFilterChange = (filterName: keyof FilterState, value: string) => {
      setFilters(prev => {
          const newFilters = { ...prev, [filterName]: value };
          if (filterName === 'regionId') newFilters.zoneId = 'all';
          if (filterName === 'zoneId') newFilters.areaId = 'all';
          if (filterName === 'areaId') newFilters.territoryId = 'all';
          if (filterName === 'territoryId') newFilters.townId = 'all';
          if (filterName === 'townId') newFilters.sdId = 'all';
          return newFilters;
      });
  };
  
   const onShowSummary = () => {
        const dutyDate = deliveryManFormData.date;
        if (!dutyDate) {
            toast({ title: "Please select a duty date first.", variant: "destructive" });
            return;
        }

        const dateStart = startOfDay(dutyDate);
        const dateEnd = endOfDay(dutyDate);
        
        let filteredSds = sds;
        if (filters.regionId !== 'all') filteredSds = filteredSds.filter(sd => sd.regionId === filters.regionId);
        if (filters.zoneId !== 'all') filteredSds = filteredSds.filter(sd => sd.zoneId === filters.zoneId);
        if (filters.areaId !== 'all') filteredSds = filteredSds.filter(sd => sd.areaId === filters.areaId);
        if (filters.territoryId !== 'all') filteredSds = filteredSds.filter(sd => sd.territoryId === filters.territoryId);
        if (filters.townId !== 'all') filteredSds = filteredSds.filter(sd => sd.townId === filters.townId);
        if (filters.sdId !== 'all') filteredSds = filteredSds.filter(sd => sd.id === filters.sdId);
        
        const sdIds = filteredSds.map(s => s.id);
        
        const relevantOrders = orders.filter(order => 
            isWithinInterval(new Date(order.date), { start: dateStart, end: dateEnd }) &&
            sdIds.includes(order.sdId)
        );

        let totalCartons = 0;
        let totalBoxes = 0;

        relevantOrders.forEach(order => {
            order.items.forEach(item => {
                totalCartons += item.cartonQuantity || 0;
                totalBoxes += item.totalBoxes || 0;
            });
        });
        
        setSummaryData({ totalCartons, totalBoxes });
        setIsSummaryModalOpen(true);
    };


  // --- Delivery Man Assignment Logic ---
  const handleDeliveryManFormSubmit = async () => {
    if (!deliveryManFormData.date || !deliveryManFormData.deliveryManId || deliveryManFormData.assignedOrderBookerIds.length === 0 || deliveryManFormData.assignedAreaIds.length === 0) {
      toast({ title: "Validation Error", description: "Date, Delivery Man, at least one KPO, and at least one area are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedDeliveryMan = deliveryMen.find(s => s.id === deliveryManFormData.deliveryManId);
    const selectedBookers = orderBookers.filter(b => deliveryManFormData.assignedOrderBookerIds.includes(b.uid));
    const selectedAreas = areas.filter(a => deliveryManFormData.assignedAreaIds.includes(a.id));

    const assignmentData = {
      date: startOfDay(deliveryManFormData.date).toISOString(),
      deliveryManId: deliveryManFormData.deliveryManId,
      deliveryManName: selectedDeliveryMan?.name || '',
      assignedTsoIds: selectedBookers.map(b => b.uid),
      assignedTsoNames: selectedBookers.map(b => b.displayName || ''),
      assignedAreaIds: selectedAreas.map(a => a.id),
      assignedAreaNames: selectedAreas.map(a => a.name),
    };

    try {
      if (editingDeliveryManAssignment) {
        await updateDoc(doc(db, "deliveryManAssignments", editingDeliveryManAssignment.id), assignmentData as any);
        toast({ title: "Success", description: "Delivery Man assignment updated." });
      } else {
        await addDoc(collection(db, "deliveryManAssignments"), assignmentData);
        toast({ title: "Success", description: "Delivery Man assignment created." });
      }
      setIsDeliveryManDialogOpen(false);
      fetchData(); // Refresh data
    } catch (error) {
      toast({ title: "Error", description: "Could not save Delivery Man assignment.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleDeliveryManEdit = (assignment: DeliveryManAssignment) => {
    setEditingDeliveryManAssignment(assignment);
    setDeliveryManFormData({
        date: new Date(assignment.date),
        deliveryManId: assignment.deliveryManId,
        assignedOrderBookerIds: assignment.assignedTsoIds,
        assignedAreaIds: assignment.assignedAreaIds || []
    });
    setIsDeliveryManDialogOpen(true);
  };

  const handleDeliveryManDelete = async (assignmentId: string) => {
    if (!confirm("Delete this assignment?")) return;
    try {
      await deleteDoc(doc(db, "deliveryManAssignments", assignmentId));
      setDeliveryManAssignments(prev => prev.filter(a => a.id !== assignmentId));
      toast({ title: "Success", description: "Assignment deleted." });
    } catch (error) {
      console.error("Error deleting assignment:", error);
      toast({ title: "Error", description: "Could not delete assignment.", variant: "destructive" });
    }
  };

  const openNewDeliveryManDialog = () => {
    setEditingDeliveryManAssignment(null);
    setDeliveryManFormData({ date: new Date(), deliveryManId: "", assignedOrderBookerIds: [], assignedAreaIds: [] });
    setFilters({ regionId: 'all', zoneId: 'all', areaId: 'all', territoryId: 'all', townId: 'all', sdId: 'all' });
    setIsDeliveryManDialogOpen(true);
  };

  const handleBookerCheckboxChange = (bookerId: string, checked: boolean) => {
    setDeliveryManFormData(prev => {
        const newIds = checked 
            ? [...prev.assignedOrderBookerIds, bookerId]
            : prev.assignedOrderBookerIds.filter(id => id !== bookerId);
        return {...prev, assignedOrderBookerIds: newIds};
    });
  };

   const handleAreaCheckboxChange = (areaId: string, checked: boolean) => {
    setDeliveryManFormData(prev => {
        const newIds = checked 
            ? [...prev.assignedAreaIds, areaId]
            : prev.assignedAreaIds.filter(id => id !== areaId);
        return {...prev, assignedAreaIds: newIds};
    });
  };

  // --- Report Generation Logic ---
  const processReportData = useCallback(async (assignment: DeliveryManAssignment) => {
    const assignmentStartUTC = startOfDay(new Date(assignment.date));
    const assignmentEndUTC = endOfDay(new Date(assignment.date));

    const allRelevantSds = sds.filter(sd => (assignment.assignedAreaIds || []).includes(sd.areaId || ''));

    const relevantOrders = orders.filter(order => {
      const orderDateUTC = new Date(order.date);
      const bookerMatch = assignment.assignedTsoIds.includes(order.tsoId);
      const areaMatch = allRelevantSds.some(sd => sd.id === order.sdId);
      const dateMatch = isWithinInterval(orderDateUTC, { start: assignmentStartUTC, end: assignmentEndUTC });
      return bookerMatch && areaMatch && dateMatch;
    });

    if (relevantOrders.length === 0) {
      return { orders: [], totals: {} as any, productSummary: [] };
    }

    const totals = relevantOrders.reduce((acc, order) => {
      acc.totalAmount += order.totalAmount || 0;
      acc.amountPaid += order.amountPaid || 0;
      acc.outstanding += order.outstandingAmountForThisOrder || 0;
      acc.previousBalance += order.previousSDBalance || 0;
      if(order.returnedItems) {
        order.returnedItems.forEach(ri => {
          const product = products.find(p => p.id === ri.productId);
          const returnValue = (ri.returnedQuantity || 0) * (ri.unitPrice || 0);
          acc.totalReturnValue += returnValue;
          if(product && product.boxesPerCarton > 0){
              acc.returnedCartons += Math.floor((ri.returnedQuantity || 0) / product.boxesPerCarton);
              acc.returnedBoxes += (ri.returnedQuantity || 0) % product.boxesPerCarton;
          } else {
              acc.returnedBoxes += (ri.returnedQuantity || 0);
          }
        });
      }
      return acc;
    }, { totalAmount: 0, amountPaid: 0, outstanding: 0, returnedCartons: 0, returnedBoxes: 0, previousBalance: 0, totalReturnValue: 0 });
    
    const productTotalsMap = new Map<string, number>();
    relevantOrders.forEach(order => {
        order.items.forEach(item => {
            const currentTotal = productTotalsMap.get(item.productId) || 0;
            productTotalsMap.set(item.productId, currentTotal + (item.totalBoxes || 0));
        });
    });

    const productSummary = Array.from(productTotalsMap.entries()).map(([productId, totalBoxes]) => {
        return { productId, productName: products.find(p => p.id === productId)?.name || 'Unknown', totalBoxes };
    }).sort((a,b) => a.productName.localeCompare(b.productName));


    return { orders: relevantOrders, totals, productSummary };
  }, [orders, sds, products]);
  
  const handleViewReport = async (assignment: DeliveryManAssignment) => {
    if (!assignment.assignedTsoIds || assignment.assignedTsoIds.length === 0) {
      toast({ title: "No KPOs Assigned", description: "This Delivery Man has no KPOs assigned for this duty.", variant: "destructive" });
      return;
    }
      
    setIsReportLoading(true);
    setIsReportDialogOpen(true);
    setReportData({ data: null, assignment });
      
    try {
      const data = await processReportData(assignment);
      setReportData({ data, assignment });
    } catch (e: any) {
      console.error("Error generating report:", e);
      toast({ title: "Error", description: `Failed to generate report: ${e.message}`, variant: "destructive" });
      setIsReportDialogOpen(false);
    }
    setIsReportLoading(false);
  }

  const handleDownloadPdf = async () => {
    if (!reportData.data || !reportData.assignment) return;
    
    const doc = new jsPDF('l', 'mm', 'a4');
    const assignment = reportData.assignment;
    const dataForPdf = reportData.data;

    await addHeaderWithLogo(doc, "Delivery Man Daily Report");
    
    const topMargin = 45;
    doc.setFontSize(10);
    doc.text(`Delivery Man: ${assignment.deliveryManName}`, 14, topMargin);
    doc.text(`Date: ${format(new Date(assignment.date), 'PPP')}`, doc.internal.pageSize.getWidth() - 14, topMargin, { align: 'right' });
    doc.text(`Assigned Areas: ${(assignment.assignedAreaNames || []).join(', ')}`, 14, topMargin + 5);

    const head = [
        [
            { content: 'S.No', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'KPO', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'SD', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Order Details', colSpan: 3, styles: { halign: 'center' } },
            { content: 'Prev\nBalance', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Total Bill', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Outstanding', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Payment\nReceived', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Returns', colSpan: 2, styles: { halign: 'center' } },
        ],
        [
            { content: 'Product' },
            { content: 'C' },
            { content: 'B' },
            { content: 'C' },
            { content: 'B' },
        ]
    ];

    const body: any[] = [];
    dataForPdf.orders.forEach((order, orderIndex) => {
        const orderItemCount = order.items.length || 1;

        const returnInfo = (order.returnedItems || []).reduce((acc, item) => {
          const product = products.find(p => p.id === item.productId);
          if (product && product.boxesPerCarton > 0) {
              acc.cartons += Math.floor((item.returnedQuantity || 0) / product.boxesPerCarton);
              acc.boxes += (item.returnedQuantity || 0) % product.boxesPerCarton;
          } else {
              acc.boxes += (item.returnedQuantity || 0);
          }
          return acc;
        }, { cartons: 0, boxes: 0 });

        if (order.items.length === 0) {
            body.push([
                { content: orderIndex + 1 },
                { content: order.tsoName },
                { content: order.sdName },
                { content: 'No items in this order', colSpan: 3 },
                { content: `Rs. ${(order.previousSDBalance || 0).toFixed(2)}` },
                { content: `Rs. ${(order.totalAmount || 0).toFixed(2)}` },
                { content: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, styles: { textColor: [220, 38, 38] } },
                { content: '' },
                { content: returnInfo.cartons > 0 ? returnInfo.cartons : '' }, 
                { content: returnInfo.boxes > 0 ? returnInfo.boxes : '' },
            ]);
        } else {
            order.items.forEach((item, index) => {
                 const product = products.find(p => p.id === item.productId);
                 const boxesPerCarton = product?.boxesPerCarton || 1;
                 
                 const itemCartons = item.cartonQuantity || 0;
                 const itemBoxes = (item.totalBoxes || 0) - (itemCartons * boxesPerCarton);
                 
                 const orderDetailsRow = [
                    item.productName,
                    itemCartons,
                    itemBoxes,
                ];

                if (index === 0) {
                    body.push([
                        { content: orderIndex + 1, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: order.tsoName, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: order.sdName, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        ...orderDetailsRow,
                        { content: `Rs. ${(order.previousSDBalance || 0).toFixed(2)}`, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: `Rs. ${(order.totalAmount || 0).toFixed(2)}`, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, rowSpan: orderItemCount, styles: { valign: 'middle', textColor: [220, 38, 38] } },
                        { content: '', rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: returnInfo.cartons > 0 ? returnInfo.cartons : '', rowSpan: orderItemCount, styles: { valign: 'middle' } }, 
                        { content: returnInfo.boxes > 0 ? returnInfo.boxes : '', rowSpan: orderItemCount, styles: { valign: 'middle' } },
                    ]);
                } else {
                    body.push([ ...orderDetailsRow ]);
                }
            });
        }
    });
    
    body.push([
        { content: 'Grand Total', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] } },
        { content: `Rs. ${(dataForPdf.totals.previousBalance || 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] } },
        { content: `Rs. ${(dataForPdf.totals.totalAmount || 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] } },
        { content: `Rs. ${(dataForPdf.totals.outstanding || 0).toFixed(2)}`, styles: { fontStyle: 'bold', textColor: [220, 38, 38], fillColor: [240, 240, 240] } },
        { content: '', styles: { fillColor: [240, 240, 240] } }, // Payment Received
        { content: (dataForPdf.totals.returnedCartons || 0) > 0 ? dataForPdf.totals.returnedCartons : '', styles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] } },
        { content: (dataForPdf.totals.returnedBoxes || 0) > 0 ? dataForPdf.totals.returnedBoxes : '', styles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] } },
    ]);
    
    (doc as any).autoTable({
        head: head,
        body: body,
        startY: topMargin + 10,
        theme: 'grid',
        headStyles: { ...getHeadStyles(), halign: 'center', valign: 'middle' },
        bodyStyles: { valign: 'middle', halign: 'center' },
        footStyles: { halign: 'center' },
        styles: { fontSize: 7, cellPadding: 1.5 },
        columnStyles: {
            0: { cellWidth: 8 }, // S.No
            1: { cellWidth: 'auto' }, // Booker
            2: { cellWidth: 'auto' }, // Shop
            3: { cellWidth: 'auto' }, // Product
            9: { cellWidth: 'auto'}, // Payment Received
            10: { cellWidth: 8 },    // C (Return)
            11: { cellWidth: 8 },   // B (Return)
        }
    });

    let finalY = (doc as any).lastAutoTable.finalY || 0;
    
    if (finalY + 30 > doc.internal.pageSize.getHeight() - 20) {
        doc.addPage();
        finalY = 15;
    }
    
    finalY += 10;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text("Product-wise Summary", doc.internal.pageSize.getWidth() / 2, finalY, { align: 'center' });
    finalY += 7;

    const totalSummaryCartons = dataForPdf.productSummary.reduce((acc, item) => {
        const product = products.find(p => p.id === item.productId);
        const boxesPerCarton = product?.boxesPerCarton || 1;
        return acc + Math.floor(Number(item.totalBoxes || 0) / boxesPerCarton);
    }, 0);
    const totalSummaryBoxes = dataForPdf.productSummary.reduce((acc, item) => {
         const product = products.find(p => p.id === item.productId);
         const boxesPerCarton = product?.boxesPerCarton || 1;
         return acc + (Number(item.totalBoxes || 0) % boxesPerCarton);
    }, 0);

    const productSummaryBody: any[] = dataForPdf.productSummary.map((item, i) => {
        const product = products.find(p => p.id === item.productId);
        const boxesPerCarton = product?.boxesPerCarton || 1;
        const totalBoxes = Number(item.totalBoxes) || 0;
        const cartons = Math.floor(totalBoxes / boxesPerCarton);
        const boxes = totalBoxes % boxesPerCarton;
        return [i + 1, item.productName, cartons, boxes];
    });

    productSummaryBody.push([
        { content: 'Total', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] } },
        { content: totalSummaryCartons, styles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] } },
        { content: totalSummaryBoxes, styles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] } },
    ]);
    
    (doc as any).autoTable({
        head: [['S.No.', 'Product Name', 'Total Cartons', 'Total Boxes']],
        body: productSummaryBody,
        startY: finalY,
        theme: 'striped',
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        footStyles: { halign: 'center' },
        columnStyles: {
            0: { cellWidth: 10 },
        }
    });

    addReportFooter(doc);
    doc.save(`billing_${assignment.deliveryManName}_${format(new Date(assignment.date), 'yyyy-MM-dd')}.pdf`);
  };

  const handleGenerateGatePassPdf = async (assignment: DeliveryManAssignment) => {
    toast({ title: 'Generating...', description: 'Please wait while the gate pass is being generated.' });
    
    const assignmentStartUTC = startOfDay(new Date(assignment.date));
    const assignmentEndUTC = endOfDay(new Date(assignment.date));

    const allRelevantSds = sds.filter(sd => (assignment.assignedAreaIds || []).includes(sd.areaId || ''));
    const relevantOrders = orders.filter(order => {
        const orderDateUTC = new Date(order.date);
        return assignment.assignedTsoIds.includes(order.tsoId) &&
               allRelevantSds.some(sd => sd.id === order.sdId) &&
               isWithinInterval(orderDateUTC, { start: assignmentStartUTC, end: assignmentEndUTC });
    });

    if (relevantOrders.length === 0) {
        toast({ title: 'No Data', description: 'No orders found for this assignment to generate a gate pass.', variant: 'destructive' });
        return;
    }

    const companyLoad = new Map<string, { companyName: string, totalCartons: number }>();

    relevantOrders.forEach(order => {
        order.items.forEach(item => {
            const product = products.find(p => p.id === item.productId);
            if (product) {
                const companyId = product.companyId || 'unknown';
                const companyName = companies.find(c => c.id === companyId)?.name || 'Unknown Company';
                const currentLoad = companyLoad.get(companyId) || { companyName: companyName, totalCartons: 0 };
                currentLoad.totalCartons += item.cartonQuantity || 0;
                companyLoad.set(companyId, currentLoad);
            }
        });
    });
    
    const companySummary = Array.from(companyLoad.values()).sort((a, b) => a.companyName.localeCompare(b.companyName));
    const grandTotalCartons = companySummary.reduce((sum, item) => sum + item.totalCartons, 0);

    const deliveryMan = deliveryMen.find(dm => dm.id === assignment.deliveryManId);
    const doc = new jsPDF('p', 'mm', 'a4');
    await addHeaderWithLogo(doc, "Gate Pass");

    const topMargin = 40;
    doc.setFontSize(11);
    doc.text(`Gate Pass #: GP-${assignment.id.substring(0,6).toUpperCase()}`, 14, topMargin);
    doc.text(`Date: ${format(new Date(assignment.date), 'PPP')}`, doc.internal.pageSize.getWidth() - 14, topMargin, { align: 'right' });
    
    doc.text(`Delivery Man: ${assignment.deliveryManName}`, 14, topMargin + 6);
    doc.text(`Vehicle Type: ${deliveryMan?.vehicleType || 'N/A'}`, 14, topMargin + 12);
    doc.text(`Vehicle #: ${deliveryMan?.vehicleNumber || 'N/A'}`, doc.internal.pageSize.getWidth() - 14, topMargin + 12, { align: 'right' });

    (doc as any).autoTable({
        head: [['S.No.', 'Company Name', 'Total Cartons']],
        body: companySummary.map((item, i) => [i + 1, item.companyName, item.totalCartons.toFixed(2)]),
        foot: [[
            { content: 'Grand Total', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: grandTotalCartons.toFixed(2), styles: { fontStyle: 'bold' } },
        ]],
        startY: topMargin + 20,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0], halign: 'center' },
        columnStyles: {
            0: { cellWidth: 15 }
        }
    });
    
    let finalY = (doc as any).lastAutoTable.finalY + 25;
    doc.text('Signature (Dispatch): ___________________', 14, finalY);
    doc.text('Signature (Security): ___________________', doc.internal.pageSize.getWidth() - 14, finalY, { align: 'right' });

    addReportFooter(doc);
    doc.save(`GatePass_${assignment.deliveryManName}_${format(new Date(assignment.date), 'yyyy-MM-dd')}.pdf`);
  };


  const handlePrint = () => {
    const printContent = document.getElementById('report-content');
    if (!printContent) return;

    const printWindow = window.open('', '', 'height=800,width=1200');
    if (printWindow) {
      printWindow.document.write('<html><head><title>Print Report</title>');
      
      const styles = Array.from(document.styleSheets)
        .map(styleSheet => {
            try {
                return Array.from(styleSheet.cssRules)
                    .map(rule => rule.cssText)
                    .join('');
            } catch (e) {
                console.warn('Cannot access stylesheet rules.', e);
                return '';
            }
        }).join('\n');
      
      printWindow.document.write(`<style>${styles}</style>`);
      printWindow.document.write(`
        <style>
            @media print {
              body, html {
                height: auto;
                overflow: visible !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              #report-content, .printable-area {
                height: auto !important;
                max-height: none !important;
                overflow: visible !important;
                border: none !important;
                box-shadow: none !important;
                margin: 20px;
                padding: 0;
              }
              .no-print {
                display: none !important;
              }
            }
        </style>
      `);

      printWindow.document.write('</head><body>');
      printWindow.document.write(printContent.innerHTML);
      printWindow.document.write('</body></html>');
      
      printWindow.document.close();
      printWindow.focus();
      
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 250);
    }
  }


  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading assignments...</p></div>;
  }

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-headline flex items-center"><Route className="mr-2 h-6 w-6 text-primary" /> Daily Delivery Man Duty</CardTitle>
          <CardDescription>Assign duties to Delivery Men for daily routes.</CardDescription>
        </CardHeader>
        <CardContent>
           <div className="flex justify-between items-center mb-4">
                <Popover>
                    <PopoverTrigger asChild>
                      <Button id="delivery-man-date" variant={"outline"} className={cn("w-[240px] justify-start text-left font-normal", !deliveryManDutyDate && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {deliveryManDutyDate ? format(deliveryManDutyDate, "PPP") : <span>Pick a date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={deliveryManDutyDate} onSelect={setDeliveryManDutyDate} />
                    </PopoverContent>
                  </Popover>
                <Button onClick={openNewDeliveryManDialog}>
                  <PlusCircle className="mr-2 h-5 w-5" /> Assign Delivery Man
                </Button>
              </div>
              {filteredDeliveryManAssignments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No Delivery Man assignments found for the selected date.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Delivery Man</TableHead><TableHead>Assigned Areas</TableHead><TableHead>Assigned To KPOs</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {filteredDeliveryManAssignments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                        <TableCell>{a.deliveryManName}</TableCell>
                        <TableCell>{(a.assignedAreaNames || []).join(', ')}</TableCell>
                        <TableCell>{(a.assignedTsoNames || []).join(', ')}</TableCell>
                         <TableCell className="text-right space-x-2">
                          <Button variant="outline" size="sm" onClick={() => handleGenerateGatePassPdf(a)}><FileBadge className="mr-2 h-4 w-4"/>Gate Pass</Button>
                          <Button variant="outline" size="sm" onClick={() => handleViewReport(a)}><FileBarChart2 className="mr-2 h-4 w-4"/>Billing</Button>
                          <Button variant="outline" size="icon" onClick={() => handleDeliveryManEdit(a)}><Edit3 className="h-4 w-4" /></Button>
                          <Button variant="destructive" size="icon" onClick={() => handleDeliveryManDelete(a.id)}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
        </CardContent>
      </Card>
      
      {/* Delivery Man Assignment Dialog */}
      <Dialog open={isDeliveryManDialogOpen} onOpenChange={setIsDeliveryManDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader><DialogTitle>{editingDeliveryManAssignment ? 'Edit' : 'Create'} Delivery Man Assignment</DialogTitle></DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
              <div className="space-y-4">
                <div><Label>Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start">{deliveryManFormData.date ? format(deliveryManFormData.date, "PPP") : "Pick a date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={deliveryManFormData.date} onSelect={(d) => setDeliveryManFormData(p => ({...p, date: d}))} /></PopoverContent></Popover></div>
                <div>
                    <Label>Delivery Man</Label>
                    <Select value={deliveryManFormData.deliveryManId} onValueChange={(v) => setDeliveryManFormData(p => ({...p, deliveryManId: v}))}>
                        <SelectTrigger><SelectValue placeholder="Select Delivery Man..."/></SelectTrigger>
                        <SelectContent>{deliveryMen.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
                {selectedDeliveryManDetails && (
                    <div className="grid grid-cols-2 gap-4 pt-2">
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Vehicle Type</Label>
                            <Input value={selectedDeliveryManDetails.vehicleType || 'N/A'} disabled leftIcon={Truck} />
                        </div>
                         <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Vehicle Number</Label>
                            <Input value={selectedDeliveryManDetails.vehicleNumber || 'N/A'} disabled />
                        </div>
                    </div>
                )}
                <div>
                    <Label>Assign Areas</Label>
                    <ScrollArea className="h-32 w-full rounded-md border p-2">
                      <div className="grid grid-cols-1 gap-2">
                          {areas.map(a => (
                              <div key={a.id} className="flex items-center space-x-2">
                                <Checkbox 
                                  id={`area-${a.id}`} 
                                  checked={(deliveryManFormData.assignedAreaIds || []).includes(a.id)}
                                  onCheckedChange={(checked) => handleAreaCheckboxChange(a.id, !!checked)}
                                />
                                <Label htmlFor={`area-${a.id}`} className="font-normal">{a.name}</Label>
                              </div>
                          ))}
                      </div>
                    </ScrollArea>
                </div>
                <div>
                    <Label>Assign to KPOs</Label>
                     <ScrollArea className="h-32 w-full rounded-md border p-2">
                        <div className="grid grid-cols-1 gap-2">
                            {orderBookers.map(b => (
                                <div key={b.uid} className="flex items-center space-x-2">
                                  <Checkbox 
                                    id={`booker-${b.uid}`} 
                                    checked={(deliveryManFormData.assignedOrderBookerIds || []).includes(b.uid)}
                                    onCheckedChange={(checked) => handleBookerCheckboxChange(b.uid, !!checked)}
                                  />
                                  <Label htmlFor={`booker-${b.uid}`} className="font-normal">{b.displayName}</Label>
                                </div>
                            ))}
                        </div>
                    </ScrollArea>
                </div>
            </div>
            <div className="space-y-2">
                 <Label className="font-semibold">Filter Orders for Summary</Label>
                  <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                          <Label>Region</Label>
                          <Select value={filters.regionId} onValueChange={(v) => handleFilterChange('regionId', v)}><SelectTrigger><Globe className="mr-2 h-4 w-4"/><SelectValue placeholder="Region"/></SelectTrigger><SelectContent>{regions.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                      <div className="space-y-1">
                          <Label>Zone</Label>
                          <Select value={filters.zoneId} onValueChange={(v) => handleFilterChange('zoneId', v)}><SelectTrigger><Locate className="mr-2 h-4 w-4"/><SelectValue placeholder="Zone"/></SelectTrigger><SelectContent>{zones.filter(z=>filters.regionId === 'all' || z.regionId === filters.regionId).map(z => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                      <div className="space-y-1">
                          <Label>Area</Label>
                          <Select value={filters.areaId} onValueChange={(v) => handleFilterChange('areaId', v)}><SelectTrigger><MapPin className="mr-2 h-4 w-4"/><SelectValue placeholder="Area"/></SelectTrigger><SelectContent>{areas.filter(a=>filters.zoneId === 'all' || a.zoneId === filters.zoneId).map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                      <div className="space-y-1">
                          <Label>Territory</Label>
                          <Select value={filters.territoryId} onValueChange={(v) => handleFilterChange('territoryId', v)}><SelectTrigger><Milestone className="mr-2 h-4 w-4"/><SelectValue placeholder="Territory"/></SelectTrigger><SelectContent>{territories.filter(t=>filters.areaId === 'all' || t.areaId === filters.areaId).map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                      <div className="space-y-1">
                          <Label>Town</Label>
                          <Select value={filters.townId} onValueChange={(v) => handleFilterChange('townId', v)}><SelectTrigger><MapIcon className="mr-2 h-4 w-4"/><SelectValue placeholder="Town"/></SelectTrigger><SelectContent>{towns.filter(t=>filters.territoryId === 'all' || t.territoryId === filters.territoryId).map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                      <div className="space-y-1">
                          <Label>SD</Label>
                          <Select value={filters.sdId} onValueChange={(v) => handleFilterChange('sdId', v)}><SelectTrigger><ShoppingCartIcon className="mr-2 h-4 w-4"/><SelectValue placeholder="SD"/></SelectTrigger><SelectContent>{sds.filter(sd=>filters.townId === 'all' || sd.townId === filters.townId).map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                  </div>
                  <Button onClick={onShowSummary} className="w-full mt-4">Show Orders Summary</Button>
            </div>
          </div>
          <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleDeliveryManFormSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : 'Save'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isSummaryModalOpen} onOpenChange={setIsSummaryModalOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>Filtered Order Summary</DialogTitle>
                <DialogDescription>
                    Total load for the selected date and filters.
                </DialogDescription>
            </DialogHeader>
            <div className="py-4 text-center">
                <p className="text-muted-foreground">Total Cartons</p>
                <p className="text-4xl font-bold">{summaryData.totalCartons.toFixed(2)}</p>
            </div>
             <DialogFooter>
                <Button onClick={() => setIsSummaryModalOpen(false)}>Close</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Report Dialog */}
      <Dialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen}>
        <DialogContent className="max-w-6xl">
          <DialogHeader>
            <DialogTitle className="font-headline">Delivery Man Daily Report</DialogTitle>
            <DialogDescription>
              {reportData.assignment && (
                `Delivery Man: ${reportData.assignment.deliveryManName} | Date: ${format(new Date(reportData.assignment.date), 'PPP')}`
              )}
            </DialogDescription>
          </DialogHeader>
          <div id="report-content" className="max-h-[70vh] overflow-y-auto printable-area p-1">
            {isReportLoading ? (
              <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-spin text-primary" /> <p className="ml-2">Generating Report...</p></div>
            ) : !reportData.data || !reportData.data.orders ? (
                <div className="flex items-center justify-center h-48">
                    <p className="text-muted-foreground">No data available for this report.</p>
                </div>
            ) : (
              <div className="p-4 bg-white text-black font-sans text-sm">
                <header className="mb-6 text-center">
                    <h1 className="text-2xl font-bold text-gray-800">KM Company</h1>
                    <p>Contact: 0341-3551934</p>
                    <p className="text-lg font-semibold text-gray-700">Delivery Man Daily Report</p>
                </header>
                 <div className="mb-6 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div>
                        <span className="font-semibold text-gray-700">Delivery Man:</span>
                        <span className="ml-2">{reportData.assignment?.deliveryManName}</span>
                    </div>
                    <div className="text-right">
                        <span className="font-semibold text-gray-700">Date:</span>
                        <span className="ml-2">{reportData.assignment ? format(new Date(reportData.assignment.date), 'PPP') : ''}</span>
                    </div>
                    <div className="col-span-2">
                        <span className="font-semibold text-gray-700">Assigned Areas:</span>
                        <span className="ml-2">{(reportData.assignment?.assignedAreaNames || []).join(', ')}</span>
                    </div>
                </div>
                <h2 className="text-xl font-bold text-center mb-4 border-b-2 border-gray-300 pb-2 text-gray-800">
                    Daily Billing Summary
                </h2>
                
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead rowSpan={2} className="border border-b-2 border-gray-400 align-middle">KPO</TableHead>
                                <TableHead rowSpan={2} className="border border-b-2 border-gray-400 align-middle">SD</TableHead>
                                <TableHead colSpan={3} className="text-center border-y border-b-2 border-gray-400">Order Details</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Prev Balance</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Total Bill</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Outstanding</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Payment Received</TableHead>
                                <TableHead colSpan={2} className="text-center border-y border-b-2 border-gray-400">Returns</TableHead>
                            </TableRow>
                            <TableRow>
                                <TableHead className="text-center border-b-2 border-gray-400">Product</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">C</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">B</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">C</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">B</TableHead>
                            </TableRow>
                        </TableHeader>
                      <TableBody>
                         {(reportData.data.orders as Order[]).length === 0 ? (
                            <TableRow><TableCell colSpan={11} className="text-center h-24 border border-gray-400">No billing data.</TableCell></TableRow>
                         ) : (reportData.data.orders as Order[]).map((order) => {
                            const heavyBorderStyle = "1px solid #6b7280";
                            const returnInfo = (order.returnedItems || []).reduce((acc, item) => {
                                const product = products.find(p => p.id === item.productId);
                                if (product && product.boxesPerCarton > 0) {
                                    acc.cartons += Math.floor((item.returnedQuantity || 0) / product.boxesPerCarton);
                                    acc.boxes += (item.returnedQuantity || 0) % product.boxesPerCarton;
                                } else {
                                    acc.boxes += (item.returnedQuantity || 0);
                                }
                                return acc;
                            }, { cartons: 0, boxes: 0 });
                            
                            return (
                                <React.Fragment key={order.id}>
                                  {order.items.length === 0 && (
                                    <TableRow key={`${order.id}-empty`} className='text-xs'>
                                      <TableCell style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>{order.tsoName}</TableCell>
                                      <TableCell style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>{order.sdName}</TableCell>
                                      <TableCell colSpan={3} style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>No items in this order</TableCell>
                                      <TableCell className="text-center" style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>Rs. {(order.previousSDBalance || 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-center font-semibold" style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>Rs. {(order.totalAmount || 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-center text-red-600" style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>Rs. {(order.outstandingAmountForThisOrder || 0).toFixed(2)}</TableCell>
                                      <TableCell style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}></TableCell>
                                      <TableCell style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>{returnInfo.cartons > 0 ? returnInfo.cartons : ''}</TableCell>
                                      <TableCell style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db', borderRight: '1px solid #d1d5db' }}>{returnInfo.boxes > 0 ? returnInfo.boxes : ''}</TableCell>
                                    </TableRow>
                                  )}
                                  {order.items.map((item, itemIndex) => {
                                    const isLastItem = itemIndex === order.items.length - 1;
                                    const product = products.find(p => p.id === item.productId);
                                    const boxesPerCarton = product?.boxesPerCarton || 1;
                                    
                                    const itemCartons = item.cartonQuantity || 0;
                                    const itemBoxes = (item.totalBoxes || 0) - (itemCartons * boxesPerCarton);

                                    const cellStyle = {
                                        borderLeft: "1px solid #d1d5db",
                                        borderRight: "1px solid #d1d5db",
                                        borderBottom: isLastItem ? heavyBorderStyle : "none",
                                        verticalAlign: 'middle',
                                    };

                                    const firstItemCellStyle = { ...cellStyle, borderTop: heavyBorderStyle };
                                    if(itemIndex > 0) delete (firstItemCellStyle as any).borderTop;

                                    const mergedCellStyle = {
                                        ...cellStyle,
                                        borderBottom: heavyBorderStyle,
                                        borderTop: '1px solid #6b7280'
                                    };
                                    
                                    return(
                                        <TableRow key={`${order.id}-${item.productId}-${itemIndex}`} className="text-xs">
                                          {itemIndex === 0 && (
                                            <>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{order.tsoName}</TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{order.sdName}</TableCell>
                                            </>
                                          )}
                                          <TableCell style={firstItemCellStyle}>{item.productName}</TableCell>
                                          <TableCell className="text-center" style={firstItemCellStyle}>{Number(itemCartons).toFixed(2)}</TableCell>
                                          <TableCell className="text-center" style={firstItemCellStyle}>{Number(item.totalBoxes).toFixed(2)}</TableCell>
                                          {itemIndex === 0 && (
                                            <>
                                              <TableCell rowSpan={order.items.length} className="text-center" style={mergedCellStyle}>Rs. {(order.previousSDBalance || 0).toFixed(2)}</TableCell>
                                              <TableCell rowSpan={order.items.length} className="text-center font-semibold" style={mergedCellStyle}>Rs. {(order.totalAmount || 0).toFixed(2)}</TableCell>
                                              <TableCell rowSpan={order.items.length} className="text-center text-red-600" style={mergedCellStyle}>Rs. {(order.outstandingAmountForThisOrder || 0).toFixed(2)}</TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}></TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{returnInfo.cartons > 0 ? returnInfo.cartons : ''}</TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{returnInfo.boxes > 0 ? returnInfo.boxes : ''}</TableCell>
                                            </>
                                          )}
                                        </TableRow>
                                     )
                                  })}
                                </React.Fragment>
                             )
                          })}
                      </TableBody>
                       <TableFooter>
                        <TableRow className="font-bold bg-gray-100 text-xs">
                            <TableCell colSpan={5} className="text-right border-x border-y-2 border-gray-400">Grand Total</TableCell>
                            <TableCell className="text-center border-x border-y-2 border-gray-400">Rs. {(reportData.data.totals.previousBalance || 0).toFixed(2)}</TableCell>
                            <TableCell className="text-center font-extrabold border-x border-y-2 border-gray-400">Rs. {(reportData.data.totals.totalAmount || 0).toFixed(2)}</TableCell>
                            <TableCell className="text-center text-red-600 border-x border-y-2 border-gray-400">Rs. {(reportData.data.totals.outstanding || 0).toFixed(2)}</TableCell>
                            <TableCell className="border-x border-y-2 border-gray-400"></TableCell>
                            <TableCell className="text-center border-x border-y-2 border-gray-400">{(reportData.data.totals.returnedCartons || 0) > 0 ? reportData.data.totals.returnedCartons : ''}</TableCell>
                            <TableCell className="text-center border-x border-y-2 border-gray-400">{(reportData.data.totals.returnedBoxes || 0) > 0 ? reportData.data.totals.returnedBoxes : ''}</TableCell>
                        </TableRow>
                       </TableFooter>
                    </Table>
                </div>


                <h3 className="text-lg font-bold text-center mt-8 mb-4 border-t-2 border-gray-300 pt-4 text-gray-800">
                    Product-wise Summary
                </h3>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="border-y-2 border-x border-gray-400">Product Name</TableHead>
                            <TableHead className="text-center border-y-2 border-x border-gray-400">Total Cartons</TableHead>
                            <TableHead className="text-center border-y-2 border-x border-gray-400">Total Boxes</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(reportData.data.productSummary || []).length === 0 ? (
                          <TableRow><TableCell colSpan={3} className="text-center h-24 border border-gray-400">No products found in these orders.</TableCell></TableRow>
                      ) : (reportData.data.productSummary || []).map((item, i) => {
                          const product = products.find(p => p.id === item.productId);
                          const boxesPerCarton = product?.boxesPerCarton || 1;
                          const totalBoxes = Number(item.totalBoxes) || 0;
                          const cartons = Math.floor(totalBoxes / boxesPerCarton);
                          const boxes = totalBoxes % boxesPerCarton;
                          return (
                            <TableRow key={i}>
                                <TableCell className="font-medium border-x border-b border-gray-400">{item.productName}</TableCell>
                                <TableCell className="text-center border-x border-b border-gray-400">{cartons}</TableCell>
                                <TableCell className="text-center border-x border-b border-gray-400">{boxes}</TableCell>
                            </TableRow>
                        )
                      })}
                    </TableBody>
                    <TableFooter>
                      <TableRow className="font-bold bg-gray-100">
                        <TableCell className="text-right border-y-2 border-x border-gray-400">Total</TableCell>
                        <TableCell className="text-center border-y-2 border-x border-gray-400">
                           {
                            (reportData.data.productSummary || []).reduce((acc, item) => {
                                const product = products.find(p => p.id === item.productId);
                                const boxesPerCarton = product?.boxesPerCarton || 1;
                                return acc + Math.floor(Number(item.totalBoxes || 0) / boxesPerCarton);
                            }, 0)
                           }
                        </TableCell>
                        <TableCell className="text-center border-y-2 border-x border-gray-400">
                           {
                            (reportData.data.productSummary || []).reduce((acc, item) => {
                                const product = products.find(p => p.id === item.productId);
                                const boxesPerCarton = product?.boxesPerCarton || 1;
                                return acc + (Number(item.totalBoxes || 0) % boxesPerCarton);
                            }, 0)
                           }
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                </Table>
              </div>
            )}
          </div>
          <DialogFooter className="no-print pt-4">
            <Button onClick={handleDownloadPdf} variant="secondary" disabled={isReportLoading || !reportData.data}><Download className="mr-2 h-4 w-4"/>Download PDF</Button>
            <Button onClick={handlePrint} disabled={isReportLoading || !reportData.data}><Printer className="mr-2 h-4 w-4"/>Print</Button>
            <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}







