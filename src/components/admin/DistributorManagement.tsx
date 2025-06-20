
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Users2, UserPlus, Search, KeyRound, Loader2 } from 'lucide-react';
import type { Distributor, Store, Area, UserProfile } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase'; // Assuming auth user creation happens elsewhere or is handled by admin SDK

const initialFormData: Omit<Distributor, 'id' | 'assignedStoreName' | 'assignedAreaNames'> = { 
    name: "", 
    email: "", 
    password: "", // For Firestore document, not for direct auth user creation here
    assignedStoreId: null, 
    assignedAreaIds: [] 
};

export default function DistributorManagement() {
  const [distributors, setDistributors] = useState<Distributor[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDistributor, setEditingDistributor] = useState<Distributor | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const distQuery = query(collection(db, "users"), where("role", "==", "distributor"));
        const distributorsSnapshot = await getDocs(distQuery);
        setDistributors(distributorsSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Distributor)));

        const storesSnapshot = await getDocs(collection(db, "stores"));
        setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));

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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleAreaChange = (areaId: string) => {
    setFormData(prev => {
      const newAreaIds = prev.assignedAreaIds.includes(areaId)
        ? prev.assignedAreaIds.filter(id => id !== areaId)
        : [...prev.assignedAreaIds, areaId];
      return { ...prev, assignedAreaIds: newAreaIds };
    });
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.email) {
      toast({ title: "Validation Error", description: "Name and email are required.", variant: "destructive" });
      return;
    }
    if (!editingDistributor && !formData.password) {
        toast({ title: "Validation Error", description: "Password is required for new distributors.", variant: "destructive" });
        return;
    }
    if (formData.password && formData.password.length < 6) {
        toast({ title: "Validation Error", description: "Password must be at least 6 characters long.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    const selectedStore = stores.find(s => s.id === formData.assignedStoreId);
    const selectedAreas = areas.filter(a => formData.assignedAreaIds.includes(a.id));

    const distributorData: Omit<UserProfile, 'uid'> & { password?: string; assignedStoreId?: string | null; assignedAreaIds?: string[]; assignedStoreName?: string; assignedAreaNames?: string[] } = {
      displayName: formData.name,
      email: formData.email,
      role: 'distributor',
      // Password stored here is for the Firestore document, actual Firebase Auth user creation is separate.
      // This is a simplification. In a real app, use Admin SDK or Callable Functions for secure user creation.
      password: formData.password, 
      assignedStoreId: formData.assignedStoreId || null,
      assignedStoreName: selectedStore?.name || '',
      assignedAreaIds: formData.assignedAreaIds,
      assignedAreaNames: selectedAreas.map(a => a.name),
    };

    try {
      if (editingDistributor) {
        const { password, ...updateData } = distributorData; // Don't update password field unless it's explicitly changed
        const finalUpdateData = formData.password ? distributorData : updateData;

        const distDocRef = doc(db, "users", editingDistributor.id);
        await updateDoc(distDocRef, finalUpdateData);
        setDistributors(distributors.map(d => d.id === editingDistributor.id ? { ...d, ...finalUpdateData, id: editingDistributor.id } as Distributor : d));
        toast({ title: "Success", description: "Distributor updated successfully." });
      } else {
        // For new distributor, we'd ideally create an Auth user first, then use their UID for the Firestore doc.
        // Here, we're adding to 'users' collection. Email should be unique.
        // The password field here is illustrative for the Firestore doc, not for auth.
        const q = query(collection(db, "users"), where("email", "==", formData.email));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `User with email "${formData.email}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        // This will create a document with an auto-generated ID.
        // If you need to link this to a Firebase Auth user, you'd typically use the Auth user's UID as the document ID.
        // For this example, we add a new doc.
        const docRef = await addDoc(collection(db, "users"), distributorData);
        setDistributors([...distributors, { ...distributorData, id: docRef.id } as Distributor]);
        toast({ title: "Success", description: "Distributor profile added. Auth user creation is separate." });
      }
      setFormData(initialFormData);
      setEditingDistributor(null);
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving distributor:", error);
      toast({ title: "Error", description: `Could not save distributor: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (distributor: Distributor) => {
    setEditingDistributor(distributor);
    setFormData({ 
      name: distributor.name, 
      email: distributor.email, 
      password: "", // Do not pre-fill password
      assignedStoreId: distributor.assignedStoreId || "", 
      assignedAreaIds: distributor.assignedAreaIds || [] 
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (distributorId: string) => {
    if (!confirm("Are you sure you want to delete this distributor profile? This does not delete their auth account.")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "users", distributorId));
      setDistributors(distributors.filter(d => d.id !== distributorId));
      toast({ title: "Success", description: "Distributor profile deleted." });
    } catch (error) {
      console.error("Error deleting distributor:", error);
      toast({ title: "Error", description: "Could not delete distributor profile.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingDistributor(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading distributors...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Users2 className="mr-2 h-6 w-6 text-primary" /> Distributor Management</CardTitle>
          <CardDescription>Manage distributor accounts, assignments, and details.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Distributor
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><UserPlus className="mr-2 h-6 w-6 text-primary"/>{editingDistributor ? 'Edit Distributor' : 'Add New Distributor Profile'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Distributor Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., John Doe Logistics" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" value={formData.email} onChange={handleInputChange} placeholder="e.g., contact@johndoe.com" />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <KeyRound className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input 
                    id="password" 
                    name="password" 
                    type="password" 
                    value={formData.password} 
                    onChange={handleInputChange} 
                    placeholder={editingDistributor ? "Leave blank to keep current password" : "Min. 6 characters"}
                    className="pl-8" 
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {editingDistributor ? "For Firestore record. Actual auth password change is separate." : "For Firestore record. Min. 6 characters."}
                </p>
              </div>
               <div>
                <Label htmlFor="assignedStoreId">Assign Store</Label>
                <Select 
                    value={formData.assignedStoreId || ""} 
                    onValueChange={(value) => handleInputChange({ target: { name: 'assignedStoreId', value } } as any)}
                >
                  <SelectTrigger id="assignedStoreId">
                    <SelectValue placeholder="Select a store" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {stores.map(store => (
                        <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Assign Areas</Label>
                <div className="grid grid-cols-2 gap-2 mt-1 max-h-32 overflow-y-auto p-1 border rounded-md">
                    {areas.map(area => (
                        <div key={area.id} className="flex items-center space-x-2 p-2 border rounded-md">
                            <input type="checkbox" id={`area-${area.id}`} value={area.id} checked={formData.assignedAreaIds.includes(area.id)} onChange={() => handleAreaChange(area.id)} className="form-checkbox h-4 w-4 text-primary border-gray-300 rounded focus:ring-primary"/>
                            <Label htmlFor={`area-${area.id}`} className="text-sm font-normal">{area.name}</Label>
                        </div>
                    ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingDistributor ? 'Saving...' : 'Adding...')}
                {isSubmitting ? '' : (editingDistributor ? 'Save Changes' : 'Add Distributor')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {distributors.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No distributors found. Add a new distributor to get started.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Assigned Store</TableHead>
                <TableHead>Assigned Areas</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {distributors.map((distributor) => (
                <TableRow key={distributor.id}>
                  <TableCell className="font-medium">{distributor.name}</TableCell>
                  <TableCell>{distributor.email}</TableCell>
                  <TableCell>{distributor.assignedStoreName || 'N/A'}</TableCell>
                  <TableCell>{distributor.assignedAreaNames?.join(', ') || 'N/A'}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(distributor)} aria-label="Edit distributor" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(distributor.id)} aria-label="Delete distributor" disabled={isSubmitting}>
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
