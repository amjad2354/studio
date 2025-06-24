
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Route, ClipboardList, Search, Loader2, Calendar as CalendarIcon } from 'lucide-react';
import type { DailyAssignment, UserProfile, Area } from '@/types'; // UserProfile for order bookers
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, isValid } from "date-fns";
import { cn } from "@/lib/utils";
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const initialFormData: Omit<DailyAssignment, 'id' | 'orderBookerName' | 'areaName'> = { 
    date: new Date().toISOString(), 
    orderBookerId: "", 
    areaId: "" 
};

export default function DailyAssignmentManagement() {
  const [assignments, setAssignments] = useState<DailyAssignment[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<DailyAssignment | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState<{ date: Date | undefined, orderBookerId: string, areaId: string }>({
    date: new Date(),
    orderBookerId: "",
    areaId: ""
  });

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const assignmentsSnapshot = await getDocs(collection(db, "assignments"));
        setAssignments(assignmentsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment)));

        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnapshot = await getDocs(orderBookersQuery);
        setOrderBookers(orderBookersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));

        const areasSnapshot = await getDocs(collection(db, "areas"));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch initial data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  const handleSelectChange = (name: string, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleDateChange = (date: Date | undefined) => {
    setFormData(prev => ({...prev, date}));
  };

  const handleSubmit = async () => {
    if (!formData.date || !formData.orderBookerId || !formData.areaId) {
        toast({ title: "Validation Error", description: "Date, order booker, and area are required.", variant: "destructive" });
        return;
    }
    setIsSubmitting(true);
    const selectedOrderBooker = orderBookers.find(d => d.uid === formData.orderBookerId);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    const assignmentData = {
        date: Timestamp.fromDate(formData.date).toDate().toISOString(),
        orderBookerId: formData.orderBookerId,
        orderBookerName: selectedOrderBooker?.displayName || '',
        areaId: formData.areaId,
        areaName: selectedArea?.name || '',
    };

    try {
      if (editingAssignment) {
        const assignmentDocRef = doc(db, "assignments", editingAssignment.id);
        await updateDoc(assignmentDocRef, assignmentData);
        setAssignments(assignments.map(a => a.id === editingAssignment.id ? { ...editingAssignment, ...assignmentData } : a));
        toast({ title: "Success", description: "Assignment updated successfully." });
      } else {
        const docRef = await addDoc(collection(db, "assignments"), assignmentData);
        setAssignments([...assignments, { id: docRef.id, ...assignmentData }]);
        toast({ title: "Success", description: "Assignment created successfully." });
      }
      setFormData({ date: new Date(), orderBookerId: "", areaId: "" });
      setEditingAssignment(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving assignment:", error);
      toast({ title: "Error", description: "Could not save assignment.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (assignment: DailyAssignment) => {
    setEditingAssignment(assignment);
    let assignmentDate = new Date(assignment.date);
    if (!isValid(assignmentDate)) {
        assignmentDate = new Date(); // fallback to today if date is invalid
        toast({title: "Warning", description: "Invalid date found for assignment, defaulting to today.", variant: "default"})
    }
    setFormData({ 
        date: assignmentDate, 
        orderBookerId: assignment.orderBookerId, 
        areaId: assignment.areaId 
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (assignmentId: string) => {
     if (!confirm("Are you sure you want to delete this assignment?")) return;
     setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "assignments", assignmentId));
      setAssignments(assignments.filter(a => a.id !== assignmentId));
      toast({ title: "Success", description: "Assignment deleted successfully." });
    } catch (error) {
      console.error("Error deleting assignment:", error);
      toast({ title: "Error", description: "Could not delete assignment.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingAssignment(null);
    setFormData({ date: new Date(), orderBookerId: "", areaId: "" });
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading assignments...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Route className="mr-2 h-6 w-6 text-primary" /> Daily Assignments</CardTitle>
          <CardDescription>Assign order bookers to areas for daily routes.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Create Assignment
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><ClipboardList className="mr-2 h-6 w-6 text-primary"/>{editingAssignment ? 'Edit Assignment' : 'Create New Assignment'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
                <div>
                    <Label htmlFor="date">Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant={"outline"}
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !formData.date && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {formData.date ? format(formData.date, "PPP") : <span>Pick a date</span>}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0">
                        <Calendar
                          mode="single"
                          selected={formData.date}
                          onSelect={handleDateChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                </div>
              <div>
                <Label htmlFor="orderBookerId">Select Order Booker</Label>
                <Select value={formData.orderBookerId} onValueChange={(value) => handleSelectChange('orderBookerId', value)}>
                  <SelectTrigger id="orderBookerId">
                    <SelectValue placeholder="Select Order Booker" />
                  </SelectTrigger>
                  <SelectContent>
                    {orderBookers.map(d => <SelectItem key={d.uid} value={d.uid}>{d.displayName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="areaId">Select Area</Label>
                <Select value={formData.areaId} onValueChange={(value) => handleSelectChange('areaId', value)}>
                  <SelectTrigger id="areaId">
                    <SelectValue placeholder="Select Area" />
                  </SelectTrigger>
                  <SelectContent>
                    {areas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingAssignment ? 'Saving...' : 'Creating...')}
                {isSubmitting ? '' : (editingAssignment ? 'Save Changes' : 'Create Assignment')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {assignments.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No assignments found. Create a new assignment to get started.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Order Booker</TableHead>
                <TableHead>Area</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map((assignment) => (
                <TableRow key={assignment.id}>
                  <TableCell>{new Date(assignment.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-medium">{assignment.orderBookerName}</TableCell>
                  <TableCell>{assignment.areaName}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(assignment)} aria-label="Edit assignment" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(assignment.id)} aria-label="Delete assignment" disabled={isSubmitting}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        )}
      </CardContent>
    </Card>
  );
}
