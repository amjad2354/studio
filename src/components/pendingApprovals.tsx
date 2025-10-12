

"use client";
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { CheckCircle, XCircle, UserCheck, Loader2, KeyRound, Landmark } from 'lucide-react';
import type { PendingSignup, Store } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { doc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

interface PendingApprovalsProps {
  pendingSignups: PendingSignup[];
  stores: Store[];
  onAction: () => void;
}

export default function PendingApprovals({ pendingSignups, stores, onAction }: PendingApprovalsProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [selectedSignup, setSelectedSignup] = useState<PendingSignup | null>(null);
  const { toast } = useToast();
  const authContext = useAuth();
  
  const [approvalFormData, setApprovalFormData] = useState({
    assignedStoreId: "",
    temporaryPassword: "",
  });

  const handleReview = (signup: PendingSignup) => {
    setSelectedSignup(signup);
    setApprovalFormData({
      assignedStoreId: stores.length > 0 ? stores[0].id : "",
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
    if ((selectedSignup.role === 'tso' || selectedSignup.role === 'admin') && !approvalFormData.assignedStoreId) {
      toast({ title: "Validation Error", description: "Please assign a store.", variant: "destructive" });
      return;
    }
    if (!approvalFormData.temporaryPassword || approvalFormData.temporaryPassword.length < 6) {
      toast({ title: "Validation Error", description: "Temporary password must be at least 6 characters.", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    
    const selectedStore = stores.find(s => s.id === approvalFormData.assignedStoreId);
    
    const success = await authContext.approveUser(
      selectedSignup.email,
      approvalFormData.temporaryPassword,
      selectedSignup.displayName,
      selectedSignup.role,
      selectedSignup.id,
      (selectedSignup.role === 'tso' || selectedSignup.role === 'admin') ? approvalFormData.assignedStoreId : null,
      (selectedSignup.role === 'tso' || selectedSignup.role === 'admin') ? selectedStore?.name : undefined
    );
      
    if (success) {
      setIsReviewDialogOpen(false);
      setSelectedSignup(null);
      onAction();
    }

    setIsProcessing(false);
  };

  const handleReject = async (signup: PendingSignup) => {
    if (!confirm(`Are you sure you want to reject this sign-up request for ${signup.displayName}?`)) return;
    setIsProcessing(true);
    const docRef = doc(db, "pendingSignups", signup.id);
    deleteDoc(docRef)
        .then(() => {
            toast({ title: "Request Rejected", description: `Sign-up request for ${signup.displayName} has been rejected and removed.` });
            onAction();
        })
        .catch((serverError) => {
            errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: docRef.path, operation: 'delete'
            }));
        })
        .finally(() => setIsProcessing(false));
  };

  return (
    <>
    <div className="space-y-4 mb-6">
      {pendingSignups.map((signup) => (
        <Alert key={signup.id} className="border-primary">
          <UserCheck className="h-4 w-4" />
          <AlertTitle>New Sign-Up Request</AlertTitle>
          <AlertDescription className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <p><strong>{signup.displayName}</strong> ({signup.email}) has requested to join as a <strong className="capitalize">{signup.role === 'tso' ? 'TSO' : signup.role}</strong>.</p>
              <p className="text-xs text-muted-foreground mt-1">Requested on: {new Date(signup.requestedAt).toLocaleString()}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button size="sm" onClick={() => handleReview(signup)} disabled={isProcessing} className="bg-accent hover:bg-accent/90">
                <CheckCircle className="mr-1 h-4 w-4" /> Approve
              </Button>
              <Button size="sm" variant="destructive" onClick={() => handleReject(signup)} disabled={isProcessing}>
                <XCircle className="mr-1 h-4 w-4" /> Reject
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ))}
    </div>

    {selectedSignup && (
      <Dialog open={isReviewDialogOpen} onOpenChange={setIsReviewDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline flex items-center">Review Sign-Up: {selectedSignup.displayName}</DialogTitle>
            <p className="text-sm text-muted-foreground">Email: {selectedSignup.email} | Role: {selectedSignup.role}</p>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {(selectedSignup.role === 'tso' || selectedSignup.role === 'admin') && (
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
            <Button onClick={handleApprove} disabled={isProcessing || ((selectedSignup.role === 'tso' || selectedSignup.role === 'admin') && !approvalFormData.assignedStoreId && stores.length > 0) || !approvalFormData.temporaryPassword} className="bg-accent hover:bg-accent/90">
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
