
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlusCircle, Edit3, Trash2, Route, ClipboardList, Search, Loader2, Calendar as CalendarIcon, User, UserSquare } from 'lucide-react';
import type { DailyAssignment, UserProfile, Area, Salesman, SalesmanAssignment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, isValid, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export default function DailyAssignmentManagement() {
  const [bookerAssignments, setBookerAssignments] = useState<DailyAssignment[]>([]);
  const [salesmanAssignments, setSalesmanAssignments] = useState<SalesmanAssignment[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  // State for Order Booker Assignment Dialog
  const [isBookerDialogOpen, setIsBookerDialogOpen] = useState(false);
  const [editingBookerAssignment, setEditingBookerAssignment] = useState<DailyAssignment | null>(null);
  const [bookerFormData, setBookerFormData] = useState<{ date: Date | undefined, orderBookerId: string, areaId: string }>({
    date: new Date(),
    orderBookerId: "",
    areaId: ""
  });

  // State for Salesman Assignment Dialog
  const [isSalesmanDialogOpen, setIsSalesmanDialogOpen] = useState(false);
  const [editingSalesmanAssignment, setEditingSalesmanAssignment] = useState<SalesmanAssignment | null>(null);
  const [salesmanFormData, setSalesmanFormData] = useState<{ date: Date | undefined, salesmanId: string, assignedOrderBookerIds: string[] }>({
    date: new Date(),
    salesmanId: "",
    assignedOrderBookerIds: []
  });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [bookerAssignmentsSnap, salesmanAssignmentsSnap, usersSnap, areasSnap, salesmenSnap] = await Promise.all([
        getDocs(collection(db, "assignments")),
        getDocs(collection(db, "salesmanAssignments")),
        getDocs(collection(db, "users")),
        getDocs(collection(db, "areas")),
        getDocs(collection(db, "salesmen")),
      ]);

      setBookerAssignments(bookerAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment)));
      setSalesmanAssignments(salesmanAssignmentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SalesmanAssignment)));
      setOrderBookers(usersSnap.docs.filter(d => d.data().role === 'order booker').map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      setAreas(areasSnap.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
      setSalesmen(salesmenSnap.docs.map(s => ({ id: s.id, ...s.data() } as Salesman)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch initial data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- Order Booker Assignment Logic ---
  const handleBookerFormSubmit = async () => {
    if (!bookerFormData.date || !bookerFormData.orderBookerId || !bookerFormData.areaId) {
      toast({ title: "Validation Error", description: "Date, order booker, and area are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedBooker = orderBookers.find(d => d.uid === bookerFormData.orderBookerId);
    const selectedArea = areas.find(a => a.id === bookerFormData.areaId);

    const assignmentData = {
      date: startOfDay(bookerFormData.date).toISOString(),
      orderBookerId: bookerFormData.orderBookerId,
      orderBookerName: selectedBooker?.displayName || '',
      areaId: bookerFormData.areaId,
      areaName: selectedArea?.name || '',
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
        areaId: assignment.areaId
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
    setBookerFormData({ date: new Date(), orderBookerId: "", areaId: "" });
    setIsBookerDialogOpen(true);
  };
  
  // --- Salesman Assignment Logic ---
  const handleSalesmanFormSubmit = async () => {
    if (!salesmanFormData.date || !salesmanFormData.salesmanId || salesmanFormData.assignedOrderBookerIds.length === 0) {
      toast({ title: "Validation Error", description: "Date, salesman, and at least one order booker are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedSalesman = salesmen.find(s => s.id === salesmanFormData.salesmanId);
    const selectedBookers = orderBookers.filter(b => salesmanFormData.assignedOrderBookerIds.includes(b.uid));

    const assignmentData = {
      date: startOfDay(salesmanFormData.date).toISOString(),
      salesmanId: salesmanFormData.salesmanId,
      salesmanName: selectedSalesman?.name || '',
      assignedOrderBookerIds: selectedBookers.map(b => b.uid),
      assignedOrderBookerNames: selectedBookers.map(b => b.displayName || ''),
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
        assignedOrderBookerIds: assignment.assignedOrderBookerIds
    });
    setIsSalesmanDialogOpen(true);
  };

  const handleSalesmanDelete = async (assignmentId: string) => {
    if (!confirm("Delete this assignment?")) return;
    await deleteDoc(doc(db, "salesmanAssignments", assignmentId));
    toast({ title: "Success", description: "Salesman assignment deleted." });
    fetchData();
  };

  const openNewSalesmanDialog = () => {
    setEditingSalesmanAssignment(null);
    setSalesmanFormData({ date: new Date(), salesmanId: "", assignedOrderBookerIds: [] });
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

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading assignments...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><Route className="mr-2 h-6 w-6 text-primary" /> Daily Assignments</CardTitle>
        <CardDescription>Assign duties to order bookers and salesmen for daily routes.</CardDescription>
      </CardHeader>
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
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Order Booker</TableHead><TableHead>Area</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {bookerAssignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                      <TableCell>{a.orderBookerName}</TableCell>
                      <TableCell>{a.areaName}</TableCell>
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
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Salesman</TableHead><TableHead>Assigned To Order Bookers</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {salesmanAssignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                      <TableCell>{a.salesmanName}</TableCell>
                      <TableCell>{a.assignedOrderBookerNames.join(', ')}</TableCell>
                       <TableCell className="text-right space-x-2">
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

      {/* Order Booker Assignment Dialog */}
      <Dialog open={isBookerDialogOpen} onOpenChange={setIsBookerDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingBookerAssignment ? 'Edit' : 'Create'} Order Booker Assignment</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>Date</Label><Popover><PopoverTrigger asChild><Button variant="outline" className="w-full justify-start">{bookerFormData.date ? format(bookerFormData.date, "PPP") : "Pick a date"}</Button></PopoverTrigger><PopoverContent><Calendar mode="single" selected={bookerFormData.date} onSelect={(d) => setBookerFormData(p => ({...p, date: d}))} /></PopoverContent></Popover></div>
            <div><Label>Order Booker</Label><Select value={bookerFormData.orderBookerId} onValueChange={(v) => setBookerFormData(p => ({...p, orderBookerId: v}))}><SelectTrigger><SelectValue placeholder="Select booker..."/></SelectTrigger><SelectContent>{orderBookers.map(b => <SelectItem key={b.uid} value={b.uid}>{b.displayName}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Area</Label><Select value={bookerFormData.areaId} onValueChange={(v) => setBookerFormData(p => ({...p, areaId: v}))}><SelectTrigger><SelectValue placeholder="Select area..."/></SelectTrigger><SelectContent>{areas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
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
                <Label>Assign to Order Bookers</Label>
                <div className="grid grid-cols-2 gap-2 mt-2 p-2 border rounded-md max-h-48 overflow-y-auto">
                    {orderBookers.map(b => (
                        <div key={b.uid} className="flex items-center space-x-2">
                           <Checkbox 
                             id={`booker-${b.uid}`} 
                             checked={salesmanFormData.assignedOrderBookerIds.includes(b.uid)}
                             onCheckedChange={(checked) => handleBookerCheckboxChange(b.uid, !!checked)}
                           />
                           <Label htmlFor={`booker-${b.uid}`} className="font-normal">{b.displayName}</Label>
                        </div>
                    ))}
                </div>
            </div>
          </div>
          <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleSalesmanFormSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : 'Save'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
