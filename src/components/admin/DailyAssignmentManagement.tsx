
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlusCircle, Edit3, Trash2, Route, Loader2, Calendar as CalendarIcon, UserSquare, ClipboardList, FileBarChart2, Printer, Download, Landmark } from 'lucide-react';
import type { DailyAssignment, UserProfile, Area, Salesman, SalesmanAssignment, Product, Order, Store, ReturnedItem } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, isValid, startOfDay, endOfDay, isWithinInterval } from "date-fns";
import { cn } from "@/lib/utils";
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, Timestamp, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '../ui/scroll-area';

interface BillingData {
    orders: Order[];
    totals: {
        subtotal: number;
        totalAmount: number;
        amountPaid: number;
        outstanding: number;
        returnedBoxes: number;
        returnedPieces: number;
    };
    productSummary: {
      productName: string;
      totalBoxes: number;
      totalPieces: number;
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
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  // State for Order Booker Assignment Dialog
  const [isBookerDialogOpen, setIsBookerDialogOpen] = useState(false);
  const [editingBookerAssignment, setEditingBookerAssignment] = useState<DailyAssignment | null>(null);
  const [bookerFormData, setBookerFormData] = useState<{ date: Date | undefined, orderBookerId: string, areaId: string, storeId: string }>({
    date: new Date(),
    orderBookerId: "",
    areaId: "",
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
      const [bookerAssignmentsSnap, salesmanAssignmentsSnap, usersSnap, areasSnap, salesmenSnap, productsSnap, storesSnap, ordersSnap] = await Promise.all([
        getDocs(collection(db, "assignments")),
        getDocs(collection(db, "salesmanAssignments")),
        getDocs(collection(db, "users")),
        getDocs(collection(db, "areas")),
        getDocs(collection(db, "salesmen")),
        getDocs(collection(db, "products")),
        getDocs(collection(db, "stores")),
        getDocs(query(collection(db, "orders"))),
      ]);

      setBookerAssignments(bookerAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment)));
      setSalesmanAssignments(salesmanAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SalesmanAssignment)));
      setOrderBookers(usersSnap.docs.filter(d => d.data().role === 'order booker').map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      setAreas(areasSnap.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
      setSalesmen(salesmenSnap.docs.map(s => ({ id: s.id, ...s.data() } as Salesman)));
      setProducts(productsSnap.docs.map(p => ({ id: p.id, ...p.data() } as Product)));
      setStores(storesSnap.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
      setOrders(ordersSnap.docs.map(o => ({ id: o.id, ...o.data() } as Order)));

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
  const handleBookerFormSubmit = async () => {
    if (!bookerFormData.date || !bookerFormData.orderBookerId || !bookerFormData.areaId || !bookerFormData.storeId) {
      toast({ title: "Validation Error", description: "Date, order booker, area, and store are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedBooker = orderBookers.find(d => d.uid === bookerFormData.orderBookerId);
    const selectedArea = areas.find(a => a.id === bookerFormData.areaId);
    const selectedStore = stores.find(s => s.id === bookerFormData.storeId);

    const assignmentData = {
      date: startOfDay(bookerFormData.date).toISOString(),
      orderBookerId: bookerFormData.orderBookerId,
      orderBookerName: selectedBooker?.displayName || '',
      areaId: bookerFormData.areaId,
      areaName: selectedArea?.name || '',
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
        areaId: assignment.areaId,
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
    setBookerFormData({ date: new Date(), orderBookerId: "", areaId: "", storeId: "" });
    setIsBookerDialogOpen(true);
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
        const startDate = startOfDay(new Date(assignment.date));
        const endDate = endOfDay(new Date(assignment.date));

        const relevantOrders = orders.filter(order => {
            const orderDate = new Date(order.date);
            const bookerMatch = assignment.assignedOrderBookerIds.includes(order.orderBookerId);
            const dateMatch = isWithinInterval(orderDate, { start: startDate, end: endDate });
            return bookerMatch && dateMatch;
        });

        if (relevantOrders.length === 0) {
            toast({ title: "No Data", description: "No orders found for this assignment's date and order bookers." });
            setReportData({ data: { orders: [], totals: {} as any, productSummary: [] }, assignment });
            setIsReportLoading(false);
            return;
        }

        const totals = relevantOrders.reduce((acc, order) => {
            acc.subtotal += order.subtotal;
            acc.totalAmount += order.totalAmount;
            acc.amountPaid += order.amountPaid || 0;
            acc.outstanding += order.outstandingAmountForThisOrder || 0;
            if(order.returnedItems) {
                order.returnedItems.forEach(ri => {
                    const product = products.find(p => p.id === ri.productId);
                    if(product && product.piecesPerBox > 0){
                        acc.returnedBoxes += Math.floor(ri.returnedQuantity / product.piecesPerBox);
                        acc.returnedPieces += ri.returnedQuantity % product.piecesPerBox;
                    } else {
                        acc.returnedPieces += ri.returnedQuantity;
                    }
                });
            }
            return acc;
        }, { subtotal: 0, totalAmount: 0, amountPaid: 0, outstanding: 0, returnedBoxes: 0, returnedPieces: 0 });

        // Robust product summary calculation
        const productLoad = new Map<string, { productName: string; totalPieces: number }>();
        relevantOrders.forEach(order => {
          order.items.forEach(item => {
            const product = products.find(p => p.id === item.productId);
            if (!product) return;

            const piecesPerBox = Number(product.piecesPerBox);
            if (isNaN(piecesPerBox) || piecesPerBox <= 0) return;

            const boxQty = Number(item.boxQuantity || 0);
            const pieceQty = Number(item.pieceQuantity || 0);
            const totalPiecesForItem = (boxQty * piecesPerBox) + pieceQty;

            const existingLoad = productLoad.get(item.productId);
            if (existingLoad) {
              existingLoad.totalPieces += totalPiecesForItem;
            } else {
              productLoad.set(item.productId, {
                productName: item.productName,
                totalPieces: totalPiecesForItem,
              });
            }
          });
        });
        
        const productSummary = Array.from(productLoad.values()).map(load => {
            const product = products.find(p => p.name === load.productName);
            if (!product) return { productName: load.productName, totalBoxes: 0, totalPieces: load.totalPieces };

            const piecesPerBox = Number(product.piecesPerBox);
            if (isNaN(piecesPerBox) || piecesPerBox <= 0) {
                return { productName: load.productName, totalBoxes: 0, totalPieces: load.totalPieces };
            }

            const totalBoxes = Math.floor(load.totalPieces / piecesPerBox);
            const remainingPieces = load.totalPieces % piecesPerBox;

            return {
                productName: load.productName,
                totalBoxes: totalBoxes,
                totalPieces: remainingPieces,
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

  const addPdfFooter = (pdf: jsPDF) => {
      const pageCount = pdf.internal.getNumberOfPages();
      const date = new Date();
      const footerText1 = `Generated on: ${date.toLocaleString()}`;
      const footerText2 = "This is a system-generated document.";

      for (let i = 1; i <= pageCount; i++) {
          pdf.setPage(i);
          const pageSize = pdf.internal.pageSize;
          const pgWidth = pageSize.getWidth();
          const pgHeight = pageSize.getHeight();
          pdf.setFontSize(8);
          pdf.setTextColor(150);
          pdf.text(footerText1, 14, pgHeight - 10);
          pdf.text(footerText2, pgWidth / 2, pgHeight - 10, { align: 'center' });
      }
  };

  const handleDownloadPdf = () => {
    const input = document.getElementById('report-content');
    if (!input || !reportData.assignment) return;
    
    const elementsToHide = input.querySelectorAll('.no-print');
    for (const el of elementsToHide) {
        (el as HTMLElement).style.display = 'none';
    }

    const originalStyles = {
        maxHeight: input.style.maxHeight,
        overflowY: input.style.overflowY
    };
    
    input.style.maxHeight = 'none';
    input.style.overflowY = 'visible';

    html2canvas(input, { 
        scale: 2, 
        useCORS: true,
        height: input.scrollHeight,
        windowHeight: input.scrollHeight
    }).then((canvas) => {
        input.style.maxHeight = originalStyles.maxHeight;
        input.style.overflowY = originalStyles.overflowY;
        for (const el of elementsToHide) {
            (el as HTMLElement).style.display = '';
        }

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('l', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        
        const imgProps = pdf.getImageProperties(imgData);
        const imgWidth = imgProps.width;
        const imgHeight = imgProps.height;
        
        const ratio = imgWidth / pdfWidth;
        const canvasHeightOnPdf = imgHeight / ratio;

        let heightLeft = canvasHeightOnPdf;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, canvasHeightOnPdf);
        heightLeft -= pdfHeight;

        while (heightLeft > 0) {
            position = -heightLeft;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, canvasHeightOnPdf);
            heightLeft -= pdfHeight;
        }
        
        addPdfFooter(pdf);
        
        pdf.save(`billing_${reportData.assignment?.salesmanName}_${format(new Date(reportData.assignment?.date ?? new Date()), 'yyyy-MM-dd')}.pdf`);
    });
  };

  const handlePrint = () => {
    const printContent = document.getElementById('report-content');
    if (!printContent) return;

    const originalContents = document.body.innerHTML;
    const printArea = printContent.cloneNode(true) as HTMLElement;

    const style = document.createElement('style');
    style.innerHTML = `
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
          margin: 0;
          padding: 0;
        }
        .no-print {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);

    document.body.innerHTML = '';
    document.body.appendChild(printArea);

    window.print();

    document.body.innerHTML = originalContents;
    document.head.removeChild(style);
    
    setTimeout(() => {
      // Re-initialize any state if needed after print dialog closes,
      // or simply let the component re-render. A reload is a bit heavy.
      // For this case, we can just ensure our dialogs are closed if they were.
       setIsReportDialogOpen(true); // Re-open dialog to restore view state
    }, 100);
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
              <div className="flex justify-end mb-4">
                <Button onClick={openNewBookerDialog} className="bg-accent hover:bg-accent/90">
                  <PlusCircle className="mr-2 h-5 w-5" /> Assign Order Booker
                </Button>
              </div>
              {bookerAssignments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No order booker assignments found.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Order Booker</TableHead><TableHead>Area</TableHead><TableHead>Store</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {bookerAssignments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                        <TableCell>{a.orderBookerName}</TableCell>
                        <TableCell>{a.areaName}</TableCell>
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
              <div className="flex justify-end mb-4">
                <Button onClick={openNewSalesmanDialog} className="bg-accent hover:bg-accent/90">
                  <PlusCircle className="mr-2 h-5 w-5" /> Assign Salesman
                </Button>
              </div>
              {salesmanAssignments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No salesman assignments found.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Salesman</TableHead><TableHead>Assigned Areas</TableHead><TableHead>Assigned To Order Bookers</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {salesmanAssignments.map((a) => (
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
            <div><Label>Area</Label><Select value={bookerFormData.areaId} onValueChange={(v) => setBookerFormData(p => ({...p, areaId: v}))}><SelectTrigger><SelectValue placeholder="Select area..."/></SelectTrigger><SelectContent>{areas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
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
        <DialogContent className="max-w-7xl">
          <DialogHeader>
            <DialogTitle className="font-headline">Salesman Daily Report</DialogTitle>
          </DialogHeader>
          <div id="report-content" className="max-h-[70vh] overflow-y-auto printable-area">
            {isReportLoading ? (
              <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-spin text-primary" /> <p className="ml-2">Generating Report...</p></div>
            ) : !reportData.data || !reportData.data.orders ? (
                <div className="flex items-center justify-center h-48">
                    <p className="text-muted-foreground">No data available for this report.</p>
                </div>
            ) : (
              <div className="p-4 bg-white text-black font-sans text-sm border-2 border-gray-400">
                <header className="mb-6 text-center">
                    <h1 className="text-2xl font-bold text-gray-800">Laraib Traders</h1>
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

                <Table className="border border-gray-400">
                    <TableHeader>
                        <TableRow className="text-xs">
                            <TableHead rowSpan={2} className="border border-gray-400 align-middle">Order Booker</TableHead>
                            <TableHead rowSpan={2} className="border border-gray-400 align-middle">Shop</TableHead>
                            <TableHead colSpan={3} className="text-center border border-gray-400">Order Details</TableHead>
                            <TableHead rowSpan={2} className="text-right border border-gray-400 align-middle">Subtotal</TableHead>
                            <TableHead rowSpan={2} className="text-right border border-gray-400 align-middle">Total</TableHead>
                            <TableHead rowSpan={2} className="text-right border border-gray-400 align-middle">To be Paid</TableHead>
                            <TableHead rowSpan={2} className="text-right border border-gray-400 align-middle">Outstanding</TableHead>
                            <TableHead rowSpan={2} className="text-right border border-gray-400 align-middle">Payment Received</TableHead>
                            <TableHead colSpan={2} className="text-center border border-gray-400">Returns</TableHead>
                            <TableHead rowSpan={2} className="text-right border border-gray-400 align-middle">Remarks</TableHead>
                        </TableRow>
                        <TableRow className="text-xs">
                            <TableHead className="text-center border border-gray-400">Product</TableHead>
                            <TableHead className="text-center border border-gray-400">B</TableHead>
                            <TableHead className="text-center border border-gray-400">P</TableHead>
                            <TableHead className="text-center border border-gray-400">B</TableHead>
                            <TableHead className="text-center border border-gray-400">P</TableHead>
                        </TableRow>
                    </TableHeader>
                  <TableBody>
                     {(reportData.data.orders as Order[]).length === 0 ? (
                        <TableRow><TableCell colSpan={13} className="text-center h-24 border border-gray-400">No billing data.</TableCell></TableRow>
                     ) : (reportData.data.orders as Order[]).map((order) => (
                        <React.Fragment key={order.id}>
                          {order.items.map((item, itemIndex) => (
                            <TableRow key={`${order.id}-${item.productId}`} className="text-xs">
                              {itemIndex === 0 && (
                                <>
                                  <TableCell rowSpan={order.items.length} className="border border-gray-400 align-top">{order.orderBookerName}</TableCell>
                                  <TableCell rowSpan={order.items.length} className="border border-gray-400 align-top">{order.shopName}</TableCell>
                                </>
                              )}
                              <TableCell className="border border-gray-400">{item.productName}</TableCell>
                              <TableCell className="text-center border border-gray-400">{item.boxQuantity || 0}</TableCell>
                              <TableCell className="text-center border border-gray-400">{item.pieceQuantity || 0}</TableCell>
                              {itemIndex === 0 && (
                                <>
                                  <TableCell rowSpan={order.items.length} className="text-right border border-gray-400 align-top">Rs. {order.subtotal.toFixed(2)}</TableCell>
                                  <TableCell rowSpan={order.items.length} className="text-right font-semibold border border-gray-400 align-top">Rs. {order.totalAmount.toFixed(2)}</TableCell>
                                  <TableCell rowSpan={order.items.length} className="text-right border border-gray-400 align-top">Rs. {(order.amountPaid || 0).toFixed(2)}</TableCell>
                                  <TableCell rowSpan={order.items.length} className="text-right text-red-600 border border-gray-400 align-top">Rs. {(order.outstandingAmountForThisOrder || 0).toFixed(2)}</TableCell>
                                  <TableCell rowSpan={order.items.length} className="border border-gray-400"></TableCell>
                                  <TableCell rowSpan={order.items.length} className="border border-gray-400"></TableCell>
                                  <TableCell rowSpan={order.items.length} className="border border-gray-400"></TableCell>
                                  <TableCell rowSpan={order.items.length} className="border border-gray-400"></TableCell>
                                </>
                              )}
                            </TableRow>
                          ))}
                        </React.Fragment>
                      ))}
                  </TableBody>
                   <TableFooter>
                    <TableRow className="font-bold bg-gray-100 text-xs">
                        <TableCell colSpan={5} className="text-right border border-gray-400">Grand Total</TableCell>
                        <TableCell className="text-right border border-gray-400">Rs. {(reportData.data.totals.subtotal || 0).toFixed(2)}</TableCell>
                        <TableCell className="text-right font-extrabold border border-gray-400">Rs. {(reportData.data.totals.totalAmount || 0).toFixed(2)}</TableCell>
                        <TableCell className="text-right border border-gray-400">Rs. {(reportData.data.totals.amountPaid || 0).toFixed(2)}</TableCell>
                        <TableCell className="text-right text-red-600 border border-gray-400">Rs. {(reportData.data.totals.outstanding || 0).toFixed(2)}</TableCell>
                        <TableCell className="border border-gray-400"></TableCell>
                        <TableCell className="border border-gray-400"></TableCell>
                        <TableCell className="border border-gray-400"></TableCell>
                        <TableCell className="border border-gray-400"></TableCell>
                    </TableRow>
                   </TableFooter>
                </Table>

                <h3 className="text-lg font-bold text-center mt-8 mb-4 border-t-2 border-gray-300 pt-4 text-gray-800">
                    Product-wise Summary
                </h3>
                <Table className="border border-gray-400 text-xs">
                    <TableHeader>
                        <TableRow>
                            <TableHead className="border border-gray-400">Product Name</TableHead>
                            <TableHead className="text-right border border-gray-400">Total Boxes</TableHead>
                            <TableHead className="text-right border border-gray-400">Total Pieces</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(reportData.data.productSummary || []).length === 0 ? (
                          <TableRow><TableCell colSpan={3} className="text-center h-24 border border-gray-400">No products found in these orders.</TableCell></TableRow>
                      ) : (reportData.data.productSummary || []).map((item, i) => (
                          <TableRow key={i}>
                              <TableCell className="font-medium border border-gray-400">{item.productName}</TableCell>
                              <TableCell className="text-right border border-gray-400">{item.totalBoxes}</TableCell>
                              <TableCell className="text-right border border-gray-400">{item.totalPieces}</TableCell>
                          </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow className="font-bold bg-gray-100">
                        <TableCell className="border border-gray-400">Total</TableCell>
                        <TableCell className="text-right border border-gray-400">
                          {(reportData.data.productSummary || []).reduce((acc, item) => acc + item.totalBoxes, 0)}
                        </TableCell>
                        <TableCell className="text-right border border-gray-400">
                           {(reportData.data.productSummary || []).reduce((acc, item) => acc + item.totalPieces, 0)}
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
