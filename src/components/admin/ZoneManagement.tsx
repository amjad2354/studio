
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Locate, Search, Loader2 } from 'lucide-react';
import type { Zone, Region } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<Zone, 'id' | 'regionName'> = { name: "", regionId: "" };

export default function ZoneManagement() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<Zone | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [zonesSnap, regionsSnap] = await Promise.all([
          getDocs(collection(db, "zones")),
          getDocs(collection(db, "regions"))
        ]);
        const zoneList = zonesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Zone));
        const regionList = regionsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Region));
        setZones(zoneList);
        setRegions(regionList);
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch zones or regions.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredZones = zones.filter(zone =>
    zone.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (zone.regionName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleSelectChange = (name: 'regionId', value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.regionId) {
      toast({ title: "Validation Error", description: "Zone name and Region are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const selectedRegion = regions.find(r => r.id === formData.regionId);

    try {
      const zoneData = { 
        name: toTitleCase(formData.name),
        regionId: formData.regionId,
        regionName: selectedRegion?.name || ''
      };

      if (editingZone) {
        const zoneDocRef = doc(db, "zones", editingZone.id);
        await updateDoc(zoneDocRef, zoneData);
        setZones(zones.map(z => z.id === editingZone.id ? { ...z, ...zoneData, id: editingZone.id } : z));
        toast({ title: "Success", description: "Zone updated successfully." });
      } else {
        const q = query(collection(db, "zones"), where("name", "==", zoneData.name), where("regionId", "==", zoneData.regionId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Zone "${zoneData.name}" already exists in this region.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "zones"), zoneData);
        setZones([...zones, { id: docRef.id, ...zoneData }]);
        toast({ title: "Success", description: "Zone added successfully." });
      }
      setFormData(initialFormData);
      setEditingZone(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving zone:", error);
      toast({ title: "Error", description: "Could not save zone.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (zone: Zone) => {
    setEditingZone(zone);
    setFormData({ name: zone.name, regionId: zone.regionId });
    setIsDialogOpen(true);
  };

  const handleDelete = async (zoneId: string) => {
    if (!confirm("Are you sure you want to delete this zone?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "zones", zoneId));
      setZones(zones.filter(z => z.id !== zoneId));
      toast({ title: "Success", description: "Zone deleted successfully." });
    } catch (error) {
      console.error("Error deleting zone:", error);
      toast({ title: "Error", description: "Could not delete zone.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingZone(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading zones...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Locate className="mr-2 h-6 w-6 text-primary" /> Zone Management</CardTitle>
          <CardDescription>Define and manage geographical zones within regions.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog}>
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Zone
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Locate className="mr-2 h-6 w-6 text-primary"/>{editingZone ? 'Edit Zone' : 'Add New Zone'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="regionId">Region</Label>
                 <Select value={formData.regionId} onValueChange={(v) => handleSelectChange('regionId', v)}>
                    <SelectTrigger id="regionId">
                        <SelectValue placeholder="Select a region" />
                    </SelectTrigger>
                    <SelectContent>
                        {regions.map(region => (
                            <SelectItem key={region.id} value={region.id}>{region.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="name">Zone Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Downtown, Suburbs" />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingZone ? 'Save Changes' : 'Add Zone')}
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
                  placeholder="Search by zone or region..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredZones.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{zones.length === 0 ? "No zones found. Add one to get started." : "No zones found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Zone Name</TableHead>
                <TableHead>Region Name</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredZones.map((zone, index) => (
                <TableRow key={zone.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{zone.name}</TableCell>
                  <TableCell>{zone.regionName}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(zone)} aria-label="Edit zone" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(zone.id)} aria-label="Delete zone" disabled={isSubmitting}>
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
