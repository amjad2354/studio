
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { CheckCircle, XCircle, UserCheck, Loader2, KeyRound, Landmark, Building2 } from 'lucide-react';
import type { PendingSignup, Store, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { doc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';

interface PendingApprovalsProps {
  pendingSignups: PendingSignup[];
  onAction: () => void;
}

export default function PendingApprovals({ pendingSignups, onAction }: PendingApprovalsProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [selectedSignup, setSelectedSignup] = useState<PendingSignup | null>(null);
  const { toast } = useToast();
  const authContext = useAuth();
  
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  
  const [approvalFormData, setApprovalFormData] = useState({
    assignedStoreIds: [] as string[],
    assignedCompanyIds: [] as string[],
    temporaryPassword: "",
  });

  useEffect(() => {
    const fetchData = async () => {
        if (isReviewDialogOpen) {
            try {
                const [storesSnap, companiesSnap] = await Promise.all([
                    getDocs(collection(db, "stores")),
                    getDocs(collection(db, "companies"))
                ]);
                setStores(storesSnap.docs.map(s => ({ id: s.id, ...s.data() } as Store)));
                setCompanies(companiesSnap.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
            } catch (error) {
                toast({ title: "Error", description: "Could not fetch stores or companies.", variant: "destructive" });
            }
        }
    };
    fetchData();
  }, [isReviewDialogOpen, toast]);


  const handleReview = (signup: PendingSignup) => {
    setSelectedSignup(signup);
    setApprovalFormData({
      assignedStoreIds: [],
      assignedCompanyIds: [],
      temporaryPassword: ""
    });
    setIsReviewDialogOpen(true);
  };

  const handleApprovalFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setApprovalFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleStoreCheckboxChange = (storeId: string, checked: boolean) => {
    setApprovalFormData(prev => {
        const newIds = checked 
            ? [...prev.assignedStoreIds, storeId]
            : prev.assignedStoreIds.filter(id => id !== storeId);
        return {...prev, assignedStoreIds: newIds};
    });
  };
  
  const handleCompanyCheckboxChange = (companyId: string, checked: boolean) => {
    setApprovalFormData(prev => {
        const newIds = checked 
            ? [...prev.assignedCompanyIds, companyId]
            : prev.assignedCompanyIds.filter(id => id !== companyId);
        return {...prev, assignedCompanyIds: newIds};
    });
  };

  const handleApprove = async () => {
    if (!selectedSignup) return;
    if ((selectedSignup.role === 'tso' || selectedSignup.role === 'admin' || selectedSignup.role === 'wm') && approvalFormData.assignedStoreIds.length === 0) {
      toast({ title: "Validation Error", description: "Please assign at least one store.", variant: "destructive" });
      return;
    }
    if ((selectedSignup.role === 'tso') && approvalFormData.assignedCompanyIds.length === 0) {
      toast({ title: "Validation Error", description: "Please assign at least one company to the TSO.", variant: "destructive" });
      return;
    }
    if (!approvalFormData.temporaryPassword || approvalFormData.temporaryPassword.length < 6) {
      toast({ title: "Validation Error", description: "Temporary password must be at least 6 characters.", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    
    const selectedStores = stores.filter(s => approvalFormData.assignedStoreIds.includes(s.id));
    const selectedCompanies = companies.filter(c => approvalFormData.assignedCompanyIds.includes(c.id));
    
    const success = await authContext.approveUser(
      selectedSignup.email,
      approvalFormData.temporaryPassword,
      selectedSignup.displayName,
      selectedSignup.role,
      selectedSignup.id,
      approvalFormData.assignedStoreIds,
      selectedStores.map(s => s.name),
      approvalFormData.assignedCompanyIds,
      selectedCompanies.map(c => c.name)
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
    try {
      await deleteDoc(doc(db, "pendingSignups", signup.id));
      toast({ title: "Request Rejected", description: `Sign-up request for ${signup.displayName} has been rejected and removed.` });
      onAction();
    } catch (error) {
      console.error("Error rejecting request:", error);
      toast({ title: "Error", description: "Could not reject request.", variant: "destructive" });
    }
    setIsProcessing(false);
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
              <Button size="sm" onClick={() => handleReview(signup)} disabled={isProcessing}>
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
            {(selectedSignup.role === 'tso' || selectedSignup.role === 'admin' || selectedSignup.role === 'wm') && (
              <div>
                <Label htmlFor="assignedStoreIds"><Landmark className="inline-block mr-2 h-4 w-4" />Assign Stores</Label>
                <ScrollArea className="h-32 w-full rounded-md border p-2 mt-1">
                  {stores.length === 0 && <p className="text-sm text-destructive p-2">No stores available. Please add a store first.</p>}
                  {stores.map(store => (
                      <div key={store.id} className="flex items-center space-x-2 p-1">
                        <Checkbox 
                          id={`store-${store.id}`} 
                          checked={approvalFormData.assignedStoreIds.includes(store.id)}
                          onCheckedChange={(checked) => handleStoreCheckboxChange(store.id, !!checked)}
                        />
                        <Label htmlFor={`store-${store.id}`} className="font-normal">{store.name}</Label>
                      </div>
                  ))}
                </ScrollArea>
              </div>
            )}
             {(selectedSignup.role === 'tso') && (
              <div>
                <Label htmlFor="assignedCompanyIds"><Building2 className="inline-block mr-2 h-4 w-4" />Assign Companies</Label>
                 <ScrollArea className="h-32 w-full rounded-md border p-2 mt-1">
                  {companies.length === 0 && <p className="text-sm text-destructive p-2">No companies available. Please add a company first.</p>}
                  {companies.map(company => (
                      <div key={company.id} className="flex items-center space-x-2 p-1">
                        <Checkbox 
                          id={`company-${company.id}`} 
                          checked={approvalFormData.assignedCompanyIds.includes(company.id)}
                          onCheckedChange={(checked) => handleCompanyCheckboxChange(company.id, !!checked)}
                        />
                        <Label htmlFor={`company-${company.id}`} className="font-normal">{company.name}</Label>
                      </div>
                  ))}
                </ScrollArea>
              </div>
            )}
            <div>
                <Label htmlFor="temporaryPassword">Set Temporary Password</Label>
                <div className="relative mt-1">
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
            <Button 
              onClick={handleApprove} 
              disabled={
                isProcessing || 
                ((selectedSignup.role === 'tso' || selectedSignup.role === 'admin' || selectedSignup.role === 'wm') && approvalFormData.assignedStoreIds.length === 0) ||
                (selectedSignup.role === 'tso' && approvalFormData.assignedCompanyIds.length === 0) ||
                !approvalFormData.temporaryPassword
              } 
            >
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
