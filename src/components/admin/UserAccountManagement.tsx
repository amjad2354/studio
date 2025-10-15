

"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Loader2, Edit3, Trash2, Search, Landmark, User, Users, Briefcase } from 'lucide-react';
import type { UserProfile, Store, UserRole } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { collection, query, where, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { toTitleCase } from '@/lib/utils';

interface UserAccountManagementProps {
  setActiveView: (view: string, data: any) => void;
}


export default function UserAccountManagement({ setActiveView }: UserAccountManagementProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('tso');
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<UserProfile | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [editFormData, setEditFormData] = useState({ displayName: '', assignedStoreIds: [] as string[] });

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const usersQuery = query(collection(db, "users"), where("role", "in", ["tso", "wm", "admin"]));
      const storesQuery = collection(db, "stores");

      const [usersSnapshot, storesSnapshot] = await Promise.all([
        getDocs(usersQuery),
        getDocs(storesQuery),
      ]);

      const fetchedUsers = usersSnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile));
      setUsers(fetchedUsers);
      
      const fetchedStores = storesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
      setStores(fetchedStores);

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch user or store data.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleEditClick = (user: UserProfile) => {
    setUserToEdit(user);
    setEditFormData({
        displayName: user.displayName || '',
        assignedStoreIds: user.assignedStoreIds || [],
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdateUser = async () => {
    if (!userToEdit || !editFormData.displayName || editFormData.assignedStoreIds.length === 0) {
        toast({ title: "Validation Error", description: "Name and at least one assigned store are required.", variant: "destructive" });
        return;
    }
    setIsSubmitting(true);
    const userRef = doc(db, 'users', userToEdit.uid);
    const selectedStores = stores.filter(s => editFormData.assignedStoreIds.includes(s.id));
    const dataToUpdate = {
        displayName: toTitleCase(editFormData.displayName),
        assignedStoreIds: editFormData.assignedStoreIds,
        assignedStoreNames: selectedStores.map(s => s.name),
    };
    updateDoc(userRef, dataToUpdate)
        .then(() => {
            toast({ title: "Success", description: "User details updated." });
            fetchData();
            setIsEditDialogOpen(false);
            setUserToEdit(null);
        })
        .catch(async (serverError) => {
            errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: userRef.path, operation: 'update', requestResourceData: dataToUpdate
            }));
        })
        .finally(() => setIsSubmitting(false));
  };

  const handleDeleteClick = (user: UserProfile) => {
      setUserToDelete(user);
      setIsDeleteDialogOpen(true);
  };
  
  const handleOpenDashboard = (user: UserProfile) => {
      setActiveView('dashboard', { impersonateUser: user });
  }

  const handleDeleteUser = async () => {
      if (!userToDelete) return;
      setIsSubmitting(true);
      const userRef = doc(db, "users", userToDelete.uid);
      deleteDoc(userRef)
        .then(() => {
            toast({ title: "Success", description: `${userToDelete.displayName} has been removed from the user list.` });
            fetchData();
            setIsDeleteDialogOpen(false);
            setUserToDelete(null);
        })
        .catch(async (serverError) => {
            errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: userRef.path, operation: 'delete'
            }));
        })
        .finally(() => setIsSubmitting(false));
  };

  const filteredUsers = users.filter(user =>
    (roleFilter === 'all' || user.role === roleFilter) &&
    ((user.displayName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (user.email || '').toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading user accounts...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <Users className="mr-2 h-6 w-6 text-primary" /> User Account Management
        </CardTitle>
        <CardDescription>View and manage all users in the system.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col md:flex-row gap-4 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={roleFilter} onValueChange={(value) => setRoleFilter(value as any)}>
            <SelectTrigger className="w-full md:w-[200px]">
              <Briefcase className="mr-2 h-4 w-4 text-muted-foreground"/>
              <SelectValue placeholder="Filter by role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="tso">KPOs</SelectItem>
              <SelectItem value="wm">Warehouse Managers</SelectItem>
              <SelectItem value="admin">Admins</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {filteredUsers.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No users found for the selected filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Assigned Store</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user) => (
                  <TableRow key={user.uid}>
                    <TableCell className="font-medium">{user.displayName}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell className="capitalize">{user.role === 'tso' ? 'KPO' : user.role}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-muted-foreground" />
                        {user.assignedStoreNames?.join(', ') || 'N/A'}
                      </div>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button variant="outline" size="sm" onClick={() => handleOpenDashboard(user)}>Open Dashboard</Button>
                      <Button variant="outline" size="icon" onClick={() => handleEditClick(user)} disabled={isSubmitting}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="icon" onClick={() => handleDeleteClick(user)} disabled={isSubmitting}>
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
    
    <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit User: {userToEdit?.displayName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <Label htmlFor="displayName">Display Name</Label>
            <Input 
              id="displayName" 
              value={editFormData.displayName}
              onChange={(e) => setEditFormData(prev => ({ ...prev, displayName: e.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="assignedStoreId">Assign Store</Label>
            <Select
              value={editFormData.assignedStoreIds[0]}
              onValueChange={(value) => setEditFormData(prev => ({ ...prev, assignedStoreIds: [value] }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a store" />
              </SelectTrigger>
              <SelectContent>
                {stores.map(store => (
                  <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isSubmitting}>Cancel</Button>
          </DialogClose>
          <Button onClick={handleUpdateUser} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    
    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action will remove <strong>{userToDelete?.displayName}</strong> from the system. This action only removes their access and data within this app.
            <br/><br/>
            <strong className="text-destructive">IMPORTANT:</strong> This does NOT delete their login account. You must manually delete the user from the Firebase Authentication console to fully revoke their access.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteUser} className={cn("bg-destructive hover:bg-destructive/90")} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : "Yes, Remove User Data"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
