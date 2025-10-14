
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Globe, Search, Loader2 } from 'lucide-react';
import type { Region } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<Region, 'id'> = { name: "" };

export default function RegionManagement() {
  const [regions, setRegions] = useState<Region[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRegion, setEditingRegion] = useState<Region | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchRegions = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const regionsSnapshot = await getDocs(collection(db, "regions"));
        const regionList = regionsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Region));
        setRegions(regionList);
      } catch (error) {
        console.error("Error fetching regions:", error);
        toast({ title: "Error", description: "Could not fetch regions.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchRegions();
  }, [toast, currentUser]);

  const filteredRegions = regions.filter(region =>
    region.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name) {
      toast({ title: "Validation Error", description: "Region name is required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const processedData = { name: toTitleCase(formData.name) };
    try {
      if (editingRegion) {
        const regionDocRef = doc(db, "regions", editingRegion.id);
        await updateDoc(regionDocRef, processedData);
        setRegions(regions.map(r => r.id === editingRegion.id ? { ...r, ...processedData, id: editingRegion.id } : r));
        toast({ title: "Success", description: "Region updated successfully." });
      } else {
        const q = query(collection(db, "regions"), where("name", "==", processedData.name));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Region "${processedData.name}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "regions"), processedData);
        setRegions([...regions, { id: docRef.id, ...processedData }]);
        toast({ title: "Success", description: "Region added successfully." });
      }
      setFormData(initialFormData);
      setEditingRegion(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving region:", error);
      toast({ title: "Error", description: "Could not save region.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (region: Region) => {
    setEditingRegion(region);
    setFormData({ name: region.name });
    setIsDialogOpen(true);
  };

  const handleDelete = async (regionId: string) => {
    if (!confirm("Are you sure you want to delete this region?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "regions", regionId));
      setRegions(regions.filter(r => r.id !== regionId));
      toast({ title: "Success", description: "Region deleted successfully." });
    } catch (error) {
      console.error("Error deleting region:", error);
      toast({ title: "Error", description: "Could not delete region.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingRegion(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading regions...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Globe className="mr-2 h-6 w-6 text-primary" /> Region Management</CardTitle>
          <CardDescription>Define and manage top-level geographical regions.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog}>
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Region
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Globe className="mr-2 h-6 w-6 text-primary"/>{editingRegion ? 'Edit Region' : 'Add New Region'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Region Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., North, South" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingRegion ? 'Save Changes' : 'Add Region')}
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
                  placeholder="Search by region name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredRegions.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{regions.length === 0 ? "No regions found. Add one to get started." : "No regions found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Region Name</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRegions.map((region, index) => (
                <TableRow key={region.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{region.name}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(region)} aria-label="Edit region" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(region.id)} aria-label="Delete region" disabled={isSubmitting}>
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
