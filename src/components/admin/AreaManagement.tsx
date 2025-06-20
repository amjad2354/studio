
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, MapPin, MapPinned, Search } from 'lucide-react'; // MapPinned is more specific
import type { Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
// import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
// import { db } from '@/lib/firebase';

const initialAreas: Area[] = [
  { id: 'area1', name: 'North Sector (Residential)' },
  { id: 'area2', name: 'South Sector (Commercial)' },
  { id: 'area3', name: 'Eastside Industrial Park' },
  { id: 'area4', name: 'West End Markets' },
];

const initialFormData = { name: "" };

export default function AreaManagement() {
  const [areas, setAreas] = useState<Area[]>(initialAreas);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<Area | null>(null);
  const { toast } = useToast();

  // Form state (simplified)
  const [formData, setFormData] = useState(initialFormData);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    toast({ title: "Demo Action", description: `${editingArea ? 'Edit' : 'Add'} area feature not fully implemented in this demo.`});
    
    if (editingArea) {
        setAreas(areas.map(a => a.id === editingArea.id ? { ...a, ...formData } as Area : a));
    } else {
        const newArea: Area = { id: `area${Date.now()}`, ...formData };
        setAreas([...areas, newArea]);
        setFormData(initialFormData); // Reset form
    }

    setIsDialogOpen(false);
    setEditingArea(null);
    setIsSubmitting(false);
  };

  const handleEdit = (area: Area) => {
    setEditingArea(area);
    setFormData({ name: area.name });
    setIsDialogOpen(true);
  };

  const handleDelete = (areaId: string) => {
    if (!confirm("Are you sure you want to delete this area?")) return;
    toast({ title: "Demo Action", description: "Delete area feature not fully implemented in this demo." });
    setAreas(areas.filter(a => a.id !== areaId));
  };

  const openAddDialog = () => {
    setEditingArea(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading areas...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><MapPin className="mr-2 h-6 w-6 text-primary" /> Area Management</CardTitle>
          <CardDescription>Define and manage geographical areas for distribution.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Area
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><MapPinned className="mr-2 h-6 w-6 text-primary"/>{editingArea ? 'Edit Area' : 'Add New Area'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Area Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., North Sector" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? (editingArea ? 'Saving...' : 'Adding...') : (editingArea ? 'Save Changes' : 'Add Area')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {areas.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No areas found. Add a new area to get started.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {areas.map((area) => (
                <TableRow key={area.id}>
                  <TableCell className="font-mono text-xs">{area.id}</TableCell>
                  <TableCell className="font-medium">{area.name}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(area)} aria-label="Edit area">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(area.id)} aria-label="Delete area">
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
