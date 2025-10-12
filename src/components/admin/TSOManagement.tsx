

"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button, buttonVariants } from '@/components/ui/button';
import { BookUser, Loader2, Edit3, Trash2, Search, Landmark } from 'lucide-react';
import type { UserProfile, Store } from '@/types';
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

export default function TSOManagement() {
  const [tsos, setTsos] = useState<UserProfile[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<UserProfile | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [editFormData, setEditFormData] = useState({ displayName: '', assignedStoreId: '' });

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const usersQuery = query(collection(db, "users"), where("role", "==", "tso"));
      const storesQuery = collection(db, "stores");

      const [usersSnapshot, storesSnapshot] = await Promise.all([
        getDocs(usersQuery),
        getDocs(storesQuery),
      ]);

      const fetchedUsers = usersSnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile));
      setTsos(fetchedUsers);
      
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

  const handleEditClick = (tso: UserProfile) => {
    setUserToEdit(tso);
    setEditFormData({
        displayName: tso.displayName || '',
        assignedStoreId: tso.assignedStoreId || '',
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdateUser = async () => {
    if (!userToEdit || !editFormData.displayName || !editFormData.assignedStoreId) {
        toast({ title: "Validation Error", description: "Name and assigned store are required.", variant: "destructive" });
        return;
    }
    setIsSubmitting(true);
    const userRef = doc(db, 'users', userToEdit.uid);
    const selectedStore = stores.find(s => s.id === editFormData.assignedStoreId);
    const dataToUpdate = {
        displayName: editFormData.displayName,
        assignedStoreId: editFormData.assignedStoreId,
        assignedStoreName: selectedStore?.name || '',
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

  const handleDeleteClick = (tso: UserProfile) => {
      setUserToDelete(tso);
      setIsDeleteDialogOpen(true);
  };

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

  const filteredTsos = tsos.filter(tso =>
    (tso.displayName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (tso.email || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading TSOs...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <BookUser className="mr-2 h-6 w-6 text-primary" /> TSO Management
        </CardTitle>
        <CardDescription>View and manage all Territory Sales Officers (TSOs) in the system.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 w-full md:w-1/3"
            />
          </div>
        </div>
        {filteredTsos.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No TSOs found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Assigned Store</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTsos.map((tso) => (
                  <TableRow key={tso.uid}>
                    <TableCell className="font-medium">{tso.displayName}</TableCell>
                    <TableCell>{tso.email}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-muted-foreground" />
                        {tso.assignedStoreName || 'N/A'}
                      </div>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button size="icon" onClick={() => handleEditClick(tso)} disabled={isSubmitting}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="icon" onClick={() => handleDeleteClick(tso)} disabled={isSubmitting}>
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
          <DialogTitle>Edit TSO: {userToEdit?.displayName}</DialogTitle>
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
              value={editFormData.assignedStoreId}
              onValueChange={(value) => setEditFormData(prev => ({ ...prev, assignedStoreId: value }))}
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
          <AlertDialogAction onClick={handleDeleteUser} className={cn(buttonVariants({ variant: "destructive" }))} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : "Yes, Remove User Data"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
