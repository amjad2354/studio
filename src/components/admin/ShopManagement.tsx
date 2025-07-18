
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PlusCircle, Edit3, Trash2, ShoppingCart, Store as StoreIconLucide, Search, Loader2, MapPin, Info } from 'lucide-react';
import type { Shop, Area, Order, Payment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '../ui/scroll-area';

const initialFormData: Omit<Shop, 'id' | 'orderBookerName' | 'areaName'> = { 
  name: "", 
  location: "", 
  outstandingAmount: 0,
  contactPerson: "",
  contactPhone: "",
  shopType: "",
  areaId: "",
  orderBookerId: "",
};

const CreditHistoryPopover = ({ shopId }: { shopId: string }) => {
    const [history, setHistory] = useState<(Order | Payment)[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchHistory = async () => {
        setIsLoading(true);
        try {
            // Fetch all orders for the shop, sorted by date. Filter in the app.
            const ordersQuery = query(collection(db, 'orders'), where('shopId', '==', shopId), orderBy('date', 'asc'));
            const paymentsQuery = query(collection(db, 'manualPayments'), where('shopId', '==', shopId), orderBy('date', 'asc'));

            const [ordersSnap, paymentsSnap] = await Promise.all([
                getDocs(ordersQuery),
                getDocs(paymentsQuery),
            ]);
            
            // Filter orders with outstanding amounts client-side
            const ordersData = ordersSnap.docs
                .map(d => ({ ...d.data(), id: d.id, type: 'order' } as Order & { type: 'order' }))
                .filter(o => o.outstandingAmountForThisOrder > 0);

            const paymentsData = paymentsSnap.docs.map(d => ({ ...d.data(), id: d.id, type: 'payment' } as Payment & { type: 'payment' }));
            
            const combinedHistory = [...ordersData, ...paymentsData].sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
            setHistory(combinedHistory);

        } catch (error) {
            console.error("Failed to fetch credit history:", error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Popover onOpenChange={(open) => { if (open) fetchHistory() }}>
            <PopoverTrigger asChild>
                <Button variant="link" className="p-0 h-auto font-semibold text-red-600">
                    <Info className="mr-1 h-3 w-3" />
                    Details
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
                <div className="space-y-2">
                    <h4 className="font-medium leading-none">Credit History</h4>
                    <p className="text-sm text-muted-foreground">Recent transactions affecting balance.</p>
                </div>
                {isLoading ? (
                    <div className="flex items-center justify-center p-4">
                        <Loader2 className="animate-spin" />
                    </div>
                ) : (
                <ScrollArea className="h-48 mt-4">
                    <div className="grid gap-4">
                        {history.length === 0 ? <p className="text-sm text-muted-foreground">No transaction history found.</p> :
                        history.map(item => (
                            <div key={`${(item as any).type}-${item.id}`} className="grid grid-cols-[1fr_auto] items-start gap-4">
                                <div className="grid gap-1">
                                    <p className="text-sm font-medium leading-none capitalize">
                                        {(item as any).type === 'order' ? `Order #${(item as Order).orderId}` : 'Payment Received'}
                                    </p>
                                    <p className="text-sm text-muted-foreground">{new Date(item.date).toLocaleDateString()}</p>
                                </div>
                                <div className={`text-sm font-medium text-right ${(item as any).type === 'order' ? 'text-destructive' : 'text-green-600'}`}>
                                    {(item as any).type === 'order' ? `+Rs. ${(item as Order).outstandingAmountForThisOrder.toFixed(2)}` : `-Rs. ${(item as Payment).amount.toFixed(2)}`}
                                </div>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
                )}
            </PopoverContent>
        </Popover>
    );
};


export default function ShopManagement() {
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

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const shopsSnapshot = await getDocs(collection(db, "shops"));
        setShops(shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop)));

        const areasSnapshot = await getDocs(collection(db, "areas"));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch shops or areas.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredShops = shops.filter(shop =>
    shop.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (shop.areaName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (shop.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (shop.contactPhone || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (shop.shopType || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ 
        ...prev, 
        [name]: type === 'number' ? parseFloat(value) || 0 : value 
    }));
  };

  const handleSelectChange = (name: 'areaId', value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.location || !formData.areaId) {
      toast({ title: "Validation Error", description: "Name, location, and area are required.", variant: "destructive" });
      return;
    }
    if (!formData.contactPerson || !formData.contactPhone || !formData.shopType) {
      toast({ title: "Validation Error", description: "Contact person, phone, and shop type are required.", variant: "destructive" });
      return;
    }

    if (!currentUser) {
        toast({ title: "Error", description: "You must be logged in.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    try {
      if (editingShop) {
        const shopUpdateData = {
          name: formData.name,
          location: formData.location,
          outstandingAmount: formData.outstandingAmount,
          contactPerson: formData.contactPerson,
          contactPhone: formData.contactPhone,
          shopType: formData.shopType,
          areaId: formData.areaId || "",
          areaName: selectedArea?.name || "",
        };

        const shopDocRef = doc(db, "shops", editingShop.id);
        await updateDoc(shopDocRef, shopUpdateData);
        setShops(shops.map(s => s.id === editingShop.id ? { ...s, ...shopUpdateData } : s));
        toast({ title: "Success", description: "Shop updated successfully." });
      } else {
        const newShopData: Omit<Shop, 'id'> = {
          name: formData.name,
          location: formData.location,
          outstandingAmount: formData.outstandingAmount,
          contactPerson: formData.contactPerson,
          contactPhone: formData.contactPhone,
          shopType: formData.shopType,
          areaId: formData.areaId || "",
          areaName: selectedArea?.name || "",
          orderBookerId: currentUser.uid,
          orderBookerName: currentUser.displayName || "Admin",
        };
        const docRef = await addDoc(collection(db, "shops"), newShopData);
        setShops([...shops, { id: docRef.id, ...newShopData }]);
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
      outstandingAmount: shop.outstandingAmount,
      contactPerson: shop.contactPerson || "",
      contactPhone: shop.contactPhone || "",
      shopType: shop.shopType || "",
      areaId: shop.areaId || "",
      orderBookerId: shop.orderBookerId,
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
          <CardDescription>Manage shop details, locations, and other information.</CardDescription>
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
                <Label htmlFor="outstandingAmount">Outstanding Amount (Rs.)</Label>
                <Input id="outstandingAmount" name="outstandingAmount" type="number" step="0.01" value={formData.outstandingAmount} onChange={handleInputChange} placeholder="0.00" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingShop ? 'Save Changes' : 'Add Shop')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by name, area, contact, type..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredShops.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{shops.length === 0 ? "No shops found. Add one to get started." : "No shops found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Contact Person</TableHead>
                <TableHead>Contact Phone</TableHead>
                <TableHead>Shop Type</TableHead>
                <TableHead>Added By</TableHead>
                <TableHead className="text-right">Outstanding Amt.</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredShops.map((shop, index) => (
                <TableRow key={shop.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{shop.name}</TableCell>
                  <TableCell>{shop.location}</TableCell>
                  <TableCell>{shop.areaName || '-'}</TableCell>
                  <TableCell>{shop.contactPerson || '-'}</TableCell>
                  <TableCell>{shop.contactPhone || '-'}</TableCell>
                  <TableCell>{shop.shopType || '-'}</TableCell>
                  <TableCell>{shop.orderBookerName || 'N/A'}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end">
                        <span className="font-semibold text-red-600">Rs. {shop.outstandingAmount.toFixed(2)}</span>
                        {shop.outstandingAmount > 0 && <CreditHistoryPopover shopId={shop.id} />}
                    </div>
                  </TableCell>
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


