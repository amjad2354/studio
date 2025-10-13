

"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { HelpCircle, Edit, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Textarea } from '../ui/textarea';
import { Label } from '../ui/label';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { toTitleCase } from '@/lib/utils';

export default function SystemInfo() {
  const [aboutText, setAboutText] = useState('');
  const [editText, setEditText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const { toast } = useToast();

  const fetchAboutText = useCallback(async () => {
    setIsLoading(true);
    try {
      const docRef = doc(db, 'companyProfile', 'main');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setAboutText(docSnap.data().aboutText || '');
      } else {
        setAboutText('Welcome to KM Company! Information about your company can be edited here.');
      }
    } catch (error) {
      toast({ title: "Error", description: "Could not fetch company information.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchAboutText();
  }, [fetchAboutText]);

  const handleEditClick = () => {
    setEditText(aboutText);
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    setIsSubmitting(true);
    const docRef = doc(db, 'companyProfile', 'main');
    const dataToSave = { aboutText: toTitleCase(editText) };
    setDoc(docRef, dataToSave, { merge: true })
        .then(() => {
            setAboutText(editText);
            setIsDialogOpen(false);
            toast({ title: 'Success', description: 'Company information updated successfully.' });
        })
        .catch(async (serverError) => {
            errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: docRef.path, operation: 'write', requestResourceData: dataToSave
            }));
        })
        .finally(() => setIsSubmitting(false));
  };

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-2xl font-headline flex items-center">
              <HelpCircle className="mr-2 h-6 w-6 text-primary" /> About KM Company
            </CardTitle>
            <CardDescription>
              Information about your company.
            </CardDescription>
          </div>
          <Button onClick={handleEditClick}>
            <Edit className="mr-2 h-4 w-4" /> Edit Information
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center p-10">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="prose prose-sm max-w-none text-muted-foreground whitespace-pre-wrap">
              {aboutText}
            </div>
          )}
        </CardContent>
      </Card>
      
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Company Information</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-2">
            <Label htmlFor="about-text">About Us Text</Label>
            <Textarea
              id="about-text"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={15}
              placeholder="Write an introduction about your company..."
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={isSubmitting}>Cancel</Button>
            </DialogClose>
            <Button onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
