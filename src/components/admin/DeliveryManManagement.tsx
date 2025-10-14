
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, UserSquare, Search, Loader2 } from 'lucide-react';
import type { DeliveryMan } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Textarea } from '../ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<DeliveryMan, 'id'> = {
    name: "",
    contactPhone: "",
    address: "",
    cnicNumber: "",
    vehicleType: "",
    vehicleNumber: "",
};

export default function DeliveryManManagement() {
  const [deliveryMen, setDeliveryMen] = useState<DeliveryMan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDeliveryMan, setEditingDeliveryMan] = useState<DeliveryMan | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
        const deliveryMenSnapshot = await getDocs(collection(db, "deliveryMen"));
        const deliveryMenList = deliveryMenSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as DeliveryMan));
        setDeliveryMen(deliveryMenList.sort((a,b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch delivery men.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredDeliveryMen = deliveryMen.filter(deliveryMan =>
    deliveryMan.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (deliveryMan.contactPhone || '').includes(searchTerm)
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.contactPhone) {
      toast({ title: "Validation Error", description: "Delivery Man's name and contact phone are required.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    
    const deliveryManData: Omit<DeliveryMan, 'id'> = {
        name: toTitleCase(formData.name),
        contactPhone: formData.contactPhone,
        address: toTitleCase(formData.address || ""),
        cnicNumber: formData.cnicNumber || "",
        vehicleType: toTitleCase(formData.vehicleType || ""),
        vehicleNumber: formData.vehicleNumber || "",
    };

    try {
        if (editingDeliveryMan) {
            const deliveryManDocRef = doc(db, "deliveryMen", editingDeliveryMan.id);
            await updateDoc(deliveryManDocRef, deliveryManData as any);
            toast({ title: "Success", description: "Delivery Man updated successfully." });
        } else {
            await addDoc(collection(db, "deliveryMen"), deliveryManData);
            toast({ title: "Success", description: "Delivery Man added successfully." });
        }
        
        setIsDialogOpen(false);
        fetchData(); // Refetch all data to keep it in sync

    } catch (error: any) {
        console.error("Error saving delivery man:", error);
        toast({ title: "Error", description: `Could not save delivery man: ${error.message}.`, variant: "destructive" });
    }
    
    setIsSubmitting(false);
  };
  
  const handleAddNew = () => {
    setEditingDeliveryMan(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  }

  const handleEdit = (deliveryMan: DeliveryMan) => {
    setEditingDeliveryMan(deliveryMan);
    setFormData({
      name: deliveryMan.name,
      contactPhone: deliveryMan.contactPhone,
      address: deliveryMan.address || "",
      cnicNumber: deliveryMan.cnicNumber || "",
      vehicleType: deliveryMan.vehicleType || "",
      vehicleNumber: deliveryMan.vehicleNumber || "",
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (deliveryManId: string) => {
    if (!confirm("Are you sure you want to delete this delivery man?")) return;
    try {
      await deleteDoc(doc(db, "deliveryMen", deliveryManId));
      toast({ title: "Success", description: "Delivery Man deleted." });
      setDeliveryMen(prev => prev.filter(s => s.id !== deliveryManId));
    } catch (error) {
      console.error("Error deleting delivery man:", error);
      toast({ title: "Error", description: "Could not delete delivery man.", variant: "destructive" });
    }
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading delivery men...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><UserSquare className="mr-2 h-6 w-6 text-primary" /> Delivery Men Management</CardTitle>
          <CardDescription>Manage field staff for deliveries and payment collections.</CardDescription>
        </div>
        <Button onClick={handleAddNew}>
            <PlusCircle className="mr-2 h-5 w-5" /> Add New Delivery Man
        </Button>
      </CardHeader>
      <CardContent>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><UserSquare className="mr-2 h-6 w-6 text-primary"/>{editingDeliveryMan ? 'Edit Delivery Man' : 'Add New Delivery Man'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
              <div>
                <Label htmlFor="name">Delivery Man's Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., John Doe" />
              </div>
              <div>
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input id="contactPhone" name="contactPhone" type="tel" value={formData.contactPhone} onChange={handleInputChange} placeholder="e.g., 03001234567" />
              </div>
              <div>
                <Label htmlFor="cnicNumber">CNIC Number (Optional)</Label>
                <Input id="cnicNumber" name="cnicNumber" value={formData.cnicNumber || ''} onChange={handleInputChange} placeholder="e.g., 12345-1234567-1" />
              </div>
               <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label htmlFor="vehicleType">Vehicle Type (Optional)</Label>
                    <Input id="vehicleType" name="vehicleType" value={formData.vehicleType || ''} onChange={handleInputChange} placeholder="e.g., Motorcycle" />
                </div>
                <div>
                    <Label htmlFor="vehicleNumber">Vehicle Number (Optional)</Label>
                    <Input id="vehicleNumber" name="vehicleNumber" value={formData.vehicleNumber || ''} onChange={handleInputChange} placeholder="e.g., KHI-1234" />
                </div>
              </div>
              <div>
                <Label htmlFor="address">Address (Optional)</Label>
                <Textarea id="address" name="address" value={formData.address} onChange={handleInputChange} placeholder="Delivery Man's address" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingDeliveryMan ? 'Save Changes' : 'Create Delivery Man')}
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

        {filteredDeliveryMen.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground"><Search size={48} className="mx-auto mb-2" /><p>No delivery men found.</p></div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Vehicle Type</TableHead>
                <TableHead>Vehicle Number</TableHead>
                <TableHead>Address</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDeliveryMen.map((deliveryMan) => (
                <TableRow key={deliveryMan.id}>
                  <TableCell className="font-medium">{deliveryMan.name}</TableCell>
                  <TableCell>{deliveryMan.contactPhone}</TableCell>
                  <TableCell>{deliveryMan.vehicleType || 'N/A'}</TableCell>
                  <TableCell>{deliveryMan.vehicleNumber || 'N/A'}</TableCell>
                  <TableCell>{deliveryMan.address || 'N/A'}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(deliveryMan)} aria-label="Edit Delivery Man" disabled={isSubmitting}><Edit3 className="h-4 w-4" /></Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(deliveryMan.id)} aria-label="Delete Delivery Man" disabled={isSubmitting}><Trash2 className="h-4 w-4" /></Button>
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
