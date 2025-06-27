
"use client";
import React, { useState, useEffect } from 'react';
import { useForm, SubmitHandler, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, PlusCircle, ShoppingCart } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, addDoc, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Area } from '@/types';

const shopSchema = z.object({
  name: z.string().min(2, "Shop name is required"),
  location: z.string().min(3, "Location is required"),
  contactPerson: z.string().min(2, "Contact person's name is required"),
  contactPhone: z.string().min(7, "A valid phone number is required"),
  shopType: z.string().min(2, "Shop type is required (e.g., Kiosk)"),
  areaId: z.string().min(1, "Area is required"),
});

type ShopFormValues = z.infer<typeof shopSchema>;

interface AddShopViewProps {
    setActiveView: (view: string) => void;
}

export default function AddShopView({ setActiveView }: AddShopViewProps) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [allAreas, setAllAreas] = useState<Area[]>([]);
  const [isLoadingAreas, setIsLoadingAreas] = useState(true);

  const form = useForm<ShopFormValues>({
    resolver: zodResolver(shopSchema),
    defaultValues: {
      name: "",
      location: "",
      contactPerson: "",
      contactPhone: "",
      shopType: "",
      areaId: "",
    },
  });

  useEffect(() => {
    const fetchAreas = async () => {
      if (!currentUser) return; // Authentication guard
      setIsLoadingAreas(true);
      try {
        const areasSnapshot = await getDocs(collection(db, "areas"));
        const areasList = areasSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Area));
        setAllAreas(areasList);
      } catch (error) {
        console.error("Error fetching areas:", error);
        toast({ title: "Error", description: "Could not load available areas.", variant: "destructive" });
      }
      setIsLoadingAreas(false);
    };
    fetchAreas();
  }, [toast, currentUser]);

  const onSubmit: SubmitHandler<ShopFormValues> = async (data) => {
    if (!currentUser) {
      toast({ title: "Error", description: "You must be logged in to add a shop.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    
    try {
      const selectedArea = allAreas.find(a => a.id === data.areaId);
       if (!selectedArea) {
         toast({ title: "Error", description: "Invalid area selected.", variant: "destructive" });
         setIsSubmitting(false);
         return;
       }

      const newShopData = {
        ...data,
        orderBookerName: currentUser.displayName || 'Admin',
        outstandingAmount: 0,
        areaName: selectedArea.name,
      };

      await addDoc(collection(db, "shops"), newShopData);
      
      toast({ title: "Success", description: "Shop added successfully. It can now be assigned to a route." });
      form.reset();
      setActiveView('myAreas');

    } catch (error: any) {
      console.error("Error adding shop:", error);
      toast({ title: "Error", description: `Could not add shop. Please check your permissions. Error: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  return (
    <Card className="shadow-lg max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <ShoppingCart className="mr-2 h-6 w-6 text-primary" /> Add a New Shop
        </CardTitle>
        <CardDescription>Enter the details of the new shop. Any order booker can add a shop to any area.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
                <Label htmlFor="name">Shop Name</Label>
                <Input id="name" {...form.register("name")} placeholder="e.g., Corner Mart" />
                {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
            </div>
             <div className="space-y-2">
                <Label htmlFor="location">Location / Address</Label>
                <Input id="location" {...form.register("location")} placeholder="e.g., 123 Main St, Anytown" />
                {form.formState.errors.location && <p className="text-sm text-destructive">{form.formState.errors.location.message}</p>}
            </div>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                    <Label htmlFor="contactPerson">Contact Person</Label>
                    <Input id="contactPerson" {...form.register("contactPerson")} placeholder="e.g., Mr. John Doe" />
                    {form.formState.errors.contactPerson && <p className="text-sm text-destructive">{form.formState.errors.contactPerson.message}</p>}
                </div>
                <div className="space-y-2">
                    <Label htmlFor="contactPhone">Contact Phone</Label>
                    <Input id="contactPhone" type="tel" {...form.register("contactPhone")} placeholder="e.g., 0300-1234567" />
                    {form.formState.errors.contactPhone && <p className="text-sm text-destructive">{form.formState.errors.contactPhone.message}</p>}
                </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                    <Label htmlFor="shopType">Shop Type</Label>
                    <Input id="shopType" {...form.register("shopType")} placeholder="e.g., General Store, Kiosk" />
                    {form.formState.errors.shopType && <p className="text-sm text-destructive">{form.formState.errors.shopType.message}</p>}
                </div>
                <div className="space-y-2">
                    <Label htmlFor="areaId">Area</Label>
                    <Controller
                        name="areaId"
                        control={form.control}
                        render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingAreas || allAreas.length === 0}>
                                <SelectTrigger id="areaId">
                                    <SelectValue placeholder="Select the shop's area" />
                                </SelectTrigger>
                                <SelectContent>
                                    {isLoadingAreas ? (
                                        <div className="p-2 text-sm text-muted-foreground">Loading areas...</div>
                                    ) : allAreas.length > 0 ? (
                                        allAreas.map(area => (
                                            <SelectItem key={area.id} value={area.id}>{area.name}</SelectItem>
                                        ))
                                    ) : (
                                        <div className="p-2 text-sm text-muted-foreground">No areas found. Add areas in the admin panel.</div>
                                    )}
                                </SelectContent>
                            </Select>
                        )}
                    />
                    {form.formState.errors.areaId && <p className="text-sm text-destructive">{form.formState.errors.areaId.message}</p>}
                </div>
            </div>

            <div className="flex justify-end pt-4">
                 <Button type="submit" disabled={isSubmitting || isLoadingAreas || allAreas.length === 0} className="bg-primary hover:bg-primary/90">
                    {isSubmitting ? <Loader2 className="animate-spin mr-2" /> : <PlusCircle className="mr-2 h-5 w-5" />}
                    {isSubmitting ? 'Adding Shop...' : 'Add Shop'}
                </Button>
            </div>
        </form>
      </CardContent>
    </Card>
  );
}
