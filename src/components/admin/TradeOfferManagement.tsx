
"use client";

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { TradeOffer } from '@/types';
import { Loader2, Gift, Trash2 } from 'lucide-react';
import { Card, CardContent, CardTitle } from '@/components/ui/card';

interface TradeOfferManagementProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export default function TradeOfferManagement({ isOpen, onOpenChange }: TradeOfferManagementProps) {
  const { toast } = useToast();
  const [offers, setOffers] = useState<TradeOffer[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [targetTownType, setTargetTownType] = useState<'Primary' | 'Secondary'>('Primary');
  const [offerType, setOfferType] = useState<'percentage' | 'fixed'>('percentage');
  const [offerValue, setOfferValue] = useState(0);
  const [isExtended, setIsExtended] = useState(false);
  
  const fetchOffers = async () => {
    setIsLoading(true);
    try {
        const offersSnap = await getDocs(collection(db, 'tradeOffers'));
        const fetchedOffers = offersSnap.docs.map(d => ({ id: d.id, ...d.data() } as TradeOffer));
        setOffers(fetchedOffers);
    } catch (error) {
        toast({ title: 'Error', description: 'Could not fetch trade offers.', variant: 'destructive'});
    }
    setIsLoading(false);
  };
  
  useEffect(() => {
    if (isOpen) {
      fetchOffers();
    }
  }, [isOpen]);

  const handleSubmit = async () => {
    if (offerValue <= 0) {
      toast({ title: 'Validation Error', description: 'Offer value must be greater than zero.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      const newOffer: Omit<TradeOffer, 'id'> = {
        targetTownType,
        offerType,
        offerValue,
        isExtended,
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, 'tradeOffers'), newOffer);
      toast({ title: 'Success', description: 'New trade offer has been created.' });
      fetchOffers();
      // Reset form
      setTargetTownType('Primary');
      setOfferType('percentage');
      setOfferValue(0);
      setIsExtended(false);
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to create trade offer.', variant: 'destructive' });
    }
    setIsSubmitting(false);
  };
  
  const handleDelete = async (offerId: string) => {
    if (!confirm('Are you sure you want to delete this offer? This cannot be undone.')) return;
    setIsSubmitting(true);
    try {
        await deleteDoc(doc(db, 'tradeOffers', offerId));
        toast({ title: 'Success', description: 'Trade offer deleted.'});
        fetchOffers();
    } catch (error) {
         toast({ title: 'Error', description: 'Failed to delete offer.', variant: 'destructive'});
    }
    setIsSubmitting(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center"><Gift className="mr-2"/>Global Trade Offer Management</DialogTitle>
          <DialogDescription>
            Create and manage trade offers that apply globally to SDs based on their town type.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
            <h3 className="font-semibold text-lg">Create New Offer</h3>
            <div className="space-y-4 p-4 border rounded-md">
                <div className="space-y-2">
                    <Label>Target Town Type</Label>
                    <RadioGroup value={targetTownType} onValueChange={(v) => setTargetTownType(v as any)} className="flex gap-4">
                        <div className="flex items-center space-x-2"><RadioGroupItem value="Primary" id="primary" /><Label htmlFor="primary">Primary Towns</Label></div>
                        <div className="flex items-center space-x-2"><RadioGroupItem value="Secondary" id="secondary" /><Label htmlFor="secondary">Secondary Towns</Label></div>
                    </RadioGroup>
                </div>
                 <div className="space-y-2">
                    <Label>Offer Type</Label>
                    <RadioGroup value={offerType} onValueChange={(v) => setOfferType(v as any)} className="flex gap-4">
                        <div className="flex items-center space-x-2"><RadioGroupItem value="percentage" id="percentage" /><Label htmlFor="percentage">% per Box</Label></div>
                        <div className="flex items-center space-x-2"><RadioGroupItem value="fixed" id="fixed" /><Label htmlFor="fixed">Fixed per Box (Rs.)</Label></div>
                    </RadioGroup>
                </div>
                <div className="space-y-2">
                    <Label>Offer Value</Label>
                    <Input type="number" value={offerValue} onChange={(e) => setOfferValue(parseFloat(e.target.value) || 0)} />
                </div>
                <div className="flex items-center space-x-2">
                    <Switch id="is-extended" checked={isExtended} onCheckedChange={setIsExtended} />
                    <Label htmlFor="is-extended">Manually extend offer to 20th of the month</Label>
                </div>
                <p className="text-xs text-muted-foreground">
                    By default, offers are active from the 1st to the 10th of each month. Use the switch above to manually extend it.
                </p>
                <Button onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create Offer</Button>
            </div>

            <h3 className="font-semibold text-lg mt-6">Active Global Offers</h3>
            {isLoading ? <Loader2 className="animate-spin" /> : (
                <div className="space-y-2">
                    {offers.length === 0 && <p className="text-sm text-muted-foreground">No active global offers.</p>}
                    {offers.map(offer => (
                        <Card key={offer.id} className="p-3">
                            <CardContent className="p-0 flex justify-between items-center">
                                <div>
                                    <p className="font-semibold">{offer.offerValue}{offer.offerType === 'percentage' ? '%' : ' Rs.'} per box for <span className="text-primary">{offer.targetTownType}</span> Towns</p>
                                    <p className="text-xs text-muted-foreground">
                                        Active: 1st - {offer.isExtended ? '20th' : '10th'} of the month.
                                    </p>
                                </div>
                                <Button variant="destructive" size="icon" onClick={() => handleDelete(offer.id)} disabled={isSubmitting}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
