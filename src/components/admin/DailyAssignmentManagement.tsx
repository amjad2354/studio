
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Route, ClipboardList, Search } from 'lucide-react';
import type { DailyAssignment, Distributor, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"
import { cn } from "@/lib/utils"

// Dummy Data
const dummyDistributors: Distributor[] = [
  { id: 'dist1', name: 'John Doe Distributors', email: 'john.doe@example.com', assignedStoreId: 'store1', assignedAreaIds: ['area1', 'area2'] },
  { id: 'dist2', name: 'Jane Smith Logistics', email: 'jane.smith@example.com', assignedStoreId: 'store2', assignedAreaIds: ['area3'] },
  { id: 'dist3', name: 'Global Goods Inc.', email: 'contact@globalgoods.com', assignedStoreId: 'store1', assignedAreaIds: ['area1'] },
];
const dummyAreas: Area[] = [
  { id: 'area1', name: 'North Sector' },
  { id: 'area2', name: 'South Sector' },
  { id: 'area3', name: 'East Sector' },
];

const initialAssignments: DailyAssignment[] = [
  { id: 'assign1', date: new Date('2024-07-28').toISOString(), distributorId: 'dist1', distributorName: 'John Doe Distributors', areaId: 'area1', areaName: 'North Sector' },
  { id: 'assign2', date: new Date('2024-07-28').toISOString(), distributorId: 'dist2', distributorName: 'Jane Smith Logistics', areaId: 'area3', areaName: 'East Sector' },
  { id: 'assign3', date: new Date('2024-07-29').toISOString(), distributorId: 'dist1', distributorName: 'John Doe Distributors', areaId: 'area2', areaName: 'South Sector' },
];

const initialFormData = { date: new Date(), distributorId: "", areaId: "" };

export default function DailyAssignmentManagement() {
  const [assignments, setAssignments] = useState<DailyAssignment[]>(initialAssignments);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<DailyAssignment | null>(null);
  const { toast } = useToast();

  // Form state (simplified)
  const [formData, setFormData] = useState<{ date: Date | undefined, distributorId: string, areaId: string }>(initialFormData);

  const handleSelectChange = (name: string, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleDateChange = (date: Date | undefined) => {
    setFormData(prev => ({...prev, date}));
  };

  const handleSubmit = async () => {
    if (!formData.date) {
        toast({ title: "Error", description: "Please select a date.", variant: "destructive" });
        return;
    }
    setIsSubmitting(true);
    toast({ title: "Demo Action", description: `${editingAssignment ? 'Edit' : 'Add'} assignment feature not fully implemented in this demo.`});
    
    if (editingAssignment) {
        setAssignments(assignments.map(a => a.id === editingAssignment.id ? {
            ...a, 
            ...formData, 
            date: formData.date!.toISOString(),
            distributorName: dummyDistributors.find(d => d.id === formData.distributorId)?.name,
            areaName: dummyAreas.find(ar => ar.id === formData.areaId)?.name,
        } as DailyAssignment : a));
    } else {
        const newAssignment: DailyAssignment = {
            id: `assign${Date.now()}`,
            date: formData.date!.toISOString(),
            distributorId: formData.distributorId,
            distributorName: dummyDistributors.find(d => d.id === formData.distributorId)?.name,
            areaId: formData.areaId,
            areaName: dummyAreas.find(ar => ar.id === formData.areaId)?.name,
        };
        setAssignments([...assignments, newAssignment]);
        setFormData(initialFormData); // Reset form
    }

    setIsDialogOpen(false);
    setEditingAssignment(null);
    setIsSubmitting(false);
  };

  const handleEdit = (assignment: DailyAssignment) => {
    setEditingAssignment(assignment);
    setFormData({ date: new Date(assignment.date), distributorId: assignment.distributorId, areaId: assignment.areaId });
    setIsDialogOpen(true);
  };

  const handleDelete = (assignmentId: string) => {
     if (!confirm("Are you sure you want to delete this assignment?")) return;
    toast({ title: "Demo Action", description: "Delete assignment feature not fully implemented in this demo." });
    setAssignments(assignments.filter(a => a.id !== assignmentId));
  };

  const openAddDialog = () => {
    setEditingAssignment(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading assignments...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Route className="mr-2 h-6 w-6 text-primary" /> Daily Assignments</CardTitle>
          <CardDescription>Assign distributors to areas for daily routes.</CardDescription>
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
                <Label htmlFor="distributorId">Select Distributor</Label>
                <select id="distributorId" name="distributorId" value={formData.distributorId} onChange={(e) => handleSelectChange('distributorId', e.target.value)} className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background">
                    <option value="">Select Distributor</option>
                    {dummyDistributors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="areaId">Select Area</Label>
                 <select id="areaId" name="areaId" value={formData.areaId} onChange={(e) => handleSelectChange('areaId', e.target.value)} className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background">
                    <option value="">Select Area</option>
                    {dummyAreas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? (editingAssignment ? 'Saving...' : 'Creating...') : (editingAssignment ? 'Save Changes' : 'Create Assignment')}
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
                <TableHead>Distributor</TableHead>
                <TableHead>Area</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map((assignment) => (
                <TableRow key={assignment.id}>
                  <TableCell>{new Date(assignment.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-medium">{assignment.distributorName}</TableCell>
                  <TableCell>{assignment.areaName}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(assignment)} aria-label="Edit assignment">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(assignment.id)} aria-label="Delete assignment">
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
