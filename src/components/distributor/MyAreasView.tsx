"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, MapPin, Search } from 'lucide-react';
import type { Shop, DailyAssignment } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay } from 'date-fns';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function MyAreasView() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [assignedArea, setAssignedArea] = useState<DailyAssignment | null>(null);
  const [shopsInArea, setShopsInArea] = useState<Shop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAssignedAreaAndShops = async () => {
      if (!currentUser?.uid) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setAssignmentError(null);
      setAssignedArea(null);
      setShopsInArea([]);

      try {
        // 1. Fetch today's assignment
        const todayStr = startOfDay(new Date()).toISOString();
        const assignmentsQuery = query(
          collection(db, "assignments"),
          where("orderBookerId", "==", currentUser.uid),
          where("date", "==", todayStr)
        );
        const assignmentSnap = await getDocs(assignmentsQuery);

        if (assignmentSnap.empty) {
          setAssignmentError("You do not have an area assigned for today. Please contact an admin.");
          setIsLoading(false);
          return;
        }

        const assignment = { id: assignmentSnap.docs[0].id, ...assignmentSnap.docs[0].data() } as DailyAssignment;
        setAssignedArea(assignment);

        // 2. Fetch shops in the assigned area
        if (assignment.areaId) {
          const shopsQuery = query(collection(db, "shops"), where("areaId", "==", assignment.areaId));
          const shopsSnapshot = await getDocs(shopsQuery);
          const fetchedShops = shopsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shop));
          setShopsInArea(fetchedShops);
        }

      } catch (error) {
        console.error("Error fetching assigned area and shops:", error);
        toast({ title: "Error", description: "Could not fetch your assigned area details.", variant: "destructive" });
        setAssignmentError("An error occurred while fetching your assignment.");
      }
      setIsLoading(false);
    };

    fetchAssignedAreaAndShops();
  }, [currentUser, toast]);

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading your assigned area...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <MapPin className="mr-2 h-6 w-6 text-primary" /> My Daily Area
        </CardTitle>
        <CardDescription>
          {assignedArea 
            ? `Shops in your assigned area for today: ${assignedArea.areaName}`
            : "Your assigned area and shops for today will be displayed here."
          }
        </CardDescription>
      </CardHeader>
      <CardContent>
        {assignmentError && (
          <Alert variant="destructive">
            <MapPin className="h-4 w-4" />
            <AlertTitle>No Assignment Found</AlertTitle>
            <AlertDescription>{assignmentError}</AlertDescription>
          </Alert>
        )}

        {!assignmentError && shopsInArea.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No shops found in your assigned area for today.</p>
          </div>
        ) : !assignmentError && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shop Name</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Contact Person</TableHead>
                  <TableHead>Contact Phone</TableHead>
                  <TableHead className="text-right">Outstanding Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shopsInArea.map((shop) => (
                  <TableRow key={shop.id}>
                    <TableCell className="font-medium">{shop.name}</TableCell>
                    <TableCell>{shop.location}</TableCell>
                    <TableCell>{shop.contactPerson || 'N/A'}</TableCell>
                    <TableCell>{shop.contactPhone || 'N/A'}</TableCell>
                    <TableCell className="text-right">Rs. {shop.outstandingAmount.toFixed(2)}</TableCell>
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
