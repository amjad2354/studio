
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, ShoppingCart, Store as StoreIconLucide, Search, Loader2 } from 'lucide-react';
import type { SubDistributor, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

const initialFormData: Omit<SubDistributor, 'id' | 'tsoName' | 'areaName' | 'tsoId' | 'outstandingAmount'> = { 
  name: "", 
  location: "", 
  contactPerson: "",
  contactPhone: "",
  sdType: "",
  areaId: ""
};

export default function MySDsView() {
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSd, setEditingSd] = useState<SubDistributor | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const fetchMySds = useCallback(async () => {
    if (!currentUser) {
        setIsLoading(false);
        return;
    };
    setIsLoading(true);
    try {
      const sdsQuery = query(collection(db, "sds"), where("tsoId", "==", currentUser.uid));
      const sdsSnapshot = await getDocs(sdsQuery);
      const fetchedSds = sdsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor));
      fetchedSds.sort((a,b) => a.name.localeCompare(b.name));
      setSds(fetchedSds);

      const areasSnapshot = await getDocs(collection(db, "areas"));
      setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch your Sub Distributors.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchMySds();
  }, [fetchMySds]);

  const filteredSds = sds.filter(sd =>
    sd.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (sd.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase())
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
        toast({ title: "Authentication Error", description: "You must be logged in to add an SD.", variant: "destructive" });
        return;
    }
    
    setIsSubmitting(true);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    try {
      if (editingSd) {
        const sdUpdateData = {
          ...formData,
          areaName: selectedArea?.name || "",
        };
        const sdDocRef = doc(db, "sds", editingSd.id);
        await updateDoc(sdDocRef, sdUpdateData as any);
        toast({ title: "Success", description: "Sub Distributor updated successfully." });
      } else {
        const newSdData: Omit<SubDistributor, 'id'> = {
          ...formData,
          outstandingAmount: 0,
          tsoId: currentUser.uid,
          tsoName: currentUser.displayName || "",
          areaName: selectedArea?.name || "",
        };
        await addDoc(collection(db, "sds"), newSdData);
        toast({ title: "Success", description: "Sub Distributor added successfully." });
      }
      setFormData(initialFormData);
      setEditingSd(null);
      setIsDialogOpen(false);
      fetchMySds(); // Refresh list
    } catch (error: any) {
      console.error("Error saving Sub Distributor:", error);
      toast({ title: "Error", description: error.message, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (sd: SubDistributor) => {
    setEditingSd(sd);
    setFormData({
        name: sd.name,
        location: sd.location,
        contactPerson: sd.contactPerson,
        contactPhone: sd.contactPhone,
        sdType: sd.sdType,
        areaId: sd.areaId
    });
    setIsDialogOpen(true);
  };

  const openAddDialog = () => {
    setEditingSd(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading your Sub Distributors...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><ShoppingCart className="mr-2 h-6 w-6 text-primary" /> My Sub Distributors</CardTitle>
          <CardDescription>Add, view, and manage the Sub Distributors assigned to you.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New SD
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><StoreIconLucide className="mr-2 h-6 w-6 text-primary"/>{editingSd ? 'Edit SD' : 'Add New SD'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
              <div><Label htmlFor="name">SD Name</Label><Input id="name" name="name" value={formData.name} onChange={handleInputChange} /></div>
              <div><Label htmlFor="location">Location</Label><Input id="location" name="location" value={formData.location} onChange={handleInputChange} /></div>
              <div><Label htmlFor="contactPerson">Contact Person</Label><Input id="contactPerson" name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} /></div>
              <div><Label htmlFor="contactPhone">Contact Phone</Label><Input id="contactPhone" name="contactPhone" value={formData.contactPhone} onChange={handleInputChange} /></div>
              <div><Label htmlFor="sdType">SD Type</Label><Input id="sdType" name="sdType" value={formData.sdType} onChange={handleInputChange} /></div>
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
              <Button onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : (editingSd ? 'Save Changes' : 'Add SD')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
         <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search your Sub Distributors..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
            </div>
        </div>
        {filteredSds.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>You haven't added any Sub Distributors yet, or no SDs match your search.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSds.map((sd) => (
                <TableRow key={sd.id}>
                  <TableCell className="font-medium">{sd.name}</TableCell>
                  <TableCell>{sd.areaName}</TableCell>
                  <TableCell>{sd.contactPerson} ({sd.contactPhone})</TableCell>
                  <TableCell className="text-right">Rs. {sd.outstandingAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(sd)} disabled={isSubmitting}><Edit3 className="h-4 w-4" /></Button>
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
