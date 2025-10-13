
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Milestone, Search, Loader2 } from 'lucide-react';
import type { Territory, Area } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<Territory, 'id' | 'areaName'> = { name: "", areaId: "" };

export default function TerritoryManagement() {
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTerritory, setEditingTerritory] = useState<Territory | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [territoriesSnap, areasSnap] = await Promise.all([
          getDocs(collection(db, "territories")),
          getDocs(collection(db, "areas"))
        ]);
        const territoryList = territoriesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Territory));
        const areaList = areasSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Area));
        setTerritories(territoryList);
        setAreas(areaList);
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch territories or areas.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredTerritories = territories.filter(territory =>
    territory.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (territory.areaName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleSelectChange = (name: 'areaId', value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.areaId) {
      toast({ title: "Validation Error", description: "Territory name and Area are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    try {
      const territoryData = { 
        name: toTitleCase(formData.name),
        areaId: formData.areaId,
        areaName: selectedArea?.name || ''
      };

      if (editingTerritory) {
        const territoryDocRef = doc(db, "territories", editingTerritory.id);
        await updateDoc(territoryDocRef, territoryData);
        setTerritories(territories.map(t => t.id === editingTerritory.id ? { ...t, ...territoryData, id: editingTerritory.id } : t));
        toast({ title: "Success", description: "Territory updated successfully." });
      } else {
        const q = query(collection(db, "territories"), where("name", "==", territoryData.name), where("areaId", "==", territoryData.areaId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Territory "${territoryData.name}" already exists in this area.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "territories"), territoryData);
        setTerritories([...territories, { id: docRef.id, ...territoryData }]);
        toast({ title: "Success", description: "Territory added successfully." });
      }
      setFormData(initialFormData);
      setEditingTerritory(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving territory:", error);
      toast({ title: "Error", description: "Could not save territory.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (territory: Territory) => {
    setEditingTerritory(territory);
    setFormData({ name: territory.name, areaId: territory.areaId });
    setIsDialogOpen(true);
  };

  const handleDelete = async (territoryId: string) => {
    if (!confirm("Are you sure you want to delete this territory?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "territories", territoryId));
      setTerritories(territories.filter(t => t.id !== territoryId));
      toast({ title: "Success", description: "Territory deleted successfully." });
    } catch (error) {
      console.error("Error deleting territory:", error);
      toast({ title: "Error", description: "Could not delete territory.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingTerritory(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading territories...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Milestone className="mr-2 h-6 w-6 text-primary" /> Territory Management</CardTitle>
          <CardDescription>Define and manage geographical territories within areas.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog}>
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Territory
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Milestone className="mr-2 h-6 w-6 text-primary"/>{editingTerritory ? 'Edit Territory' : 'Add New Territory'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="areaId">Area</Label>
                 <Select value={formData.areaId} onValueChange={(v) => handleSelectChange('areaId', v)}>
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
                <Label htmlFor="name">Territory Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Block A, Phase 1" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingTerritory ? 'Save Changes' : 'Add Territory')}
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
                  placeholder="Search by territory or area..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredTerritories.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{territories.length === 0 ? "No territories found. Add one to get started." : "No territories found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Territory Name</TableHead>
                <TableHead>Area Name</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTerritories.map((territory, index) => (
                <TableRow key={territory.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{territory.name}</TableCell>
                  <TableCell>{territory.areaName}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(territory)} aria-label="Edit territory" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(territory.id)} aria-label="Delete territory" disabled={isSubmitting}>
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
