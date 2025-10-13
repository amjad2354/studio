

"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Landmark, Building2, Search, Loader2 } from 'lucide-react';
import type { Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { toTitleCase } from '@/lib/utils';

const initialFormData = { name: "", location: "" };

export default function StoreManagement() {
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchStores = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const storesCollection = collection(db, "stores");
        const storeSnapshot = await getDocs(storesCollection);
        const storeList = storeSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
        setStores(storeList);
      } catch (error) {
        console.error("Error fetching stores:", error);
        toast({ title: "Error", description: "Could not fetch stores.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchStores();
  }, [toast, currentUser]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.location) {
      toast({ title: "Validation Error", description: "Name and location are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const processedData = {
        name: toTitleCase(formData.name),
        location: toTitleCase(formData.location),
    };
    
    if (editingStore) {
        const storeDocRef = doc(db, "stores", editingStore.id);
        updateDoc(storeDocRef, processedData)
            .then(() => {
                setStores(stores.map(s => s.id === editingStore.id ? { ...s, ...processedData } : s));
                toast({ title: "Success", description: "Store updated successfully." });
                setIsDialogOpen(false);
            })
            .catch(async (serverError) => {
                errorEmitter.emit('permission-error', new FirestorePermissionError({ path: storeDocRef.path, operation: 'update', requestResourceData: processedData }));
            })
            .finally(() => setIsSubmitting(false));
    } else {
        const q = query(collection(db, "stores"), where("name", "==", processedData.name));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Store with name "${processedData.name}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const storeCollection = collection(db, "stores");
        addDoc(storeCollection, processedData)
            .then((docRef) => {
                setStores([...stores, { id: docRef.id, ...processedData }]);
                toast({ title: "Success", description: "Store added successfully." });
                setIsDialogOpen(false);
            })
            .catch(async (serverError) => {
                errorEmitter.emit('permission-error', new FirestorePermissionError({ path: storeCollection.path, operation: 'create', requestResourceData: processedData }));
            })
            .finally(() => setIsSubmitting(false));
    }
    setFormData(initialFormData);
    setEditingStore(null);
  };

  const handleEdit = (store: Store) => {
    setEditingStore(store);
    setFormData({ name: store.name, location: store.location });
    setIsDialogOpen(true);
  };

  const handleDelete = async (storeId: string) => {
    if (!confirm("Are you sure you want to delete this store?")) return;
    setIsSubmitting(true);
    const storeDocRef = doc(db, "stores", storeId);
    deleteDoc(storeDocRef)
        .then(() => {
            setStores(stores.filter(s => s.id !== storeId));
            toast({ title: "Success", description: "Store deleted successfully." });
        })
        .catch(async (serverError) => {
             errorEmitter.emit('permission-error', new FirestorePermissionError({ path: storeDocRef.path, operation: 'delete' }));
        })
        .finally(() => setIsSubmitting(false));
  };

  const openAddDialog = () => {
    setEditingStore(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading stores...</p></div>;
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
            <Button onClick={openAddDialog}>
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
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingStore ? 'Save Changes' : 'Add Store')}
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
                <TableHead>S.No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.map((store, index) => (
                <TableRow key={store.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{store.name}</TableCell>
                  <TableCell>{store.location}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(store)} aria-label="Edit store" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(store.id)} aria-label="Delete store" disabled={isSubmitting}>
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
