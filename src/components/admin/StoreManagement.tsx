
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Landmark, Building2, Search } from 'lucide-react'; // Building2 is an alternative to Landmark
import type { Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
// import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
// import { db } from '@/lib/firebase';

const initialStores: Store[] = [
  { id: 'store1', name: 'Downtown Warehouse', location: '1 Warehouse Rd, Metro City' },
  { id: 'store2', name: 'Uptown Storage Unit', location: '2 Storage Ln, Hill Valley' },
  { id: 'store3', name: 'Central Depot Facility', location: '3 Depot Ave, Commerce Town' },
  { id: 'store4', name: 'Eastside Logistics Hub', location: '4 Industrial Pk, Port City' },
];

const initialFormData = { name: "", location: "" };

export default function StoreManagement() {
  const [stores, setStores] = useState<Store[]>(initialStores);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const { toast } = useToast();

  // Form state (simplified)
  const [formData, setFormData] = useState(initialFormData);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    toast({ title: "Demo Action", description: `${editingStore ? 'Edit' : 'Add'} store feature not fully implemented in this demo.`});
    
    if (editingStore) {
        setStores(stores.map(s => s.id === editingStore.id ? { ...s, ...formData } as Store : s));
    } else {
        const newStore: Store = { id: `store${Date.now()}`, ...formData };
        setStores([...stores, newStore]);
        setFormData(initialFormData); // Reset form
    }

    setIsDialogOpen(false);
    setEditingStore(null);
    setIsSubmitting(false);
  };

  const handleEdit = (store: Store) => {
    setEditingStore(store);
    setFormData({ name: store.name, location: store.location });
    setIsDialogOpen(true);
  };

  const handleDelete = (storeId: string) => {
    if (!confirm("Are you sure you want to delete this store?")) return;
    toast({ title: "Demo Action", description: "Delete store feature not fully implemented in this demo." });
    setStores(stores.filter(s => s.id !== storeId));
  };

  const openAddDialog = () => {
    setEditingStore(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading stores...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Landmark className="mr-2 h-6 w-6 text-primary" /> Store Management</CardTitle>
          <CardDescription>Manage warehouse and storage unit details.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Store
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Building2 className="mr-2 h-6 w-6 text-primary"/>{editingStore ? 'Edit Store' : 'Add New Store'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Store Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Downtown Warehouse" />
              </div>
              <div>
                <Label htmlFor="location">Location / Address</Label>
                <Input id="location" name="location" value={formData.location} onChange={handleInputChange} placeholder="e.g., 1 Warehouse Rd, Metro City" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? (editingStore ? 'Saving...' : 'Adding...') : (editingStore ? 'Save Changes' : 'Add Store')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {stores.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No stores found. Add a new store to get started.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.map((store) => (
                <TableRow key={store.id}>
                  <TableCell className="font-medium">{store.name}</TableCell>
                  <TableCell>{store.location}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(store)} aria-label="Edit store">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(store.id)} aria-label="Delete store">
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
