
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Users2, UserPlus, Search, Loader2, ShieldCheck, Briefcase, UserCog } from 'lucide-react';
import type { UserProfile, Store, Area, UserRole } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

const initialFormData = {
    displayName: "",
    email: "",
    password: "",
    role: 'order booker' as UserRole,
    assignedStoreId: null as string | null,
    assignedAreaIds: [] as string[]
};

const NO_STORE_VALUE = "---no-store-assigned---";

export default function OrderBookerManagement() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const { createUser } = useAuth();

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const adminQuery = query(collection(db, "users"), where("role", "==", "admin"));
      const orderBookerQuery = query(collection(db, "users"), where("role", "==", "order booker"));

      const [adminSnapshot, orderBookerSnapshot, storesSnapshot, areasSnapshot] = await Promise.all([
        getDocs(adminQuery),
        getDocs(orderBookerQuery),
        getDocs(collection(db, "stores")),
        getDocs(collection(db, "areas")),
      ]);

      const adminUsers = adminSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile));
      const orderBookerUsers = orderBookerSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile));
      
      setUsers([...adminUsers, ...orderBookerUsers].sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '')));

      setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
      setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch initial data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleRoleChange = (value: UserRole) => {
    setFormData(prev => ({
      ...prev,
      role: value,
      assignedStoreId: value === 'order booker' ? prev.assignedStoreId : null,
      assignedAreaIds: value === 'order booker' ? prev.assignedAreaIds : [],
    }));
  };

  const handleStoreSelectChange = (value: string | null) => {
    setFormData(prev => ({ ...prev, assignedStoreId: value === NO_STORE_VALUE ? null : value }));
  };

  const handleAreaChange = (areaId: string) => {
    setFormData(prev => {
      const newAreaIds = prev.assignedAreaIds?.includes(areaId)
        ? prev.assignedAreaIds.filter(id => id !== areaId)
        : [...(prev.assignedAreaIds || []), areaId];
      return { ...prev, assignedAreaIds: newAreaIds };
    });
  };

  const handleSubmit = async () => {
    if (!formData.displayName || !formData.email || !formData.role) {
      toast({ title: "Validation Error", description: "Name, email, and role are required.", variant: "destructive" });
      return;
    }
    if (!editingUser && (!formData.password || formData.password.length < 6)) {
      toast({ title: "Validation Error", description: "A password of at least 6 characters is required for new users.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    
    if (editingUser) { // UPDATE EXISTING USER
      let userProfileData: Partial<UserProfile> = {
        displayName: formData.displayName,
        email: formData.email,
        role: formData.role,
      };
  
      if (formData.role === 'order booker') {
        const selectedStore = stores.find(s => s.id === formData.assignedStoreId);
        const selectedAreas = areas.filter(a => formData.assignedAreaIds?.includes(a.id));
        userProfileData = {
          ...userProfileData,
          assignedStoreId: formData.assignedStoreId || null,
          assignedStoreName: selectedStore?.name || '',
          assignedAreaIds: formData.assignedAreaIds || [],
          assignedAreaNames: selectedAreas.map(a => a.name),
        };
      } else {
          userProfileData = { ...userProfileData, assignedStoreId: null, assignedStoreName: '', assignedAreaIds: [], assignedAreaNames: [] }
      }
      try {
          const userDocRef = doc(db, "users", editingUser.uid);
          await updateDoc(userDocRef, userProfileData);
          toast({ title: "Success", description: "User profile updated successfully." });
          fetchData(); 
          setIsDialogOpen(false);
      } catch (error: any) {
        console.error("Error saving user profile to Firestore:", error);
        toast({ title: "Firestore Error", description: `Could not save user profile: ${error.message}.`, variant: "destructive" });
      }

    } else { // CREATE NEW USER
        try {
            const selectedStore = stores.find(s => s.id === formData.assignedStoreId);
            const selectedAreas = areas.filter(a => formData.assignedAreaIds?.includes(a.id));

            await createUser({
                email: formData.email,
                password: formData.password,
                displayName: formData.displayName,
                role: formData.role,
                assignedStoreId: formData.assignedStoreId,
                assignedStoreName: selectedStore?.name,
                assignedAreaIds: formData.assignedAreaIds,
                assignedAreaNames: selectedAreas.map(a => a.name)
            });

            setIsDialogOpen(false);
            fetchData();
        } catch (error) {
           // Error toast is handled in createUser function
        }
    }
    setIsSubmitting(false);
  };
  
  const handleAddNew = () => {
    setEditingUser(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  }

  const handleEdit = (user: UserProfile) => {
    setEditingUser(user);
    setFormData({
      displayName: user.displayName || "",
      email: user.email || "",
      password: "", // Don't show password for editing
      role: user.role || 'order booker',
      assignedStoreId: user.assignedStoreId || null,
      assignedAreaIds: user.assignedAreaIds || []
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (userId: string) => {
    if (!confirm("Are you sure you want to delete this user's profile? This does NOT delete their auth account and can cause issues. It's better to disable accounts.")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "users", userId));
      toast({ title: "Success", description: "User profile deleted from Firestore." });
      fetchData();
    } catch (error) {
      console.error("Error deleting user profile:", error);
      toast({ title: "Error", description: "Could not delete user profile.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading users...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Users2 className="mr-2 h-6 w-6 text-primary" /> User Management</CardTitle>
          <CardDescription>Add, edit roles, and manage assignments for all users.</CardDescription>
        </div>
        <Button onClick={handleAddNew} className="bg-accent hover:bg-accent/90">
            <UserPlus className="mr-2 h-5 w-5" /> Add New User
        </Button>
      </CardHeader>
      <CardContent>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><UserCog className="mr-2 h-6 w-6 text-primary"/>{editingUser ? 'Edit User Profile' : 'Add New User'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
              <div>
                <Label htmlFor="displayName">User's Name</Label>
                <Input id="displayName" name="displayName" value={formData.displayName} onChange={handleInputChange} placeholder="e.g., John Doe" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" value={formData.email} onChange={handleInputChange} placeholder="e.g., contact@johndoe.com" disabled={!!editingUser} />
                 {editingUser && <p className="text-xs text-muted-foreground mt-1">Email cannot be changed for existing profiles.</p>}
              </div>
              {!editingUser && (
                <div>
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" name="password" type="password" value={formData.password} onChange={handleInputChange} placeholder="Min. 6 characters" />
                </div>
              )}
              <div>
                <Label htmlFor="role">Role</Label>
                <Select value={formData.role} onValueChange={(value: UserRole) => handleRoleChange(value)}>
                  <SelectTrigger id="role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="order booker"><Briefcase className="inline-block mr-2 h-4 w-4" />Order Booker</SelectItem>
                    <SelectItem value="admin"><ShieldCheck className="inline-block mr-2 h-4 w-4" />Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {formData.role === 'order booker' && (
                <>
                  <div>
                    <Label htmlFor="assignedStoreId">Assign Store (for Order Bookers)</Label>
                    <Select value={formData.assignedStoreId || NO_STORE_VALUE} onValueChange={handleStoreSelectChange}>
                      <SelectTrigger id="assignedStoreId"><SelectValue placeholder="Select a store" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_STORE_VALUE}>None</SelectItem>
                        {stores.map(store => (<SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Assign Areas (for Order Bookers)</Label>
                    <div className="grid grid-cols-2 gap-2 mt-1 max-h-32 overflow-y-auto p-1 border rounded-md">
                        {areas.map(area => (
                            <div key={area.id} className="flex items-center space-x-2 p-2 border rounded-md">
                                <input type="checkbox" id={`area-${area.id}`} value={area.id} checked={formData.assignedAreaIds?.includes(area.id)} onChange={() => handleAreaChange(area.id)} className="form-checkbox h-4 w-4 text-primary border-gray-300 rounded focus:ring-primary"/>
                                <Label htmlFor={`area-${area.id}`} className="text-sm font-normal">{area.name}</Label>
                            </div>
                        ))}
                    </div>
                  </div>
                </>
              )}
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingUser ? 'Save Changes' : 'Create User')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        
        {users.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground"><Search size={48} className="mx-auto mb-2" /><p>No users found.</p></div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Assigned Store</TableHead>
                <TableHead>Assigned Areas</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.uid}>
                  <TableCell className="font-medium">{user.displayName}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell className="capitalize">{user.role}</TableCell>
                  <TableCell>{user.assignedStoreName || 'N/A'}</TableCell>
                  <TableCell>{user.assignedAreaNames?.join(', ') || 'N/A'}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(user)} aria-label="Edit user" disabled={isSubmitting}><Edit3 className="h-4 w-4" /></Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(user.uid)} aria-label="Delete user" disabled={isSubmitting}><Trash2 className="h-4 w-4" /></Button>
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
