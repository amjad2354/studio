
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ShoppingCart, ExternalLink, Search, Loader2 } from 'lucide-react';
import type { Shop } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export default function MyShopsView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [myShops, setMyShops] = useState<Shop[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchMyShops = async () => {
      if (!currentUser || !currentUser.uid) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const shopsQuery = query(collection(db, "shops"), where("distributorId", "==", currentUser.uid));
        const shopsSnapshot = await getDocs(shopsQuery);
        const fetchedShops = shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop));
        setMyShops(fetchedShops);
      } catch (error) {
        console.error("Error fetching my shops:", error);
        toast({ title: "Error", description: "Could not fetch your assigned shops.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchMyShops();
  }, [currentUser, toast]);

  const handleViewDetails = (shopId: string) => {
    // This could navigate to a detailed shop page or open a dialog
    toast({ title: "Info", description: `Viewing details for shop ${shopId} (Not Implemented in this demo)`});
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading your shops...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center"><ShoppingCart className="mr-2 h-6 w-6 text-primary" /> My Assigned Shops</CardTitle>
        <CardDescription>List of shops you are responsible for delivering to.</CardDescription>
      </CardHeader>
      <CardContent>
        {myShops.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No shops are currently assigned to you.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Shop Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Outstanding Amount</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {myShops.map((shop) => (
                <TableRow key={shop.id}>
                  <TableCell className="font-medium">{shop.name}</TableCell>
                  <TableCell>{shop.location}</TableCell>
                  <TableCell className="text-right">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => handleViewDetails(shop.id)}>
                      <ExternalLink className="mr-2 h-4 w-4" /> View Details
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
