
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { CheckCircle, XCircle, UserCheck, Search, Loader2, ShieldCheck, Briefcase, KeyRound, Landmark } from 'lucide-react';
import type { PendingSignup, UserRole, Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, getDocs, doc, deleteDoc, query, orderBy, where, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth'; // For calling signUp

const approvalFormSchema = {
  assignedStoreId: "", // Only for order bookers
  temporaryPassword: "",
};

export default function PendingApprovals() {
  const [pendingSignups, setPendingSignups] = useState<PendingSignup[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [selectedSignup, setSelectedSignup] = useState<PendingSignup | null>(null);
  const { toast } = useToast();
  const authContext = useAuth(); // Get auth context for signUp

  const [approvalFormData, setApprovalFormData] = useState(approvalFormSchema);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const pendingQuery = query(collection(db, "pendingSignups"), where("status", "==", "pending"), orderBy("requestedAt", "desc"));
        const pendingSnapshot = await getDocs(pendingQuery);
        const pendingList = pendingSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PendingSignup));
        setPendingSignups(pendingList);

        const storesSnapshot = await getDocs(collection(db, "stores"));
        setStores(storesSnapshot.docs.map(s => ({ id: s.id, ...s.data() } as Store)));

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch pending signups or stores.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  const handleReview = (signup: PendingSignup) => {
    setSelectedSignup(signup);
    setApprovalFormData({
      assignedStoreId: signup.role === 'order booker' && stores.length > 0 ? stores[0].id : "", // Default for order booker
      temporaryPassword: ""
    });
    setIsReviewDialogOpen(true);
  };

  const handleApprovalFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setApprovalFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleStoreSelectChange = (value: string) => {
    setApprovalFormData(prev => ({ ...prev, assignedStoreId: value }));
  };

  const handleApprove = async () => {
    if (!selectedSignup) return;
    if (selectedSignup.role === 'order booker' && !approvalFormData.assignedStoreId) {
      toast({ title: "Validation Error", description: "Please assign a store for the order booker.", variant: "destructive" });
      return;
    }
    if (!approvalFormData.temporaryPassword || approvalFormData.temporaryPassword.length < 6) {
      toast({ title: "Validation Error", description: "Temporary password must be at least 6 characters.", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    try {
      const selectedStore = stores.find(s => s.id === approvalFormData.assignedStoreId);
      
      // First, update the status of the request to 'approved'. This happens while the admin is still logged in.
      const pendingDocRef = doc(db, "pendingSignups", selectedSignup.id);
      await updateDoc(pendingDocRef, { status: 'approved' });
      
      // Then, use the signUp function from AuthProvider to create the auth user and their firestore doc.
      // This will cause the admin to be logged out and the new user logged in.
      await authContext.signUp(
        selectedSignup.email,
        approvalFormData.temporaryPassword,
        selectedSignup.displayName,
        selectedSignup.role,
        selectedSignup.role === 'order booker' ? approvalFormData.assignedStoreId : null,
        selectedSignup.role === 'order booker' ? selectedStore?.name : undefined
      );
      
      // The pending request is now 'approved' and will no longer be fetched by the query.
      // We optimistically remove it from the local state to update the UI immediately.
      setPendingSignups(prev => prev.filter(s => s.id !== selectedSignup.id));
      
      toast({ 
        title: "User Approved & Created", 
        description: `${selectedSignup.displayName}'s account has been created. IMPORTANT: You (admin) are now logged in as this new user. Please sign out and log back in with your admin credentials. Inform the user of their temporary password: ${approvalFormData.temporaryPassword}`,
        duration: 15000, // Longer duration for important message
        variant: "default",
      });

      setIsReviewDialogOpen(false);
      setSelectedSignup(null);

    } catch (error: any) {
      console.error("Error approving user:", error);
      // Revert status on failure if possible, though the user might have been created.
      const pendingDocRef = doc(db, "pendingSignups", selectedSignup.id);
      await updateDoc(pendingDocRef, { status: 'pending' }).catch(revertError => console.error("Failed to revert status:", revertError));
      
      if (error.message.includes("auth/email-already-in-use")) {
          toast({ title: "Approval Failed", description: "This email is already registered as an active user. You may need to delete the pending request if the user already exists.", variant: "destructive", duration: 7000 });
      } else {
          toast({ title: "Error", description: `Could not approve user: ${error.message}`, variant: "destructive" });
      }
    }
    setIsProcessing(false);
  };

  const handleReject = async (signup: PendingSignup) => {
    if (!confirm("Are you sure you want to reject this sign-up request?")) return;
    setIsProcessing(true);
    try {
      // Rejection can either delete the document or update status to 'rejected'.
      // Deleting is cleaner if you don't need a rejection history.
      await deleteDoc(doc(db, "pendingSignups", signup.id));
      setPendingSignups(prev => prev.filter(s => s.id !== signup.id));
      toast({ title: "Request Rejected", description: "Sign-up request has been rejected and removed." });
    } catch (error) {
      console.error("Error rejecting request:", error);
      toast({ title: "Error", description: "Could not reject request.", variant: "destructive" });
    }
    setIsProcessing(false);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading pending approvals...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><UserCheck className="mr-2 h-6 w-6 text-primary" /> Pending Sign-Up Approvals</CardTitle>
        <CardDescription>Review and approve or reject new user sign-up requests.</CardDescription>
      </CardHeader>
      <CardContent>
        {pendingSignups.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No pending sign-up requests.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Display Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Requested Role</TableHead>
                <TableHead>Requested At</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pendingSignups.map((signup) => (
                <TableRow key={signup.id}>
                  <TableCell className="font-medium">{signup.displayName}</TableCell>
                  <TableCell>{signup.email}</TableCell>
                  <TableCell className="capitalize">
                    {signup.role === 'admin' ? <ShieldCheck className="inline-block mr-1 h-4 w-4 text-primary" /> : <Briefcase className="inline-block mr-1 h-4 w-4 text-primary" />}
                    {signup.role}
                  </TableCell>
                  <TableCell>{new Date(signup.requestedAt).toLocaleString()}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => handleReview(signup)} disabled={isProcessing}>
                      Review
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => handleReject(signup)} disabled={isProcessing}>
                      <XCircle className="mr-1 h-4 w-4" /> Reject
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

    {selectedSignup && (
      <Dialog open={isReviewDialogOpen} onOpenChange={setIsReviewDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center">Review Sign-Up: {selectedSignup.displayName}</DialogTitle>
            <CardDescription>Email: {selectedSignup.email} | Role: {selectedSignup.role}</CardDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {selectedSignup.role === 'order booker' && (
              <div>
                <Label htmlFor="assignedStoreId">Assign Store</Label>
                <Select 
                    value={approvalFormData.assignedStoreId} 
                    onValueChange={handleStoreSelectChange}
                    disabled={stores.length === 0}
                >
                  <SelectTrigger id="assignedStoreId">
                    <SelectValue placeholder={stores.length > 0 ? "Select a store" : "No stores available"} />
                  </SelectTrigger>
                  <SelectContent>
                    {stores.map(store => (
                        <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {stores.length === 0 && <p className="text-sm text-destructive mt-1">No stores available. Please add a store first.</p>}
              </div>
            )}
            <div>
                <Label htmlFor="temporaryPassword">Set Temporary Password</Label>
                <div className="relative">
                    <KeyRound className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input 
                        id="temporaryPassword" 
                        name="temporaryPassword" 
                        type="password" 
                        value={approvalFormData.temporaryPassword} 
                        onChange={handleApprovalFormChange} 
                        placeholder="Min. 6 characters"
                        className="pl-8" 
                    />
                </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isProcessing}>Cancel</Button>
            </DialogClose>
            <Button onClick={handleApprove} disabled={isProcessing || (selectedSignup.role === 'order booker' && !approvalFormData.assignedStoreId && stores.length > 0) || !approvalFormData.temporaryPassword} className="bg-accent hover:bg-accent/90">
              {isProcessing ? <Loader2 className="animate-spin mr-2" /> : <CheckCircle className="mr-2 h-5 w-5" />}
              {isProcessing ? 'Processing...' : 'Approve User'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}
