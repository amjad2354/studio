

"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlusCircle, Edit3, Trash2, Route, Loader2, Calendar as CalendarIcon, UserSquare, ClipboardList, FileBarChart2, Printer, Download, Landmark } from 'lucide-react';
import type { DailyAssignment, UserProfile, Area, Salesman, SalesmanAssignment, Product, Order, Store, ReturnedItem, Shop } from '@/types';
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
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

interface BillingData {
    orders: Order[];
    totals: {
        totalAmount: number;
        amountPaid: number;
        outstanding: number;
        totalReturnValue: number;
        returnedBoxes: number;
        returnedPieces: number;
        previousBalance: number;
    };
    productSummary: {
      productName: string;
      totalBoxes: number;
      totalPieces: number;
      productId: string;
    }[];
}

const NO_AREA_VALUE = "no-area-value-placeholder";

export default function DailyAssignmentManagement() {
  const [bookerAssignments, setBookerAssignments] = useState<DailyAssignment[]>([]);
  const [salesmanAssignments, setSalesmanAssignments] = useState<SalesmanAssignment[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  // State for Order Booker Assignment Dialog
  const [isBookerDialogOpen, setIsBookerDialogOpen] = useState(false);
  const [editingBookerAssignment, setEditingBookerAssignment] = useState<DailyAssignment | null>(null);
  const [bookerDutyDate, setBookerDutyDate] = useState<Date | undefined>(new Date());
  const [salesmanDutyDate, setSalesmanDutyDate] = useState<Date | undefined>(new Date());
  const [bookerFormData, setBookerFormData] = useState<{ date: Date | undefined, orderBookerId: string, areaIds: string[], storeId: string }>({
    date: new Date(),
    orderBookerId: "",
    areaIds: [],
    storeId: ""
  });

  // State for Salesman Assignment Dialog
  const [isSalesmanDialogOpen, setIsSalesmanDialogOpen] = useState(false);
  const [editingSalesmanAssignment, setEditingSalesmanAssignment] = useState<SalesmanAssignment | null>(null);
  const [salesmanFormData, setSalesmanFormData] = useState<{ date: Date | undefined, salesmanId: string, assignedOrderBookerIds: string[], assignedAreaIds: string[] }>({
    date: new Date(),
    salesmanId: "",
    assignedOrderBookerIds: [],
    assignedAreaIds: [],
  });

  // State for Reports Dialog
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [isReportLoading, setIsReportLoading] = useState(false);
  const [reportData, setReportData] = useState<{
    data: BillingData | null;
    assignment: SalesmanAssignment | null;
  }>({ data: null, assignment: null });


  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [bookerAssignmentsSnap, salesmanAssignmentsSnap, usersSnap, areasSnap, salesmenSnap, productsSnap, storesSnap, ordersSnap, shopsSnap] = await Promise.all([
        getDocs(collection(db, "assignments")),
        getDocs(collection(db, "salesmanAssignments")),
        getDocs(collection(db, "users")),
        getDocs(collection(db, "areas")),
        getDocs(collection(db, "salesmen")),
        getDocs(collection(db, "products")),
        getDocs(collection(db, "stores")),
        getDocs(query(collection(db, "orders"))),
        getDocs(collection(db, "shops")),
      ]);

      setBookerAssignments(bookerAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment)));
      setSalesmanAssignments(salesmanAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SalesmanAssignment)));
      setOrderBookers(usersSnap.docs.filter(d => d.data().role === 'order booker').map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      setAreas(areasSnap.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
      setSalesmen(salesmenSnap.docs.map(s => ({ id: s.id, ...s.data() } as Salesman)));
      setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
      setStores(storesSnap.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
      setOrders(ordersSnap.docs.map(o => ({ id: o.id, ...o.data() } as Order)));
      setShops(shopsSnap.docs.map(s => ({ id: s.id, ...s.data() } as Shop)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch initial data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- Order Booker Assignment Logic ---

  const filteredBookerAssignments = useMemo(() => {
    if (!bookerDutyDate) {
      return [];
    }
    const selectedDate = startOfDay(bookerDutyDate);
    return bookerAssignments.filter(a => isSameDay(new Date(a.date), selectedDate));
  }, [bookerAssignments, bookerDutyDate]);
  
  const filteredSalesmanAssignments = useMemo(() => {
    if (!salesmanDutyDate) {
      return [];
    }
    const selectedDate = startOfDay(salesmanDutyDate);
    return salesmanAssignments.filter(a => isSameDay(new Date(a.date), selectedDate));
  }, [salesmanAssignments, salesmanDutyDate]);


  const handleBookerFormSubmit = async () => {
    if (!bookerFormData.date || !bookerFormData.orderBookerId || bookerFormData.areaIds.length === 0 || !bookerFormData.storeId) {
      toast({ title: "Validation Error", description: "Date, order booker, store, and at least one area are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedBooker = orderBookers.find(d => d.uid === bookerFormData.orderBookerId);
    const selectedAreas = areas.filter(a => bookerFormData.areaIds.includes(a.id));
    const selectedStore = stores.find(s => s.id === bookerFormData.storeId);

    const assignmentData = {
      date: startOfDay(bookerFormData.date).toISOString(),
      orderBookerId: bookerFormData.orderBookerId,
      orderBookerName: selectedBooker?.displayName || '',
      areaIds: bookerFormData.areaIds,
      areaNames: selectedAreas.map(a => a.name),
      storeId: bookerFormData.storeId,
      storeName: selectedStore?.name || '',
    };

    try {
      if (editingBookerAssignment) {
        await updateDoc(doc(db, "assignments", editingBookerAssignment.id), assignmentData);
        toast({ title: "Success", description: "Assignment updated." });
      } else {
        await addDoc(collection(db, "assignments"), assignmentData);
        toast({ title: "Success", description: "Assignment created." });
      }
      setIsBookerDialogOpen(false);
      fetchData(); // Refresh data
    } catch (error) {
      toast({ title: "Error", description: "Could not save assignment.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };
  
  const handleBookerEdit = (assignment: DailyAssignment) => {
    setEditingBookerAssignment(assignment);
    setBookerFormData({
        date: new Date(assignment.date),
        orderBookerId: assignment.orderBookerId,
        areaIds: assignment.areaIds || [],
        storeId: assignment.storeId || ""
    });
    setIsBookerDialogOpen(true);
  };

  const handleBookerDelete = async (assignmentId: string) => {
    if (!confirm("Delete this assignment?")) return;
    await deleteDoc(doc(db, "assignments", assignmentId));
    toast({ title: "Success", description: "Assignment deleted." });
    fetchData();
  };

  const openNewBookerDialog = () => {
    setEditingBookerAssignment(null);
    setBookerFormData({ date: new Date(), orderBookerId: "", areaIds: [], storeId: "" });
    setIsBookerDialogOpen(true);
  };

  const handleBookerAreaCheckboxChange = (areaId: string, checked: boolean) => {
    setBookerFormData(prev => {
        const newIds = checked 
            ? [...prev.areaIds, areaId]
            : prev.areaIds.filter(id => id !== areaId);
        return {...prev, areaIds: newIds};
    });
  };
  
  // --- Salesman Assignment Logic ---
  const handleSalesmanFormSubmit = async () => {
    if (!salesmanFormData.date || !salesmanFormData.salesmanId || salesmanFormData.assignedOrderBookerIds.length === 0 || salesmanFormData.assignedAreaIds.length === 0) {
      toast({ title: "Validation Error", description: "Date, salesman, at least one order booker, and at least one area are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedSalesman = salesmen.find(s => s.id === salesmanFormData.salesmanId);
    const selectedBookers = orderBookers.filter(b => salesmanFormData.assignedOrderBookerIds.includes(b.uid));
    const selectedAreas = areas.filter(a => salesmanFormData.assignedAreaIds.includes(a.id));

    const assignmentData = {
      date: startOfDay(salesmanFormData.date).toISOString(),
      salesmanId: salesmanFormData.salesmanId,
      salesmanName: selectedSalesman?.name || '',
      assignedOrderBookerIds: selectedBookers.map(b => b.uid),
      assignedOrderBookerNames: selectedBookers.map(b => b.displayName || ''),
      assignedAreaIds: selectedAreas.map(a => a.id),
      assignedAreaNames: selectedAreas.map(a => a.name),
    };

    try {
      if (editingSalesmanAssignment) {
        await updateDoc(doc(db, "salesmanAssignments", editingSalesmanAssignment.id), assignmentData as any);
        toast({ title: "Success", description: "Salesman assignment updated." });
      } else {
        await addDoc(collection(db, "salesmanAssignments"), assignmentData);
        toast({ title: "Success", description: "Salesman assignment created." });
      }
      setIsSalesmanDialogOpen(false);
      fetchData(); // Refresh data
    } catch (error) {
      toast({ title: "Error", description: "Could not save salesman assignment.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleSalesmanEdit = (assignment: SalesmanAssignment) => {
    setEditingSalesmanAssignment(assignment);
    setSalesmanFormData({
        date: new Date(assignment.date),
        salesmanId: assignment.salesmanId,
        assignedOrderBookerIds: assignment.assignedOrderBookerIds,
        assignedAreaIds: assignment.assignedAreaIds || []
    });
    setIsSalesmanDialogOpen(true);
  };

  const handleSalesmanDelete = async (assignmentId: string) => {
    if (!confirm("Delete this assignment?")) return;
    try {
      await deleteDoc(doc(db, "salesmanAssignments", assignmentId));
      setSalesmanAssignments(prev => prev.filter(a => a.id !== assignmentId));
      toast({ title: "Success", description: "Assignment deleted." });
    } catch (error) {
      console.error("Error deleting assignment:", error);
      toast({ title: "Error", description: "Could not delete assignment.", variant: "destructive" });
    }
  };

  const openNewSalesmanDialog = () => {
    setEditingSalesmanAssignment(null);
    setSalesmanFormData({ date: new Date(), salesmanId: "", assignedOrderBookerIds: [], assignedAreaIds: [] });
    setIsSalesmanDialogOpen(true);
  };

  const handleBookerCheckboxChange = (bookerId: string, checked: boolean) => {
    setSalesmanFormData(prev => {
        const newIds = checked 
            ? [...prev.assignedOrderBookerIds, bookerId]
            : prev.assignedOrderBookerIds.filter(id => id !== bookerId);
        return {...prev, assignedOrderBookerIds: newIds};
    });
  };

   const handleAreaCheckboxChange = (areaId: string, checked: boolean) => {
    setSalesmanFormData(prev => {
        const newIds = checked 
            ? [...prev.assignedAreaIds, areaId]
            : prev.assignedAreaIds.filter(id => id !== areaId);
        return {...prev, assignedAreaIds: newIds};
    });
  };

  // --- Report Generation Logic ---
  const handleViewReport = async (assignment: SalesmanAssignment) => {
      if (!assignment.assignedOrderBookerIds || assignment.assignedOrderBookerIds.length === 0) {
        toast({ title: "No Bookers Assigned", description: "This salesman has no order bookers assigned for this duty.", variant: "destructive" });
        return;
      }
      
      setIsReportLoading(true);
      setIsReportDialogOpen(true);
      setReportData({ data: null, assignment });
      
      try {
        const assignmentStartUTC = startOfDay(new Date(assignment.date));
        const assignmentEndUTC = endOfDay(new Date(assignment.date));

        const relevantOrders = orders.filter(order => {
            const orderDateUTC = new Date(order.date);
            const bookerMatch = assignment.assignedOrderBookerIds.includes(order.orderBookerId);
            const dateMatch = isWithinInterval(orderDateUTC, { start: assignmentStartUTC, end: assignmentEndUTC });
            return bookerMatch && dateMatch;
        });

        if (relevantOrders.length === 0) {
            toast({ title: "No Data", description: "No orders found for this assignment's date and order bookers." });
            setReportData({ data: { orders: [], totals: {} as any, productSummary: [] }, assignment });
            setIsReportLoading(false);
            return;
        }

        const totals = relevantOrders.reduce((acc, order) => {
            acc.totalAmount += order.totalAmount || 0;
            acc.amountPaid += order.amountPaid || 0;
            acc.outstanding += order.outstandingAmountForThisOrder || 0;
            acc.previousBalance += order.previousShopBalance || 0;
            if(order.returnedItems) {
                order.returnedItems.forEach(ri => {
                    const product = products.find(p => p.id === ri.productId);
                    const returnValue = (ri.returnedQuantity || 0) * (ri.unitPrice || 0);
                    acc.totalReturnValue += returnValue;
                    if(product && product.piecesPerBox > 0){
                        acc.returnedBoxes += Math.floor((ri.returnedQuantity || 0) / product.piecesPerBox);
                        acc.returnedPieces += (ri.returnedQuantity || 0) % product.piecesPerBox;
                    } else {
                        acc.returnedPieces += (ri.returnedQuantity || 0);
                    }
                });
            }
            return acc;
        }, { totalAmount: 0, amountPaid: 0, outstanding: 0, returnedBoxes: 0, returnedPieces: 0, previousBalance: 0, totalReturnValue: 0 });

        const productLoad = new Map<string, { productName: string; totalPieces: number }>();
        
        relevantOrders.forEach(order => {
          order.items.forEach(item => {
            const product = products.find(p => p.id === item.productId);
            if (!product) return;
        
            const piecesPerBox = Number(product.piecesPerBox) || 0;
            if (piecesPerBox <= 0) return;
            
            const boxQty = Number(item.boxQuantity) || 0;
            const pieceQty = Number(item.pieceQuantity) || 0;
        
            const totalPiecesForItem = (boxQty * piecesPerBox) + pieceQty;
        
            const existingLoad = productLoad.get(item.productId);
            if (existingLoad) {
              existingLoad.totalPieces = (Number(existingLoad.totalPieces) || 0) + totalPiecesForItem;
            } else {
              productLoad.set(item.productId, {
                productName: item.productName,
                totalPieces: totalPiecesForItem,
              });
            }
          });
        });
        
        const productSummary = Array.from(productLoad.entries()).map(([productId, load]) => {
            const product = products.find(p => p.id === productId);
            const piecesPerBox = Number(product?.piecesPerBox) || 1;
            const totalPieces = Number(load.totalPieces) || 0;

            return {
                productId,
                productName: load.productName,
                totalBoxes: Math.floor(totalPieces / piecesPerBox),
                totalPieces: totalPieces % piecesPerBox,
            };
        }).sort((a, b) => a.productName.localeCompare(b.productName));


        setReportData({ data: { orders: relevantOrders, totals, productSummary }, assignment });

      } catch (e: any) {
          console.error("Error generating report:", e);
          toast({ title: "Error", description: `Failed to generate report: ${e.message}`, variant: "destructive" });
          setIsReportDialogOpen(false);
      }
      setIsReportLoading(false);
  }

  const handleDownloadPdf = () => {
    if (!reportData.data || !reportData.assignment) return;
    
    const doc = new jsPDF('l', 'mm', 'a4');
    const assignment = reportData.assignment;
    const dataForPdf = reportData.data;

    addReportHeader(doc, "Salesman Daily Report");
    
    const topMargin = 35;
    doc.setFontSize(10);
    doc.text(`Salesman: ${assignment.salesmanName}`, 14, topMargin);
    doc.text(`Date: ${format(new Date(assignment.date), 'PPP')}`, doc.internal.pageSize.getWidth() - 14, topMargin, { align: 'right' });
    doc.text(`Assigned Areas: ${assignment.assignedAreaNames.join(', ')}`, 14, topMargin + 5);

    const head = [
        [
            { content: 'S.No', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Order\nBooker', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Shop', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Order Details', colSpan: 3, styles: { halign: 'center' } },
            { content: 'Prev\nBalance', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Total Bill', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Outstanding', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Payment\nReceived', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Returns', colSpan: 2, styles: { halign: 'center' } },
        ],
        [
            { content: 'Product' },
            { content: 'B' },
            { content: 'P' },
            { content: 'B' },
            { content: 'P' },
        ]
    ];

    const body: any[] = [];
    dataForPdf.orders.forEach((order, orderIndex) => {
        const orderItemCount = order.items.length || 1;

        const returnInfo = (order.returnedItems || []).reduce((acc, item) => {
          const product = products.find(p => p.id === item.productId);
          if (product && product.piecesPerBox > 0) {
              acc.boxes += Math.floor((item.returnedQuantity || 0) / product.piecesPerBox);
              acc.pieces += (item.returnedQuantity || 0) % product.piecesPerBox;
          } else {
              acc.pieces += (item.returnedQuantity || 0);
          }
          return acc;
        }, { boxes: 0, pieces: 0 });

        if (order.items.length === 0) {
            body.push([
                { content: orderIndex + 1 },
                { content: order.orderBookerName },
                { content: order.shopName },
                { content: 'No items in this order', colSpan: 3 },
                { content: `Rs. ${(order.previousShopBalance || 0).toFixed(2)}` },
                { content: `Rs. ${(order.totalAmount || 0).toFixed(2)}` },
                { content: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, styles: { textColor: [220, 38, 38] } },
                { content: '' },
                { content: returnInfo.boxes > 0 ? returnInfo.boxes : '' }, 
                { content: returnInfo.pieces > 0 ? returnInfo.pieces : '' },
            ]);
        } else {
            order.items.forEach((item, index) => {
                const orderDetailsRow = [
                    item.productName,
                    { content: item.boxQuantity || 0 },
                    { content: item.pieceQuantity || 0 },
                ];

                if (index === 0) {
                    body.push([
                        { content: orderIndex + 1, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: order.orderBookerName, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: order.shopName, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        ...orderDetailsRow,
                        { content: `Rs. ${(order.previousShopBalance || 0).toFixed(2)}`, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: `Rs. ${(order.totalAmount || 0).toFixed(2)}`, rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, rowSpan: orderItemCount, styles: { valign: 'middle', textColor: [220, 38, 38] } },
                        { content: '', rowSpan: orderItemCount, styles: { valign: 'middle' } },
                        { content: returnInfo.boxes > 0 ? returnInfo.boxes : '', rowSpan: orderItemCount, styles: { valign: 'middle' } }, 
                        { content: returnInfo.pieces > 0 ? returnInfo.pieces : '', rowSpan: orderItemCount, styles: { valign: 'middle' } },
                    ]);
                } else {
                    body.push([ ...orderDetailsRow ]);
                }
            });
        }
    });
    
    const grandTotalRow = [
        { content: 'Grand Total', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0,0,0] } },
        { content: `Rs. ${(dataForPdf.totals.previousBalance || 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0,0,0] } },
        { content: `Rs. ${(dataForPdf.totals.totalAmount || 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0,0,0] } },
        { content: `Rs. ${(dataForPdf.totals.outstanding || 0).toFixed(2)}`, styles: { fontStyle: 'bold', textColor: [220, 38, 38], fillColor: [243, 244, 246] } },
        { content: '', styles: { fillColor: [243, 244, 246] } }, // Payment Received
        { content: (dataForPdf.totals.returnedBoxes || 0) > 0 ? dataForPdf.totals.returnedBoxes : '', styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0,0,0] } },
        { content: (dataForPdf.totals.returnedPieces || 0) > 0 ? dataForPdf.totals.returnedPieces : '', styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0,0,0] } },
    ];
    
    (doc as any).autoTable({
        head: head,
        body: body,
        foot: [grandTotalRow],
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
            10: { cellWidth: 8 },    // B (Return)
            11: { cellWidth: 8 },   // P (Return)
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

    const productSummaryBody: any[] = dataForPdf.productSummary.map((item, i) => [i + 1, item.productName, item.totalBoxes, item.totalPieces]);
    const productSummaryFoot = [
        [
            { content: 'Total', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0, 0, 0] } },
            { content: dataForPdf.productSummary.reduce((acc, item) => acc + (item.totalBoxes || 0), 0), styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0, 0, 0] } },
            { content: dataForPdf.productSummary.reduce((acc, item) => acc + (item.totalPieces || 0), 0), styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0, 0, 0] } },
        ]
    ];
    
    (doc as any).autoTable({
        head: [['S.No.', 'Product Name', 'Total Boxes', 'Total Pieces']],
        body: productSummaryBody,
        foot: productSummaryFoot,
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
    doc.save(`billing_${assignment.salesmanName}_${format(new Date(assignment.date), 'yyyy-MM-dd')}.pdf`);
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
        <CardHeader><CardTitle className="text-2xl font-headline flex items-center"><Route className="mr-2 h-6 w-6 text-primary" /> Daily Assignments</CardTitle><CardDescription>Assign duties to order bookers and salesmen for daily routes.</CardDescription></CardHeader>
        <CardContent>
          <Tabs defaultValue="booker">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="booker">Order Booker Duty</TabsTrigger>
              <TabsTrigger value="salesman">Salesman Duty</TabsTrigger>
            </TabsList>
            
            <TabsContent value="booker" className="mt-4">
              <div className="flex justify-between items-center mb-4">
                 <Popover>
                    <PopoverTrigger asChild>
                      <Button id="date" variant={"outline"} className={cn("w-[240px] justify-start text-left font-normal", !bookerDutyDate && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {bookerDutyDate ? format(bookerDutyDate, "PPP") : <span>Pick a date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar initialFocus mode="single" selected={bookerDutyDate} onSelect={setBookerDutyDate} />
                    </PopoverContent>
                  </Popover>
                <Button onClick={openNewBookerDialog} className="bg-accent hover:bg-accent/90">
                  <PlusCircle className="mr-2 h-5 w-5" /> Assign Order Booker
                </Button>
              </div>
              {filteredBookerAssignments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No order booker assignments found for the selected date.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Order Booker</TableHead><TableHead>Area(s)</TableHead><TableHead>Store</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {filteredBookerAssignments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                        <TableCell>{a.orderBookerName}</TableCell>
                        <TableCell>{(a.areaNames || []).join(', ')}</TableCell>
                        <TableCell>{a.storeName || 'N/A'}</TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button variant="outline" size="icon" onClick={() => handleBookerEdit(a)}><Edit3 className="h-4 w-4" /></Button>
                          <Button variant="destructive" size="icon" onClick={() => handleBookerDelete(a.id)}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="salesman" className="mt-4">
              <div className="flex justify-between items-center mb-4">
                <Popover>
                    <PopoverTrigger asChild>
                      <Button id="salesman-date" variant={"outline"} className={cn("w-[240px] justify-start text-left font-normal", !salesmanDutyDate && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {salesmanDutyDate ? format(salesmanDutyDate, "PPP") : <span>Pick a date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar initialFocus mode="single" selected={salesmanDutyDate} onSelect={setSalesmanDutyDate} />
                    </PopoverContent>
                  </Popover>
                <Button onClick={openNewSalesmanDialog} className="bg-accent hover:bg-accent/90">
                  <PlusCircle className="mr-2 h-5 w-5" /> Assign Salesman
                </Button>
              </div>
              {filteredSalesmanAssignments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No salesman assignments found for the selected date.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Salesman</TableHead><TableHead>Assigned Areas</TableHead><TableHead>Assigned To Order Bookers</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {filteredSalesmanAssignments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                        <TableCell>{a.salesmanName}</TableCell>
                        <TableCell>{(a.assignedAreaNames || []).join(', ')}</TableCell>
                        <TableCell>{(a.assignedOrderBookerNames || []).join(', ')}</TableCell>
                         <TableCell className="text-right space-x-2">
                          <Button variant="outline" size="sm" onClick={() => handleViewReport(a)}><FileBarChart2 className="mr-2 h-4 w-4"/>Billing</Button>
                          <Button variant="outline" size="icon" onClick={() => handleSalesmanEdit(a)}><Edit3 className="h-4 w-4" /></Button>
                          <Button variant="destructive" size="icon" onClick={() => handleSalesmanDelete(a.id)}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Order Booker Assignment Dialog */}
      <Dialog open={isBookerDialogOpen} onOpenChange={setIsBookerDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingBookerAssignment ? 'Edit' : 'Create'} Order Booker Assignment</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start">{bookerFormData.date ? format(bookerFormData.date, "PPP") : "Pick a date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={bookerFormData.date} onSelect={(d) => setBookerFormData(p => ({...p, date: d}))} /></PopoverContent></Popover></div>
            <div><Label>Order Booker</Label><Select value={bookerFormData.orderBookerId} onValueChange={(v) => setBookerFormData(p => ({...p, orderBookerId: v}))}><SelectTrigger><SelectValue placeholder="Select booker..."/></SelectTrigger><SelectContent>{orderBookers.map(b => <SelectItem key={b.uid} value={b.uid}>{b.displayName}</SelectItem>)}</SelectContent></Select></div>
            <div>
              <Label>Areas</Label>
              <ScrollArea className="h-32 w-full rounded-md border p-2">
                  <div className="grid grid-cols-1 gap-2">
                      {areas.map(a => (
                          <div key={a.id} className="flex items-center space-x-2">
                            <Checkbox 
                              id={`booker-area-${a.id}`} 
                              checked={bookerFormData.areaIds.includes(a.id)}
                              onCheckedChange={(checked) => handleBookerAreaCheckboxChange(a.id, !!checked)}
                            />
                            <Label htmlFor={`booker-area-${a.id}`} className="font-normal">{a.name}</Label>
                          </div>
                      ))}
                  </div>
              </ScrollArea>
            </div>
            <div>
              <Label>Store</Label>
              <Select value={bookerFormData.storeId} onValueChange={(v) => setBookerFormData(p => ({...p, storeId: v}))}>
                  <SelectTrigger><SelectValue placeholder="Select store..."/></SelectTrigger>
                  <SelectContent>
                      {stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleBookerFormSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : 'Save'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Salesman Assignment Dialog */}
      <Dialog open={isSalesmanDialogOpen} onOpenChange={setIsSalesmanDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingSalesmanAssignment ? 'Edit' : 'Create'} Salesman Assignment</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start">{salesmanFormData.date ? format(salesmanFormData.date, "PPP") : "Pick a date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={salesmanFormData.date} onSelect={(d) => setSalesmanFormData(p => ({...p, date: d}))} /></PopoverContent></Popover></div>
            <div><Label>Salesman</Label><Select value={salesmanFormData.salesmanId} onValueChange={(v) => setSalesmanFormData(p => ({...p, salesmanId: v}))}><SelectTrigger><SelectValue placeholder="Select salesman..."/></SelectTrigger><SelectContent>{salesmen.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
            <div>
                <Label>Assign Areas</Label>
                <ScrollArea className="h-32 w-full rounded-md border p-2">
                  <div className="grid grid-cols-1 gap-2">
                      {areas.map(a => (
                          <div key={a.id} className="flex items-center space-x-2">
                            <Checkbox 
                              id={`area-${a.id}`} 
                              checked={(salesmanFormData.assignedAreaIds || []).includes(a.id)}
                              onCheckedChange={(checked) => handleAreaCheckboxChange(a.id, !!checked)}
                            />
                            <Label htmlFor={`area-${a.id}`} className="font-normal">{a.name}</Label>
                          </div>
                      ))}
                  </div>
                </ScrollArea>
            </div>
            <div>
                <Label>Assign to Order Bookers</Label>
                 <ScrollArea className="h-32 w-full rounded-md border p-2">
                    <div className="grid grid-cols-1 gap-2">
                        {orderBookers.map(b => (
                            <div key={b.uid} className="flex items-center space-x-2">
                              <Checkbox 
                                id={`booker-${b.uid}`} 
                                checked={(salesmanFormData.assignedOrderBookerIds || []).includes(b.uid)}
                                onCheckedChange={(checked) => handleBookerCheckboxChange(b.uid, !!checked)}
                              />
                              <Label htmlFor={`booker-${b.uid}`} className="font-normal">{b.displayName}</Label>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            </div>
          </div>
          <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleSalesmanFormSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : 'Save'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Dialog */}
      <Dialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen}>
        <DialogContent className="max-w-6xl">
          <DialogHeader>
            <DialogTitle className="font-headline">Salesman Daily Report</DialogTitle>
            <DialogDescription>
              {reportData.assignment && (
                `Salesman: ${reportData.assignment.salesmanName} | Date: ${format(new Date(reportData.assignment.date), 'PPP')}`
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
                    <h1 className="text-2xl font-bold text-gray-800">Laraib Traders</h1>
                    <p>Contact: 0341-3551934</p>
                    <p className="text-lg font-semibold text-gray-700">Salesman Daily Report</p>
                </header>
                 <div className="mb-6 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div>
                        <span className="font-semibold text-gray-700">Salesman:</span>
                        <span className="ml-2">{reportData.assignment?.salesmanName}</span>
                    </div>
                    <div className="text-right">
                        <span className="font-semibold text-gray-700">Date:</span>
                        <span className="ml-2">{reportData.assignment ? format(new Date(reportData.assignment.date), 'PPP') : ''}</span>
                    </div>
                    <div className="col-span-2">
                        <span className="font-semibold text-gray-700">Assigned Areas:</span>
                        <span className="ml-2">{reportData.assignment?.assignedAreaNames.join(', ')}</span>
                    </div>
                </div>
                <h2 className="text-xl font-bold text-center mb-4 border-b-2 border-gray-300 pb-2 text-gray-800">
                    Daily Billing Summary
                </h2>
                
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead rowSpan={2} className="border border-b-2 border-gray-400 align-middle">Order Booker</TableHead>
                                <TableHead rowSpan={2} className="border border-b-2 border-gray-400 align-middle">Shop</TableHead>
                                <TableHead colSpan={3} className="text-center border-y border-b-2 border-gray-400">Order Details</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Prev Balance</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Total Bill</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Outstanding</TableHead>
                                <TableHead rowSpan={2} className="text-center border border-b-2 border-gray-400 align-middle">Payment Received</TableHead>
                                <TableHead colSpan={2} className="text-center border-y border-b-2 border-gray-400">Returns</TableHead>
                            </TableRow>
                            <TableRow>
                                <TableHead className="text-center border-b-2 border-gray-400">Product</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">B</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">P</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">B</TableHead>
                                <TableHead className="text-center border-b-2 border-gray-400">P</TableHead>
                            </TableRow>
                        </TableHeader>
                      <TableBody>
                         {(reportData.data.orders as Order[]).length === 0 ? (
                            <TableRow><TableCell colSpan={11} className="text-center h-24 border border-gray-400">No billing data.</TableCell></TableRow>
                         ) : (reportData.data.orders as Order[]).map((order) => {
                            const heavyBorderStyle = "1px solid #6b7280";
                            const returnInfo = (order.returnedItems || []).reduce((acc, item) => {
                                const product = products.find(p => p.id === item.productId);
                                if (product && product.piecesPerBox > 0) {
                                    acc.boxes += Math.floor((item.returnedQuantity || 0) / product.piecesPerBox);
                                    acc.pieces += (item.returnedQuantity || 0) % product.piecesPerBox;
                                } else {
                                    acc.pieces += (item.returnedQuantity || 0);
                                }
                                return acc;
                            }, { boxes: 0, pieces: 0 });
                            
                            return (
                                <React.Fragment key={order.id}>
                                  {order.items.length === 0 && (
                                    <TableRow key={`${order.id}-empty`} className='text-xs'>
                                      <TableCell style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>{order.orderBookerName}</TableCell>
                                      <TableCell style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>{order.shopName}</TableCell>
                                      <TableCell colSpan={3} style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>No items in this order</TableCell>
                                      <TableCell className="text-center" style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>Rs. {(order.previousShopBalance || 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-center font-semibold" style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>Rs. {(order.totalAmount || 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-center text-red-600" style={{ verticalAlign: 'middle', borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>Rs. {(order.outstandingAmountForThisOrder || 0).toFixed(2)}</TableCell>
                                      <TableCell style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}></TableCell>
                                      <TableCell style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db' }}>{returnInfo.boxes > 0 ? returnInfo.boxes : ''}</TableCell>
                                      <TableCell style={{ borderBottom: heavyBorderStyle, borderLeft: '1px solid #d1d5db', borderRight: '1px solid #d1d5db' }}>{returnInfo.pieces > 0 ? returnInfo.pieces : ''}</TableCell>
                                    </TableRow>
                                  )}
                                  {order.items.map((item, itemIndex) => {
                                    const isLastItem = itemIndex === order.items.length - 1;
                                    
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
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{order.orderBookerName}</TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{order.shopName}</TableCell>
                                            </>
                                          )}
                                          <TableCell style={firstItemCellStyle}>{item.productName}</TableCell>
                                          <TableCell className="text-center" style={firstItemCellStyle}>{item.boxQuantity || 0}</TableCell>
                                          <TableCell className="text-center" style={firstItemCellStyle}>{item.pieceQuantity || 0}</TableCell>
                                          {itemIndex === 0 && (
                                            <>
                                              <TableCell rowSpan={order.items.length} className="text-center" style={mergedCellStyle}>Rs. {(order.previousShopBalance || 0).toFixed(2)}</TableCell>
                                              <TableCell rowSpan={order.items.length} className="text-center font-semibold" style={mergedCellStyle}>Rs. {(order.totalAmount || 0).toFixed(2)}</TableCell>
                                              <TableCell rowSpan={order.items.length} className="text-center text-red-600" style={mergedCellStyle}>Rs. {(order.outstandingAmountForThisOrder || 0).toFixed(2)}</TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}></TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{returnInfo.boxes > 0 ? returnInfo.boxes : ''}</TableCell>
                                              <TableCell rowSpan={order.items.length} style={mergedCellStyle}>{returnInfo.pieces > 0 ? returnInfo.pieces : ''}</TableCell>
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
                            <TableCell colSpan={6} className="text-right border-x border-y-2 border-gray-400">Grand Total</TableCell>
                            <TableCell className="text-center border-x border-y-2 border-gray-400">Rs. {(reportData.data.totals.previousBalance || 0).toFixed(2)}</TableCell>
                            <TableCell className="text-center font-extrabold border-x border-y-2 border-gray-400">Rs. {(reportData.data.totals.totalAmount || 0).toFixed(2)}</TableCell>
                            <TableCell className="text-center text-red-600 border-x border-y-2 border-gray-400">Rs. {(reportData.data.totals.outstanding || 0).toFixed(2)}</TableCell>
                            <TableCell className="border-x border-y-2 border-gray-400"></TableCell>
                            <TableCell className="text-center border-x border-y-2 border-gray-400">{(reportData.data.totals.returnedBoxes || 0) > 0 ? reportData.data.totals.returnedBoxes : ''}</TableCell>
                            <TableCell className="text-center border-x border-y-2 border-gray-400">{(reportData.data.totals.returnedPieces || 0) > 0 ? reportData.data.totals.returnedPieces : ''}</TableCell>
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
                            <TableHead className="text-center border-y-2 border-x border-gray-400">Total Boxes</TableHead>
                            <TableHead className="text-center border-y-2 border-x border-gray-400">Total Pieces</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(reportData.data.productSummary || []).length === 0 ? (
                          <TableRow><TableCell colSpan={3} className="text-center h-24 border border-gray-400">No products found in these orders.</TableCell></TableRow>
                      ) : (reportData.data.productSummary || []).map((item, i) => (
                          <TableRow key={i}>
                              <TableCell className="font-medium border-x border-b border-gray-400">{item.productName}</TableCell>
                              <TableCell className="text-center border-x border-b border-gray-400">{item.totalBoxes}</TableCell>
                              <TableCell className="text-center border-x border-b border-gray-400">{item.totalPieces}</TableCell>
                          </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow className="font-bold bg-gray-100">
                        <TableCell className="text-right border-y-2 border-x border-gray-400">Total</TableCell>
                        <TableCell className="text-center border-y-2 border-x border-gray-400">
                          {(reportData.data.productSummary || []).reduce((acc, item) => acc + (item.totalBoxes || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center border-y-2 border-x border-gray-400">
                           {(reportData.data.productSummary || []).reduce((acc, item) => acc + (item.totalPieces || 0), 0)}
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
