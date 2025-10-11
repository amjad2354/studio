
"use client";

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { TradeOffer, Company, Product } from '@/types';
import { Loader2, Gift, Trash2, Building2, Package, Calendar as CalendarIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format, startOfMonth, endOfMonth, getYear, getMonth, setMonth, setYear } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Check } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';

interface TradeOfferManagementProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export default function TradeOfferManagement({ isOpen, onOpenChange }: TradeOfferManagementProps) {
  const { toast } = useToast();
  const [offers, setOffers] = useState<TradeOffer[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [targetTownType, setTargetTownType] = useState<'Primary' | 'Secondary'>('Primary');
  const [offerType, setOfferType] = useState<'percentage' | 'fixed'>('percentage');
  const [offerValue, setOfferValue] = useState(0);
  const [basis, setBasis] = useState<'SP' | 'TP'>('SP');
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [extendedDateRange, setExtendedDateRange] = useState<DateRange | undefined>(undefined);
  const [isExtensionEnabled, setIsExtensionEnabled] = useState(false);

  const fetchInitialData = async () => {
    setIsLoading(true);
    try {
        const [offersSnap, companiesSnap, productsSnap] = await Promise.all([
            getDocs(collection(db, 'tradeOffers')),
            getDocs(collection(db, 'companies')),
            getDocs(collection(db, 'products')),
        ]);
        const fetchedOffers = offersSnap.docs.map(d => ({ id: d.id, ...d.data() } as TradeOffer));
        setOffers(fetchedOffers);
        setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
        setProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
    } catch (error) {
        toast({ title: 'Error', description: 'Could not fetch initial data.', variant: 'destructive'});
    }
    setIsLoading(false);
  };
  
  useEffect(() => {
    if (isOpen) {
      fetchInitialData();
    }
  }, [isOpen]);

  const handleSubmit = async () => {
    if (offerValue <= 0 || !selectedCompanyId) {
      toast({ title: 'Validation Error', description: 'Offer value and company are required.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      const selectedCompany = companies.find(c => c.id === selectedCompanyId);
      if (!selectedCompany) {
          toast({ title: 'Error', description: 'Selected company not found.', variant: 'destructive'});
          setIsSubmitting(false);
          return;
      }

      const newOffer: Omit<TradeOffer, 'id'> = {
        targetTownType,
        offerType,
        offerValue,
        basis,
        companyId: selectedCompanyId,
        companyName: selectedCompany.name,
        productIds: selectedProductIds,
        extendedDateRange: isExtensionEnabled && extendedDateRange?.from && extendedDateRange?.to ? { from: extendedDateRange.from.toISOString(), to: extendedDateRange.to.toISOString() } : null,
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, 'tradeOffers'), newOffer);
      toast({ title: 'Success', description: 'New trade offer has been created.' });
      fetchInitialData();
      // Reset form
      setTargetTownType('Primary');
      setOfferType('percentage');
      setOfferValue(0);
      setBasis('SP');
      setSelectedCompanyId('');
      setSelectedProductIds([]);
      setExtendedDateRange(undefined);
      setIsExtensionEnabled(false);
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
        fetchInitialData();
    } catch (error) {
         toast({ title: 'Error', description: 'Failed to delete offer.', variant: 'destructive'});
    }
    setIsSubmitting(false);
  }
  
  const companyProducts = products.filter(p => p.companyId === selectedCompanyId);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center"><Gift className="mr-2"/>Global Trade Offer Management</DialogTitle>
          <DialogDescription>Create offers that apply globally based on town type, company, and products.</DialogDescription>
        </DialogHeader>
        
        <ScrollArea className="max-h-[70vh] pr-6">
            <div className="space-y-4 py-4">
                <h3 className="font-semibold text-lg">Create New Offer</h3>
                <div className="space-y-4 p-4 border rounded-md">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Target Town Type</Label>
                            <RadioGroup value={targetTownType} onValueChange={(v) => setTargetTownType(v as any)} className="flex gap-4">
                                <div className="flex items-center space-x-2"><RadioGroupItem value="Primary" id="primary" /><Label htmlFor="primary">Primary</Label></div>
                                <div className="flex items-center space-x-2"><RadioGroupItem value="Secondary" id="secondary" /><Label htmlFor="secondary">Secondary</Label></div>
                            </RadioGroup>
                        </div>
                        <div className="space-y-2">
                            <Label>Offer Type</Label>
                            <RadioGroup value={offerType} onValueChange={(v) => setOfferType(v as any)} className="flex gap-4">
                                <div className="flex items-center space-x-2"><RadioGroupItem value="percentage" id="percentage" /><Label htmlFor="percentage">% per Box</Label></div>
                                <div className="flex items-center space-x-2"><RadioGroupItem value="fixed" id="fixed" /><Label htmlFor="fixed">Fixed (Rs.) per Box</Label></div>
                            </RadioGroup>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Offer Value</Label>
                            <Input type="number" value={offerValue} onChange={(e) => setOfferValue(parseFloat(e.target.value) || 0)} />
                        </div>
                        {offerType === 'percentage' && (
                            <div className="space-y-2">
                                <Label>Basis for %</Label>
                                <RadioGroup value={basis} onValueChange={(v) => setBasis(v as any)} className="flex gap-4 pt-2">
                                    <div className="flex items-center space-x-2"><RadioGroupItem value="SP" id="sp" /><Label htmlFor="sp">Sale Price</Label></div>
                                    <div className="flex items-center space-x-2"><RadioGroupItem value="TP" id="tp" /><Label htmlFor="tp">Trade Price</Label></div>
                                </RadioGroup>
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Company</Label>
                            <Select value={selectedCompanyId} onValueChange={(v) => { setSelectedCompanyId(v); setSelectedProductIds([]); }}>
                                <SelectTrigger><Building2 className="mr-2 h-4 w-4"/> <SelectValue placeholder="Select a company..."/></SelectTrigger>
                                <SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Products (optional)</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="w-full justify-start" disabled={!selectedCompanyId}>
                                        <Package className="mr-2 h-4 w-4"/>
                                        {selectedProductIds.length > 0 ? `${selectedProductIds.length} products selected` : "All Products"}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search products..."/>
                                    <CommandList>
                                    <CommandEmpty>No products found.</CommandEmpty>
                                    <CommandGroup>
                                        {companyProducts.map(p => {
                                            const isSelected = selectedProductIds.includes(p.id);
                                            return (
                                            <CommandItem key={p.id} onSelect={() => {
                                                if (isSelected) {
                                                setSelectedProductIds(prev => prev.filter(id => id !== p.id));
                                                } else {
                                                setSelectedProductIds(prev => [...prev, p.id]);
                                                }
                                            }}>
                                                <div className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", isSelected ? "bg-primary text-primary-foreground" : "opacity-50 [&_svg]:invisible")}>
                                                    <Check className={cn("h-4 w-4")}/>
                                                </div>
                                                <span>{p.name}</span>
                                            </CommandItem>
                                            )
                                        })}
                                    </CommandGroup>
                                    </CommandList>
                                </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center space-x-2">
                        <Switch id="extend-offer" checked={isExtensionEnabled} onCheckedChange={setIsExtensionEnabled} />
                        <Label htmlFor="extend-offer">Manually Extend Offer (Optional)</Label>
                        </div>
                        {isExtensionEnabled && (
                            <Popover>
                                <PopoverTrigger asChild>
                                <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !extendedDateRange && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {extendedDateRange?.from ? (extendedDateRange.to ? `${format(extendedDateRange.from, "LLL dd, y")} - ${format(extendedDateRange.to, "LLL dd, y")}`: format(extendedDateRange.from, "LLL dd, y")) : <span>11th to 31st of month</span>}
                                </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    mode="range"
                                    selected={extendedDateRange}
                                    onSelect={setExtendedDateRange}
                                    disabled={{ before: new Date(getYear(new Date()), getMonth(new Date()), 11), after: endOfMonth(new Date()) }}
                                    initialFocus
                                />
                                </PopoverContent>
                            </Popover>
                        )}
                        <p className="text-xs text-muted-foreground">Default is 1st-10th of the month. Use this to extend beyond the 10th.</p>
                    </div>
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
                                        <p className="font-semibold">{offer.offerValue}{offer.offerType === 'percentage' ? '%' : ' Rs.'} on {offer.basis} for <span className="text-primary">{offer.targetTownType}</span> Towns</p>
                                        <p className="text-xs text-muted-foreground">
                                            Company: <span className="font-medium">{offer.companyName || companies.find(c => c.id === offer.companyId)?.name}</span>
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Applies to: {offer.productIds.length > 0
                                              ? offer.productIds.map(id => products.find(p => p.id === id)?.name).filter(Boolean).join(', ')
                                              : 'all products'}
                                        </p>
                                        <p className="text-xs text-muted-foreground">Active: 1st - 10th{offer.extendedDateRange?.from ? ` & ${format(new Date(offer.extendedDateRange.from), 'do')} - ${format(new Date(offer.extendedDateRange.to), 'do')}` : ''} of the month.</p>
                                    </div>
                                    <Button variant="destructive" size="icon" onClick={() => handleDelete(offer.id)} disabled={isSubmitting}><Trash2 className="h-4 w-4" /></Button>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </ScrollArea>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
