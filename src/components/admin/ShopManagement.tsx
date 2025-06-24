
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, ShoppingCart, Store as StoreIconLucide, Search, Loader2, MapPin } from 'lucide-react';
import type { Shop, UserProfile, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const initialFormData: Omit<Shop, 'id' | 'orderBookerName' | 'areaName'> = { 
  name: "", 
  location: "", 
  orderBookerId: "", 
  outstandingAmount: 0,
  contactPerson: "",
  contactPhone: "",
  shopType: "",
  areaId: ""
};

const NO_ORDER_BOOKER_VALUE = "---no-order-booker-assigned---";

export default function ShopManagement() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const shopsSnapshot = await getDocs(collection(db, "shops"));
        setShops(shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));

        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnapshot = await getDocs(orderBookersQuery);
        setOrderBookers(orderBookersSnapshot.docs.map(docData => ({ uid: docData.id, ...docData.data() } as UserProfile)));

        const areasSnapshot = await getDocs(collection(db, "areas"));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch shops, order bookers, or areas.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ 
        ...prev, 
        [name]: type === 'number' ? parseFloat(value) || 0 : value 
    }));
  };

  const handleSelectChange = (name: string, value: string) => {
    if (name === 'orderBookerId') {
        setFormData(prev => ({ ...prev, orderBookerId: value === NO_ORDER_BOOKER_VALUE ? "" : value }));
    } else {
        setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.location || !formData.areaId) {
      toast({ title: "Validation Error", description: "Name, location, and area are required.", variant: "destructive" });
      return;
    }
    // Basic validation for new fields
    if (!formData.contactPerson) {
      toast({ title: "Validation Error", description: "Contact Person is required.", variant: "destructive" });
      return;
    }
    if (!formData.contactPhone) {
      toast({ title: "Validation Error", description: "Contact Phone is required.", variant: "destructive" });
      return;
    }
     if (!formData.shopType) {
      toast({ title: "Validation Error", description: "Shop Type is required.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    const selectedOrderBooker = orderBookers.find(d => d.uid === formData.orderBookerId);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    const shopData = {
      name: formData.name,
      location: formData.location,
      orderBookerId: formData.orderBookerId || "",
      orderBookerName: selectedOrderBooker?.displayName || '',
      outstandingAmount: formData.outstandingAmount,
      contactPerson: formData.contactPerson,
      contactPhone: formData.contactPhone,
      shopType: formData.shopType,
      areaId: formData.areaId || "",
      areaName: selectedArea?.name || "",
    };

    try {
      if (editingShop) {
        const shopDocRef = doc(db, "shops", editingShop.id);
        await updateDoc(shopDocRef, shopData);
        setShops(shops.map(s => s.id === editingShop.id ? { id: editingShop.id, ...shopData } : s));
        toast({ title: "Success", description: "Shop updated successfully." });
      } else {
         const q = query(collection(db, "shops"), where("name", "==", formData.name), where("location", "==", formData.location));
         const existing = await getDocs(q);
         if (!existing.empty) {
            toast({ title: "Error", description: `Shop with name "${formData.name}" at "${formData.location}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "shops"), shopData);
        setShops([...shops, { id: docRef.id, ...shopData }]);
        toast({ title: "Success", description: "Shop added successfully." });
      }
      setFormData(initialFormData);
      setEditingShop(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving shop:", error);
      toast({ title: "Error", description: "Could not save shop.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (shop: Shop) => {
    setEditingShop(shop);
    setFormData({ 
      name: shop.name, 
      location: shop.location, 
      orderBookerId: shop.orderBookerId || "", 
      outstandingAmount: shop.outstandingAmount,
      contactPerson: shop.contactPerson || "",
      contactPhone: shop.contactPhone || "",
      shopType: shop.shopType || "",
      areaId: shop.areaId || "",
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
          <CardDescription>Manage shop details, locations, and assigned order bookers.</CardDescription>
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
              <div>
                <Label htmlFor="name">Shop Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Corner Mart" />
              </div>
              <div>
                <Label htmlFor="location">Location / Address</Label>
                <Input id="location" name="location" value={formData.location} onChange={handleInputChange} placeholder="e.g., 123 Main St, Anytown" />
              </div>
              <div>
                <Label htmlFor="contactPerson">Contact Person</Label>
                <Input id="contactPerson" name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} placeholder="e.g., Mr. John Doe" />
              </div>
              <div>
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input id="contactPhone" name="contactPhone" type="tel" value={formData.contactPhone} onChange={handleInputChange} placeholder="e.g., 0300-1234567" />
              </div>
              <div>
                <Label htmlFor="shopType">Shop Type</Label>
                <Input id="shopType" name="shopType" value={formData.shopType} onChange={handleInputChange} placeholder="e.g., General Store, Kiosk" />
              </div>
              <div>
                <Label htmlFor="areaId">Assign Area</Label>
                <Select 
                    value={formData.areaId || ""} 
                    onValueChange={(value) => handleSelectChange('areaId', value)}
                >
                  <SelectTrigger id="areaId">
                    <SelectValue placeholder="Select an area" />
                  </SelectTrigger>
                  <SelectContent>
                    {areas.map(area => (
                        <SelectItem key={area.id} value={area.id}>{area.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="orderBookerId">Assign Order Booker</Label>
                <Select 
                    value={formData.orderBookerId || NO_ORDER_BOOKER_VALUE} 
                    onValueChange={(value) => handleSelectChange('orderBookerId', value)}
                >
                  <SelectTrigger id="orderBookerId">
                    <SelectValue placeholder="Select an order booker" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_ORDER_BOOKER_VALUE}>None</SelectItem>
                    {orderBookers.map(orderBooker => (
                        <SelectItem key={orderBooker.uid} value={orderBooker.uid}>{orderBooker.displayName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingShop ? 'Saving...' : 'Adding...')}
                {isSubmitting ? '' : (editingShop ? 'Save Changes' : 'Add Shop')}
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
                <TableHead>Area</TableHead>
                <TableHead>Contact Person</TableHead>
                <TableHead>Contact Phone</TableHead>
                <TableHead>Shop Type</TableHead>
                <TableHead>Assigned Order Booker</TableHead>
                <TableHead className="text-right">Outstanding Amt.</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shops.map((shop) => (
                <TableRow key={shop.id}>
                  <TableCell className="font-medium">{shop.name}</TableCell>
                  <TableCell>{shop.location}</TableCell>
                  <TableCell>{shop.areaName || '-'}</TableCell>
                  <TableCell>{shop.contactPerson || '-'}</TableCell>
                  <TableCell>{shop.contactPhone || '-'}</TableCell>
                  <TableCell>{shop.shopType || '-'}</TableCell>
                  <TableCell>{shop.orderBookerName || 'N/A'}</TableCell>
                  <TableCell className="text-right">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(shop)} aria-label="Edit shop" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(shop.id)} aria-label="Delete shop" disabled={isSubmitting}>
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
