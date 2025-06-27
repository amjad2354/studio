
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, ShoppingCart, Store as StoreIconLucide, Search, Loader2, Trash2 } from 'lucide-react';
import type { Shop, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, query, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

const initialFormData: Omit<Shop, 'id' | 'orderBookerName' | 'areaName' | 'orderBookerId' | 'outstandingAmount'> = { 
  name: "", 
  location: "", 
  contactPerson: "",
  contactPhone: "",
  shopType: "",
  areaId: ""
};

export default function MyShopsView() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const fetchMyShops = useCallback(async () => {
    if (!currentUser) {
        setIsLoading(false);
        return;
    };
    setIsLoading(true);
    try {
      const shopsQuery = query(collection(db, "shops"));
      const shopsSnapshot = await getDocs(shopsQuery);
      const fetchedShops = shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop));
      fetchedShops.sort((a,b) => a.name.localeCompare(b.name));
      setShops(fetchedShops);

      const areasSnapshot = await getDocs(collection(db, "areas"));
      setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch shops.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchMyShops();
  }, [fetchMyShops]);

  const filteredShops = shops.filter(shop =>
    shop.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (shop.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (value: string) => {
    setFormData(prev => ({ ...prev, areaId: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.location || !formData.areaId) {
      toast({ title: "Validation Error", description: "Name, location, and area are required.", variant: "destructive" });
      return;
    }
    if (!currentUser) {
        toast({ title: "Authentication Error", description: "You must be logged in to add a shop.", variant: "destructive" });
        return;
    }
    
    setIsSubmitting(true);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    try {
      if (editingShop) {
        const shopUpdateData = {
          ...formData,
          areaName: selectedArea?.name || "",
        };
        const shopDocRef = doc(db, "shops", editingShop.id);
        await updateDoc(shopDocRef, shopUpdateData as any);
        toast({ title: "Success", description: "Shop updated successfully." });
      } else {
        const newShopData: Omit<Shop, 'id'> = {
          ...formData,
          outstandingAmount: 0,
          orderBookerId: currentUser.uid,
          orderBookerName: currentUser.displayName || "",
          areaName: selectedArea?.name || "",
        };
        await addDoc(collection(db, "shops"), newShopData);
        toast({ title: "Success", description: "Shop added successfully." });
      }
      setFormData(initialFormData);
      setEditingShop(null);
      setIsDialogOpen(false);
      fetchMyShops(); // Refresh list
    } catch (error: any) {
      console.error("Error saving shop:", error);
      toast({ title: "Error", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (shop: Shop) => {
    setEditingShop(shop);
    setFormData({
        name: shop.name,
        location: shop.location,
        contactPerson: shop.contactPerson,
        contactPhone: shop.contactPhone,
        shopType: shop.shopType,
        areaId: shop.areaId
    });
    setIsDialogOpen(true);
  };
  
  const handleDelete = async (shopId: string) => {
    if (!confirm("Are you sure you want to delete this shop?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "shops", shopId));
      setShops(shops.filter(s => s.id !== shopId));
      toast({ title: "Success", description: "Shop deleted successfully." });
    } catch (error) {
      console.error("Error deleting shop:", error);
      toast({ title: "Error", description: "Could not delete shop.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingShop(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading shops...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><ShoppingCart className="mr-2 h-6 w-6 text-primary" /> Shop Management</CardTitle>
          <CardDescription>Manage all shops in the system.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Shop
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><StoreIconLucide className="mr-2 h-6 w-6 text-primary"/>{editingShop ? 'Edit Shop' : 'Add New Shop'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
              <div><Label htmlFor="name">Shop Name</Label><Input id="name" name="name" value={formData.name} onChange={handleInputChange} /></div>
              <div><Label htmlFor="location">Location</Label><Input id="location" name="location" value={formData.location} onChange={handleInputChange} /></div>
              <div><Label htmlFor="contactPerson">Contact Person</Label><Input id="contactPerson" name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} /></div>
              <div><Label htmlFor="contactPhone">Contact Phone</Label><Input id="contactPhone" name="contactPhone" value={formData.contactPhone} onChange={handleInputChange} /></div>
              <div><Label htmlFor="shopType">Shop Type</Label><Input id="shopType" name="shopType" value={formData.shopType} onChange={handleInputChange} /></div>
              <div>
                <Label htmlFor="areaId">Area</Label>
                <Select value={formData.areaId} onValueChange={handleSelectChange}>
                  <SelectTrigger><SelectValue placeholder="Select an area" /></SelectTrigger>
                  <SelectContent>{areas.map(area => <SelectItem key={area.id} value={area.id}>{area.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : (editingShop ? 'Save Changes' : 'Add Shop')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
         <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search shops..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
            </div>
        </div>
        {filteredShops.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No shops found, or no shops match your search.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Added By</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredShops.map((shop) => (
                <TableRow key={shop.id}>
                  <TableCell className="font-medium">{shop.name}</TableCell>
                  <TableCell>{shop.areaName}</TableCell>
                  <TableCell>{shop.contactPerson} ({shop.contactPhone})</TableCell>
                  <TableCell>{shop.orderBookerName}</TableCell>
                  <TableCell className="text-right">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(shop)} disabled={isSubmitting}><Edit3 className="h-4 w-4" /></Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(shop.id)} disabled={isSubmitting}><Trash2 className="h-4 w-4" /></Button>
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
