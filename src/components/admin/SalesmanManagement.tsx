
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, UserSquare, Search, Loader2, Briefcase } from 'lucide-react';
import type { Salesman, UserProfile } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Textarea } from '../ui/textarea';

const initialFormData: Omit<Salesman, 'id' | 'assignedOrderBookerNames'> = {
    name: "",
    contactPhone: "",
    address: "",
    assignedOrderBookerIds: []
};

export default function SalesmanManagement() {
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSalesman, setEditingSalesman] = useState<Salesman | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
        const [salesmenSnapshot, orderBookersSnapshot] = await Promise.all([
            getDocs(collection(db, "salesmen")),
            getDocs(query(collection(db, "users"), where("role", "==", "order booker")))
        ]);

        const salesmenList = salesmenSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Salesman));
        setSalesmen(salesmenList.sort((a,b) => a.name.localeCompare(b.name)));

        const orderBookerList = orderBookersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile));
        setOrderBookers(orderBookerList);

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch salesmen or order bookers.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredSalesmen = salesmen.filter(salesman =>
    salesman.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    salesman.contactPhone.includes(searchTerm)
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleOrderBookerAssignmentChange = (bookerId: string) => {
    setFormData(prev => {
      const newBookerIds = prev.assignedOrderBookerIds?.includes(bookerId)
        ? prev.assignedOrderBookerIds.filter(id => id !== bookerId)
        : [...(prev.assignedOrderBookerIds || []), bookerId];
      return { ...prev, assignedOrderBookerIds: newBookerIds };
    });
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.contactPhone) {
      toast({ title: "Validation Error", description: "Salesman name and contact phone are required.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    const selectedBookers = orderBookers.filter(ob => formData.assignedOrderBookerIds.includes(ob.uid));
    
    const salesmanData: Omit<Salesman, 'id'> = {
        name: formData.name,
        contactPhone: formData.contactPhone,
        address: formData.address || "",
        assignedOrderBookerIds: formData.assignedOrderBookerIds,
        assignedOrderBookerNames: selectedBookers.map(b => b.displayName || b.email || b.uid)
    };

    try {
        if (editingSalesman) {
            const salesmanDocRef = doc(db, "salesmen", editingSalesman.id);
            await updateDoc(salesmanDocRef, salesmanData as any);
            toast({ title: "Success", description: "Salesman updated successfully." });
        } else {
            await addDoc(collection(db, "salesmen"), salesmanData);
            toast({ title: "Success", description: "Salesman added successfully." });
        }
        
        setIsDialogOpen(false);
        fetchData(); // Refetch all data to keep it in sync

    } catch (error: any) {
        console.error("Error saving salesman:", error);
        toast({ title: "Error", description: `Could not save salesman: ${error.message}.`, variant: "destructive" });
    }
    
    setIsSubmitting(false);
  };
  
  const handleAddNew = () => {
    setEditingSalesman(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  }

  const handleEdit = (salesman: Salesman) => {
    setEditingSalesman(salesman);
    setFormData({
      name: salesman.name,
      contactPhone: salesman.contactPhone,
      address: salesman.address || "",
      assignedOrderBookerIds: salesman.assignedOrderBookerIds || []
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (salesmanId: string) => {
    if (!confirm("Are you sure you want to delete this salesman?")) return;
    try {
      await deleteDoc(doc(db, "salesmen", salesmanId));
      toast({ title: "Success", description: "Salesman deleted." });
      setSalesmen(prev => prev.filter(s => s.id !== salesmanId));
    } catch (error) {
      console.error("Error deleting salesman:", error);
      toast({ title: "Error", description: "Could not delete salesman.", variant: "destructive" });
    }
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading salesmen...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><UserSquare className="mr-2 h-6 w-6 text-primary" /> Salesman Management</CardTitle>
          <CardDescription>Manage field staff for deliveries and payment collections.</CardDescription>
        </div>
        <Button onClick={handleAddNew} className="bg-accent hover:bg-accent/90">
            <PlusCircle className="mr-2 h-5 w-5" /> Add New Salesman
        </Button>
      </CardHeader>
      <CardContent>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><UserSquare className="mr-2 h-6 w-6 text-primary"/>{editingSalesman ? 'Edit Salesman' : 'Add New Salesman'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
              <div>
                <Label htmlFor="name">Salesman's Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., John Doe" />
              </div>
              <div>
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input id="contactPhone" name="contactPhone" type="tel" value={formData.contactPhone} onChange={handleInputChange} placeholder="e.g., 03001234567" />
              </div>
              <div>
                <Label htmlFor="address">Address (Optional)</Label>
                <Textarea id="address" name="address" value={formData.address} onChange={handleInputChange} placeholder="Salesman's address" />
              </div>
              <div>
                <Label>Assign to Order Bookers</Label>
                <div className="grid grid-cols-2 gap-2 mt-1 max-h-40 overflow-y-auto p-2 border rounded-md">
                    {orderBookers.map(booker => (
                        <div key={booker.uid} className="flex items-center space-x-2 p-2 border rounded-md">
                            <input type="checkbox" id={`booker-${booker.uid}`} value={booker.uid} checked={formData.assignedOrderBookerIds.includes(booker.uid)} onChange={() => handleOrderBookerAssignmentChange(booker.uid)} className="form-checkbox h-4 w-4 text-primary border-gray-300 rounded focus:ring-primary"/>
                            <Label htmlFor={`booker-${booker.uid}`} className="text-sm font-normal flex items-center gap-2"> <Briefcase className="h-4 w-4 text-muted-foreground"/> {booker.displayName}</Label>
                        </div>
                    ))}
                    {orderBookers.length === 0 && <p className="text-sm text-muted-foreground col-span-2 text-center">No order bookers found.</p>}
                </div>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingSalesman ? 'Save Changes' : 'Create Salesman')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by name or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>

        {filteredSalesmen.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground"><Search size={48} className="mx-auto mb-2" /><p>No salesmen found.</p></div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Assigned Order Bookers</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSalesmen.map((salesman) => (
                <TableRow key={salesman.id}>
                  <TableCell className="font-medium">{salesman.name}</TableCell>
                  <TableCell>{salesman.contactPhone}</TableCell>
                  <TableCell>{salesman.address || 'N/A'}</TableCell>
                  <TableCell>{salesman.assignedOrderBookerNames?.join(', ') || 'N/A'}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(salesman)} aria-label="Edit salesman" disabled={isSubmitting}><Edit3 className="h-4 w-4" /></Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(salesman.id)} aria-label="Delete salesman" disabled={isSubmitting}><Trash2 className="h-4 w-4" /></Button>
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
