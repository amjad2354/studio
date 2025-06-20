
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, ShoppingCart, Store, Search } from 'lucide-react'; // Store is alias for ShoppingCart icon
import type { Shop, Distributor } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
// import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
// import { db } from '@/lib/firebase';

// Dummy Data
const dummyDistributors: Distributor[] = [
  { id: 'dist1', name: 'John Doe Distributors', email: 'john.doe@example.com', assignedStoreId: 'store1', assignedAreaIds: ['area1', 'area2'] },
  { id: 'dist2', name: 'Jane Smith Logistics', email: 'jane.smith@example.com', assignedStoreId: 'store2', assignedAreaIds: ['area3'] },
  { id: 'dist3', name: 'Global Goods Inc.', email: 'contact@globalgoods.com', assignedStoreId: 'store1', assignedAreaIds: ['area1'] },
];

const initialShops: Shop[] = [
  { id: 'shop1', name: 'Corner Mart', location: '123 Main St', distributorId: 'dist1', distributorName: 'John Doe Distributors', outstandingAmount: 150.75 },
  { id: 'shop2', name: 'Quick Stop', location: '456 Oak Ave', distributorId: 'dist2', distributorName: 'Jane Smith Logistics', outstandingAmount: 0.00 },
  { id: 'shop3', name: 'Daily Needs', location: '789 Pine Rd', distributorId: 'dist1', distributorName: 'John Doe Distributors', outstandingAmount: 320.50 },
  { id: 'shop4', name: 'The Pantry', location: '101 Maple Dr', distributorId: 'dist3', distributorName: 'Global Goods Inc.', outstandingAmount: 75.20 },
];

const initialFormData = { name: "", location: "", distributorId: "", outstandingAmount: 0 };

export default function ShopManagement() {
  const [shops, setShops] = useState<Shop[]>(initialShops);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const { toast } = useToast();

  // Form state (simplified)
  const [formData, setFormData] = useState(initialFormData);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ 
        ...prev, 
        [name]: type === 'number' ? parseFloat(value) : value 
    }));
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    toast({ title: "Demo Action", description: `${editingShop ? 'Edit' : 'Add'} shop feature not fully implemented in this demo.`});
    
    if (editingShop) {
        setShops(shops.map(s => s.id === editingShop.id ? { ...s, ...formData, distributorName: dummyDistributors.find(d => d.id === formData.distributorId)?.name } as Shop : s));
    } else {
        const newShop: Shop = {
            id: `shop${Date.now()}`,
            ...formData,
            distributorName: dummyDistributors.find(d => d.id === formData.distributorId)?.name,
        };
        setShops([...shops, newShop]);
        setFormData(initialFormData); // Reset form
    }

    setIsDialogOpen(false);
    setEditingShop(null);
    setIsSubmitting(false);
  };

  const handleEdit = (shop: Shop) => {
    setEditingShop(shop);
    setFormData({ name: shop.name, location: shop.location, distributorId: shop.distributorId || "", outstandingAmount: shop.outstandingAmount });
    setIsDialogOpen(true);
  };

  const handleDelete = (shopId: string) => {
    if (!confirm("Are you sure you want to delete this shop?")) return;
    toast({ title: "Demo Action", description: "Delete shop feature not fully implemented in this demo." });
    setShops(shops.filter(s => s.id !== shopId));
  };

  const openAddDialog = () => {
    setEditingShop(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading shops...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><ShoppingCart className="mr-2 h-6 w-6 text-primary" /> Shop Management</CardTitle>
          <CardDescription>Manage shop details, locations, and assigned distributors.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Shop
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Store className="mr-2 h-6 w-6 text-primary"/>{editingShop ? 'Edit Shop' : 'Add New Shop'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Shop Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Corner Mart" />
              </div>
              <div>
                <Label htmlFor="location">Location / Address</Label>
                <Input id="location" name="location" value={formData.location} onChange={handleInputChange} placeholder="e.g., 123 Main St, Anytown" />
              </div>
              <div>
                <Label htmlFor="distributorId">Assign Distributor</Label>
                <select 
                    id="distributorId" 
                    name="distributorId"
                    value={formData.distributorId} 
                    onChange={handleInputChange}
                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <option value="">Select a distributor</option>
                    {dummyDistributors.map(distributor => (
                        <option key={distributor.id} value={distributor.id}>{distributor.name}</option>
                    ))}
                </select>
              </div>
               <div>
                <Label htmlFor="outstandingAmount">Outstanding Amount (Rs.)</Label>
                <Input id="outstandingAmount" name="outstandingAmount" type="number" step="0.01" value={formData.outstandingAmount} onChange={handleInputChange} placeholder="0.00" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? (editingShop ? 'Saving...' : 'Adding...') : (editingShop ? 'Save Changes' : 'Add Shop')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {shops.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No shops found. Add a new shop to get started.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Assigned Distributor</TableHead>
                <TableHead className="text-right">Outstanding Amt.</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shops.map((shop) => (
                <TableRow key={shop.id}>
                  <TableCell className="font-medium">{shop.name}</TableCell>
                  <TableCell>{shop.location}</TableCell>
                  <TableCell>{shop.distributorName || 'N/A'}</TableCell>
                  <TableCell className="text-right">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(shop)} aria-label="Edit shop">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(shop.id)} aria-label="Delete shop">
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
