
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ShoppingCart, ExternalLink, Search } from 'lucide-react';
import type { Shop } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
// For a real app, you'd fetch shops assigned to the current distributor
// import { collection, query, where, getDocs } from 'firebase/firestore';
// import { db } from '@/lib/firebase';

// Dummy Data - Assuming these shops are assigned to the logged-in distributor (e.g., 'dist1')
const allDummyShops: Shop[] = [
  { id: 'shop1', name: 'Corner Mart', location: '123 Main St, North Sector', distributorId: 'dist1', outstandingAmount: 200.75 },
  { id: 'shop2', name: 'Quick Stop', location: '456 Oak Ave, East Sector', distributorId: 'dist2', outstandingAmount: 0.00 },
  { id: 'shop3', name: 'Daily Needs', location: '789 Pine Rd, North Sector', distributorId: 'dist1', outstandingAmount: 410.50 },
  { id: 'shop4', name: 'The Pantry', location: '101 Maple Dr, West Sector', distributorId: 'dist3', outstandingAmount: 75.20 },
  { id: 'shop5', name: 'Southside Groceries', location: '222 Elm St, South Sector', distributorId: 'dist1', outstandingAmount: 55.00 },
];

export default function MyShopsView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [myShops, setMyShops] = useState<Shop[]>([]);
  const [isLoading, setIsLoading] = useState(false); // Set to true if fetching data

  useEffect(() => {
    setIsLoading(true);
    // Simulate fetching shops for the current distributor
    // In a real app, replace with actual Firestore query:
    // const q = query(collection(db, "shops"), where("distributorId", "==", currentUser.uid));
    // For demo, filter dummy data based on a hypothetical currentUser.uid or a default
    const distributorShops = allDummyShops.filter(shop => shop.distributorId === (currentUser?.uid || 'dist1'));
    setMyShops(distributorShops);
    setIsLoading(false);
  }, [currentUser]);

  const handleViewDetails = (shopId: string) => {
    toast({ title: "Info", description: `Viewing details for shop ${shopId} (Not Implemented)`});
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Search className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading your shops...</p></div>;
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
