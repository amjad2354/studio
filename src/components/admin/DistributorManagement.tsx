
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Users2, UserPlus, Search, KeyRound } from 'lucide-react';
import type { Distributor, Store, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
// import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
// import { db } from '@/lib/firebase';

// Dummy Data
const dummyStores: Store[] = [
  { id: 'store1', name: 'Downtown Warehouse', location: '1 Warehouse Rd' },
  { id: 'store2', name: 'Uptown Storage', location: '2 Storage Ln' },
  { id: 'store3', name: 'Central Depot', location: '3 Depot Ave' },
];

const dummyAreas: Area[] = [
  { id: 'area1', name: 'North Sector' },
  { id: 'area2', name: 'South Sector' },
  { id: 'area3', name: 'East Sector' },
  { id: 'area4', name: 'West Sector' },
];

const initialDistributors: Distributor[] = [
  { id: 'dist1', name: 'John Doe Distributors', email: 'john.doe@example.com', assignedStoreId: 'store1', assignedStoreName: 'Downtown Warehouse', assignedAreaIds: ['area1', 'area2'], assignedAreaNames: ['North Sector', 'South Sector'] },
  { id: 'dist2', name: 'Jane Smith Logistics', email: 'jane.smith@example.com', assignedStoreId: 'store2', assignedStoreName: 'Uptown Storage', assignedAreaIds: ['area3'], assignedAreaNames: ['East Sector'] },
  { id: 'dist3', name: 'Global Goods Inc.', email: 'contact@globalgoods.com', assignedStoreId: 'store1', assignedStoreName: 'Downtown Warehouse', assignedAreaIds: ['area1'], assignedAreaNames: ['North Sector'] },
  { id: 'dist4', name: 'Swift Deliveries Co.', email: 'support@swiftdeliveries.co', assignedStoreId: 'store3', assignedStoreName: 'Central Depot', assignedAreaIds: ['area4'], assignedAreaNames: ['West Sector'] },
];

const initialFormData = { name: "", email: "", password: "", assignedStoreId: "", assignedAreaIds: [] as string[] };

export default function DistributorManagement() {
  const [distributors, setDistributors] = useState<Distributor[]>(initialDistributors);
  const [isLoading, setIsLoading] = useState(false); // Set to false as we are using dummy data
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDistributor, setEditingDistributor] = useState<Distributor | null>(null);
  const { toast } = useToast();

  // Form state
  const [formData, setFormData] = useState(initialFormData);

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
    if (!editingDistributor && !formData.password) {
        toast({ title: "Error", description: "Password is required for new distributors.", variant: "destructive" });
        return;
    }
    if (formData.password && formData.password.length < 6) {
        toast({ title: "Error", description: "Password must be at least 6 characters long.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    toast({ title: "Demo Action", description: `${editingDistributor ? 'Edit' : 'Add'} distributor feature not fully implemented in this demo. Password handling is illustrative.`});
    
    // Dummy logic for UI update
    if (editingDistributor) {
      // For editing, we generally don't update password directly in this kind of form or re-send it
      // This form doesn't handle actual auth user creation/update
      const { password, ...restOfData } = formData; // Exclude password from update for existing user unless explicitly changing it
      setDistributors(distributors.map(d => d.id === editingDistributor.id ? { 
        ...d, 
        ...restOfData, 
        assignedStoreName: dummyStores.find(s => s.id === formData.assignedStoreId)?.name, 
        assignedAreaNames: formData.assignedAreaIds.map(id => dummyAreas.find(a => a.id === id)?.name || '')  
      } as Distributor : d));
    } else {
      // For new distributor, include password in the dummy object
      const newDistributor: Distributor = {
        id: `dist${Date.now()}`,
        ...formData, // Includes name, email, password, assignedStoreId, assignedAreaIds
        assignedStoreName: dummyStores.find(s => s.id === formData.assignedStoreId)?.name,
        assignedAreaNames: formData.assignedAreaIds.map(id => dummyAreas.find(a => a.id === id)?.name || ''),
      };
      setDistributors([...distributors, newDistributor]);
      setFormData(initialFormData); // Reset form
    }
    
    setIsDialogOpen(false);
    setEditingDistributor(null);
    setIsSubmitting(false);
  };

  const handleEdit = (distributor: Distributor) => {
    setEditingDistributor(distributor);
    // Don't pre-fill password for editing for security. If password change is needed, it's usually a separate flow.
    setFormData({ name: distributor.name, email: distributor.email, password: "", assignedStoreId: distributor.assignedStoreId || "", assignedAreaIds: distributor.assignedAreaIds || [] });
    setIsDialogOpen(true);
  };

  const handleDelete = (distributorId: string) => {
    if (!confirm("Are you sure you want to delete this distributor?")) return;
    toast({ title: "Demo Action", description: "Delete distributor feature not fully implemented in this demo." });
    setDistributors(distributors.filter(d => d.id !== distributorId));
  };

  const openAddDialog = () => {
    setEditingDistributor(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading distributors...</p></div>;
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
              <DialogTitle className="font-headline flex items-center"><UserPlus className="mr-2 h-6 w-6 text-primary"/>{editingDistributor ? 'Edit Distributor' : 'Add New Distributor'}</DialogTitle>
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
                {!editingDistributor && <p className="text-xs text-muted-foreground mt-1">Required for new distributors.</p>}
                {editingDistributor && <p className="text-xs text-muted-foreground mt-1">Leave blank if you do not wish to change the password.</p>}
              </div>
               <div>
                <Label htmlFor="assignedStoreId">Assign Store</Label>
                <select 
                    id="assignedStoreId" 
                    name="assignedStoreId"
                    value={formData.assignedStoreId} 
                    onChange={handleInputChange}
                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <option value="">Select a store</option>
                    {dummyStores.map(store => (
                        <option key={store.id} value={store.id}>{store.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <Label>Assign Areas</Label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                    {dummyAreas.map(area => (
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
                {isSubmitting ? (editingDistributor ? 'Saving...' : 'Adding...') : (editingDistributor ? 'Save Changes' : 'Add Distributor')}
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
                    <Button variant="outline" size="icon" onClick={() => handleEdit(distributor)} aria-label="Edit distributor">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(distributor.id)} aria-label="Delete distributor">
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

    
