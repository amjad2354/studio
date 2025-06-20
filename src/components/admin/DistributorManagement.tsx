
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Users2, UserPlus, Search, KeyRound, Loader2, ShieldCheck, Briefcase } from 'lucide-react';
import type { UserProfile, Store, Area, UserRole } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const initialFormData: Omit<UserProfile, 'uid' | 'assignedStoreName' | 'assignedAreaNames' | 'photoURL'> & { password?: string} = {
    displayName: "",
    email: "",
    password: "",
    role: 'distributor', // Default role
    assignedStoreId: null,
    assignedAreaIds: []
};

const NO_STORE_VALUE = "---no-store-assigned---";

export default function DistributorManagement() {
  const [distributors, setDistributors] = useState<UserProfile[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        // Fetch users with role 'distributor' for the main list
        const distQuery = query(collection(db, "users"), where("role", "==", "distributor"));
        const distributorsSnapshot = await getDocs(distQuery);
        setDistributors(distributorsSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));

        const storesSnapshot = await getDocs(collection(db, "stores"));
        setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));

        const areasSnapshot = await getDocs(collection(db, "areas"));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch initial data.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleRoleChange = (value: UserRole) => {
    setFormData(prev => ({
      ...prev,
      role: value,
      // Reset store/area assignments if role is not distributor
      assignedStoreId: value === 'distributor' ? prev.assignedStoreId : null,
      assignedAreaIds: value === 'distributor' ? prev.assignedAreaIds : [],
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
    if (!editingUser && !formData.password) {
        toast({ title: "Validation Error", description: "Password is required for new users.", variant: "destructive" });
        return;
    }
    if (formData.password && formData.password.length < 6) {
        toast({ title: "Validation Error", description: "Password must be at least 6 characters long.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    
    let userProfileData: Omit<UserProfile, 'uid' | 'photoURL'> & { password?: string } = {
      displayName: formData.displayName,
      email: formData.email,
      role: formData.role,
      password: formData.password,
      assignedStoreId: null,
      assignedStoreName: '',
      assignedAreaIds: [],
      assignedAreaNames: [],
    };

    if (formData.role === 'distributor') {
      const selectedStore = stores.find(s => s.id === formData.assignedStoreId);
      const selectedAreas = areas.filter(a => formData.assignedAreaIds?.includes(a.id));
      userProfileData = {
        ...userProfileData,
        assignedStoreId: formData.assignedStoreId || null,
        assignedStoreName: selectedStore?.name || '',
        assignedAreaIds: formData.assignedAreaIds || [],
        assignedAreaNames: selectedAreas.map(a => a.name),
      };
    }


    try {
      if (editingUser) {
        const { password, ...updateData } = userProfileData;
        const finalUpdateData = formData.password ? userProfileData : updateData;

        const userDocRef = doc(db, "users", editingUser.uid);
        await updateDoc(userDocRef, finalUpdateData);
        
        // Update local state only if the edited user is a distributor and remains a distributor
        // Or if a user becomes a distributor
        setDistributors(prev => {
            if (finalUpdateData.role === 'distributor') {
                const existing = prev.find(d => d.uid === editingUser.uid);
                if (existing) {
                    return prev.map(d => d.uid === editingUser.uid ? { ...d, ...finalUpdateData, uid: editingUser.uid } : d);
                } else { // Was not a distributor, now is
                    return [...prev, { ...finalUpdateData, uid: editingUser.uid }];
                }
            } else { // Is no longer a distributor
                return prev.filter(d => d.uid !== editingUser.uid);
            }
        });
        toast({ title: "Success", description: "User profile updated successfully." });

      } else { // Adding new user
        const q = query(collection(db, "users"), where("email", "==", formData.email));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `User with email "${formData.email}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        // Note: This adds user to Firestore, but actual Firebase Auth user creation is separate (handled by SignUpPage or backend function)
        const docRef = await addDoc(collection(db, "users"), userProfileData);
        if (userProfileData.role === 'distributor') {
            setDistributors(prev => [...prev, { ...userProfileData, uid: docRef.id }]);
        }
        toast({ title: "Success", description: "User profile added to Firestore. Auth user creation is separate." });
      }
      setFormData(initialFormData);
      setEditingUser(null);
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving user profile:", error);
      toast({ title: "Error", description: `Could not save user profile: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (user: UserProfile) => {
    setEditingUser(user);
    setFormData({
      displayName: user.displayName || "",
      email: user.email || "",
      password: "", // Don't prefill password
      role: user.role || 'distributor',
      assignedStoreId: user.assignedStoreId || null,
      assignedAreaIds: user.assignedAreaIds || []
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (userId: string) => {
    if (!confirm("Are you sure you want to delete this user's profile from Firestore? This does not delete their auth account.")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "users", userId));
      setDistributors(distributors.filter(d => d.uid !== userId));
      toast({ title: "Success", description: "User profile deleted from Firestore." });
    } catch (error) {
      console.error("Error deleting user profile:", error);
      toast({ title: "Error", description: "Could not delete user profile.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingUser(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading distributors...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Users2 className="mr-2 h-6 w-6 text-primary" /> Distributor Management</CardTitle>
          <CardDescription>Manage distributor accounts, assignments, and details. Non-distributor users can be created but won't show in this list.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New User Profile
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><UserPlus className="mr-2 h-6 w-6 text-primary"/>{editingUser ? 'Edit User Profile' : 'Add New User Profile'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">User's Name</Label>
                <Input id="name" name="displayName" value={formData.displayName} onChange={handleInputChange} placeholder="e.g., John Doe" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" value={formData.email} onChange={handleInputChange} placeholder="e.g., contact@johndoe.com" />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <KeyRound className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder={editingUser ? "Leave blank to keep current password" : "Min. 6 characters"}
                    className="pl-8"
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {editingUser ? "Password for Firestore record. Auth password change is separate." : "Password for Firestore record. Min. 6 characters."}
                </p>
              </div>
              <div>
                <Label htmlFor="role">Role</Label>
                <Select value={formData.role || 'distributor'} onValueChange={(value: UserRole) => handleRoleChange(value)}>
                  <SelectTrigger id="role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="distributor"><Briefcase className="inline-block mr-2 h-4 w-4" />Distributor</SelectItem>
                    <SelectItem value="admin"><ShieldCheck className="inline-block mr-2 h-4 w-4" />Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {formData.role === 'distributor' && (
                <>
                  <div>
                    <Label htmlFor="assignedStoreId">Assign Store (for Distributors)</Label>
                    <Select
                        value={formData.assignedStoreId || NO_STORE_VALUE}
                        onValueChange={handleStoreSelectChange}
                    >
                      <SelectTrigger id="assignedStoreId">
                        <SelectValue placeholder="Select a store" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_STORE_VALUE}>None</SelectItem>
                        {stores.map(store => (
                            <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Assign Areas (for Distributors)</Label>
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
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingUser ? 'Saving...' : 'Adding...')}
                {isSubmitting ? '' : (editingUser ? 'Save Changes' : 'Add User Profile')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {distributors.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No distributors found. Add a new user with the 'distributor' role to see them here.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Assigned Store</TableHead>
                <TableHead>Assigned Areas</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {distributors.map((user) => (
                <TableRow key={user.uid}>
                  <TableCell className="font-medium">{user.displayName}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{user.assignedStoreName || 'N/A'}</TableCell>
                  <TableCell>{user.assignedAreaNames?.join(', ') || 'N/A'}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(user)} aria-label="Edit user" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(user.uid)} aria-label="Delete user" disabled={isSubmitting}>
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
