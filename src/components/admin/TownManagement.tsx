
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Map, Search, Loader2 } from 'lucide-react';
import type { Town, Territory } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<Town, 'id' | 'territoryName'> = { name: "", territoryId: "" };

export default function TownManagement() {
  const [towns, setTowns] = useState<Town[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTown, setEditingTown] = useState<Town | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [townsSnap, territoriesSnap] = await Promise.all([
          getDocs(collection(db, "towns")),
          getDocs(collection(db, "territories"))
        ]);
        const townList = townsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Town));
        const territoryList = territoriesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Territory));
        setTowns(townList);
        setTerritories(territoryList);
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch towns or territories.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredTowns = towns.filter(town =>
    town.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (town.territoryName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleSelectChange = (name: 'territoryId', value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.territoryId) {
      toast({ title: "Validation Error", description: "Town name and Territory are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedTerritory = territories.find(t => t.id === formData.territoryId);

    try {
      const townData = { 
        name: toTitleCase(formData.name),
        territoryId: formData.territoryId,
        territoryName: selectedTerritory?.name || ''
      };

      if (editingTown) {
        const townDocRef = doc(db, "towns", editingTown.id);
        await updateDoc(townDocRef, townData);
        setTowns(towns.map(t => t.id === editingTown.id ? { ...t, ...townData, id: editingTown.id } : t));
        toast({ title: "Success", description: "Town updated successfully." });
      } else {
        const q = query(collection(db, "towns"), where("name", "==", townData.name), where("territoryId", "==", townData.territoryId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Town "${townData.name}" already exists in this territory.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "towns"), townData);
        setTowns([...towns, { id: docRef.id, ...townData }]);
        toast({ title: "Success", description: "Town added successfully." });
      }
      setFormData(initialFormData);
      setEditingTown(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving town:", error);
      toast({ title: "Error", description: "Could not save town.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (town: Town) => {
    setEditingTown(town);
    setFormData({ name: town.name, territoryId: town.territoryId });
    setIsDialogOpen(true);
  };

  const handleDelete = async (townId: string) => {
    if (!confirm("Are you sure you want to delete this town?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "towns", townId));
      setTowns(towns.filter(t => t.id !== townId));
      toast({ title: "Success", description: "Town deleted successfully." });
    } catch (error) {
      console.error("Error deleting town:", error);
      toast({ title: "Error", description: "Could not delete town.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingTown(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading towns...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Map className="mr-2 h-6 w-6 text-primary" /> Town Management</CardTitle>
          <CardDescription>Define and manage towns within territories.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog}>
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Town
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Map className="mr-2 h-6 w-6 text-primary"/>{editingTown ? 'Edit Town' : 'Add New Town'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="territoryId">Territory</Label>
                 <Select value={formData.territoryId} onValueChange={(v) => handleSelectChange('territoryId', v)}>
                    <SelectTrigger id="territoryId">
                        <SelectValue placeholder="Select a territory" />
                    </SelectTrigger>
                    <SelectContent>
                        {territories.map(territory => (
                            <SelectItem key={territory.id} value={territory.id}>{territory.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="name">Town Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Downtown, Uptown" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingTown ? 'Save Changes' : 'Add Town')}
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
                  placeholder="Search by town or territory..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredTowns.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{towns.length === 0 ? "No towns found. Add one to get started." : "No towns found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Town Name</TableHead>
                <TableHead>Territory Name</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTowns.map((town, index) => (
                <TableRow key={town.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{town.name}</TableCell>
                  <TableCell>{town.territoryName}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(town)} aria-label="Edit town" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(town.id)} aria-label="Delete town" disabled={isSubmitting}>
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
