
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, MapPin, MapPinned, Search, Loader2 } from 'lucide-react';
import type { Area, Zone } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<Area, 'id' | 'zoneName'> = { name: "", zoneId: "" };

export default function AreaManagement() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<Area | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [areasSnap, zonesSnap] = await Promise.all([
          getDocs(collection(db, "areas")),
          getDocs(collection(db, "zones"))
        ]);
        const areaList = areasSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Area));
        const zoneList = zonesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Zone));
        setAreas(areaList);
        setZones(zoneList);
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch areas or zones.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredAreas = areas.filter(area =>
    area.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (area.zoneName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: toTitleCase(value) }));
  };
  
  const handleSelectChange = (name: 'zoneId', value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.zoneId) {
      toast({ title: "Validation Error", description: "Area name and Zone are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedZone = zones.find(z => z.id === formData.zoneId);

    try {
      const areaData = { 
        name: toTitleCase(formData.name),
        zoneId: formData.zoneId,
        zoneName: selectedZone?.name || ''
      };

      if (editingArea) {
        const areaDocRef = doc(db, "areas", editingArea.id);
        await updateDoc(areaDocRef, areaData);
        setAreas(areas.map(a => a.id === editingArea.id ? { ...a, ...areaData, id: editingArea.id } : a));
        toast({ title: "Success", description: "Area updated successfully." });
      } else {
        const q = query(collection(db, "areas"), where("name", "==", areaData.name), where("zoneId", "==", areaData.zoneId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Area "${areaData.name}" already exists in this zone.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "areas"), areaData);
        setAreas([...areas, { id: docRef.id, ...areaData }]);
        toast({ title: "Success", description: "Area added successfully." });
      }
      setFormData(initialFormData);
      setEditingArea(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving area:", error);
      toast({ title: "Error", description: "Could not save area.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (area: Area) => {
    setEditingArea(area);
    setFormData({ name: area.name, zoneId: area.zoneId || "" });
    setIsDialogOpen(true);
  };

  const handleDelete = async (areaId: string) => {
    if (!confirm("Are you sure you want to delete this area?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "areas", areaId));
      setAreas(areas.filter(a => a.id !== areaId));
      toast({ title: "Success", description: "Area deleted successfully." });
    } catch (error) {
      console.error("Error deleting area:", error);
      toast({ title: "Error", description: "Could not delete area.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingArea(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading areas...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><MapPin className="mr-2 h-6 w-6 text-primary" /> Area Management</CardTitle>
          <CardDescription>Define and manage geographical areas within zones.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog}>
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Area
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><MapPinned className="mr-2 h-6 w-6 text-primary"/>{editingArea ? 'Edit Area' : 'Add New Area'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="zoneId">Zone</Label>
                 <Select value={formData.zoneId} onValueChange={(v) => handleSelectChange('zoneId', v)}>
                    <SelectTrigger id="zoneId">
                        <SelectValue placeholder="Select a zone" />
                    </SelectTrigger>
                    <SelectContent>
                        {zones.map(zone => (
                            <SelectItem key={zone.id} value={zone.id}>{zone.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="name">Area Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Sector I-9" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingArea ? 'Save Changes' : 'Add Area')}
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
                  placeholder="Search by area or zone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredAreas.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{areas.length === 0 ? "No areas found. Add one to get started." : "No areas found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Area Name</TableHead>
                <TableHead>Zone Name</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAreas.map((area, index) => (
                <TableRow key={area.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{area.name}</TableCell>
                  <TableCell>{area.zoneName}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(area)} aria-label="Edit area" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(area.id)} aria-label="Delete area" disabled={isSubmitting}>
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
