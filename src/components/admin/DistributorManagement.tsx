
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
    // password: "", // Password field removed for adding new users, as Auth user creation is separate.
    role: 'order booker', // Default role
    assignedStoreId: null,
    assignedAreaIds: []
};

const NO_STORE_VALUE = "---no-store-assigned---";

export default function OrderBookerManagement() {
  const [orderBookers, setOrderBookers] = useState<UserProfile[]>([]);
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
        const orderBookersQuery = query(collection(db, "users"), where("role", "==", "order booker"));
        const orderBookersSnapshot = await getDocs(orderBookersQuery);
        setOrderBookers(orderBookersSnapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));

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
    // Password validation only if editing and password is provided
    if (editingUser && formData.password && formData.password.length < 6) {
        toast({ title: "Validation Error", description: "Password must be at least 6 characters long if you choose to set it.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    
    let userProfileData: Omit<UserProfile, 'uid' | 'photoURL'> & { password?: string } = {
      displayName: formData.displayName,
      email: formData.email,
      role: formData.role,
      assignedStoreId: null,
      assignedStoreName: '',
      assignedAreaIds: [],
      assignedAreaNames: [],
    };
    // Only include password in data if editing and it's provided
    if (editingUser && formData.password) {
        userProfileData.password = formData.password;
    }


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
    }


    try {
      if (editingUser) {
        // For editing, password in formData is for the Firestore document's 'password' field (if used for anything)
        // It does NOT change the Firebase Auth password.
        const updateData = { ...userProfileData };
        if (!formData.password) { // If password field is empty during edit, don't include it in the update
            delete updateData.password;
        }

        const userDocRef = doc(db, "users", editingUser.uid);
        await updateDoc(userDocRef, updateData);
        
        setOrderBookers(prev => {
            if (updateData.role === 'order booker') {
                const existing = prev.find(d => d.uid === editingUser.uid);
                if (existing) {
                    return prev.map(d => d.uid === editingUser.uid ? { ...d, ...updateData, uid: editingUser.uid } : d);
                } else { 
                    return [...prev, { ...updateData, uid: editingUser.uid } as UserProfile];
                }
            } else { 
                return prev.filter(d => d.uid !== editingUser.uid);
            }
        });
        toast({ title: "Success", description: "User profile updated successfully." });

      } else { // Adding new user profile (Firestore record only)
        const q = query(collection(db, "users"), where("email", "==", formData.email));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `A user profile with email "${formData.email}" already exists in Firestore.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        // This adds a Firestore document. It does NOT create a Firebase Auth user.
        // The password field from initialFormData is not used here for 'add new' case.
        const { password, ...profileDataForAdd } = userProfileData; // Explicitly remove password for addDoc
        
        const docRef = await addDoc(collection(db, "users"), profileDataForAdd);
        if (profileDataForAdd.role === 'order booker') {
            setOrderBookers(prev => [...prev, { ...profileDataForAdd, uid: docRef.id } as UserProfile]);
        }
        toast({ 
            title: "Firestore Profile Record Added", 
            description: `Profile for ${profileDataForAdd.email} added to Firestore. The user must still sign up via the main application page to create their login account.`,
            duration: 7000,
        });
      }
      setFormData(initialFormData);
      setEditingUser(null);
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving user profile to Firestore:", error);
      toast({ title: "Firestore Error", description: `Could not save user profile: ${error.message}. This might be due to security rules.`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (user: UserProfile) => {
    setEditingUser(user);
    setFormData({
      displayName: user.displayName || "",
      email: user.email || "",
      password: "", // Don't prefill password, it's for the Firestore doc field if used.
      role: user.role || 'order booker',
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
      setOrderBookers(orderBookers.filter(d => d.uid !== userId));
      toast({ title: "Success", description: "User profile deleted from Firestore." });
    } catch (error) {
      console.error("Error deleting user profile:", error);
      toast({ title: "Error", description: "Could not delete user profile.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingUser(null);
    setFormData(initialFormData); // This already omits password
    setIsDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading order bookers...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Users2 className="mr-2 h-6 w-6 text-primary" /> Order Booker Management</CardTitle>
          <CardDescription>Manage order booker profiles in Firestore. Users create their own login accounts via the sign-up page.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New User Profile
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><UserPlus className="mr-2 h-6 w-6 text-primary"/>{editingUser ? 'Edit User Profile' : 'Add New User Profile (Firestore Record)'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="displayName">User's Name</Label>
                <Input id="displayName" name="displayName" value={formData.displayName} onChange={handleInputChange} placeholder="e.g., John Doe" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" value={formData.email} onChange={handleInputChange} placeholder="e.g., contact@johndoe.com" disabled={!!editingUser} />
                 {editingUser && <p className="text-xs text-muted-foreground mt-1">Email cannot be changed for existing profiles.</p>}
              </div>
              {editingUser && (
                <div>
                  <Label htmlFor="password">Password Field (Firestore Profile)</Label>
                  <div className="relative">
                    <KeyRound className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      value={formData.password || ""}
                      onChange={handleInputChange}
                      placeholder="Leave blank if no change to this field"
                      className="pl-8"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    This field in Firestore is separate from the user's actual login password.
                  </p>
                </div>
              )}
              <div>
                <Label htmlFor="role">Role</Label>
                <Select value={formData.role || 'order booker'} onValueChange={(value: UserRole) => handleRoleChange(value)}>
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
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingUser ? 'Saving Profile...' : 'Add Profile Record...')}
                {isSubmitting ? '' : (editingUser ? 'Save Changes' : 'Add Profile Record to Firestore')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {orderBookers.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No order bookers found. Users sign up with the 'order booker' role to appear here.</p>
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
              {orderBookers.map((user) => (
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

    
