
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BookUser, Calendar, Landmark, MapPin, Loader2, Search, User } from 'lucide-react';
import type { DailyAssignment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { collection, query, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

export default function MyAssignmentsView() {
  const [assignments, setAssignments] = useState<DailyAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const fetchAssignments = useCallback(async () => {
    if (!currentUser) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const q = query(
        collection(db, "assignments")
      );
      const querySnapshot = await getDocs(q);
      const fetchedAssignments = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyAssignment));
      
      // Sort on the client to avoid needing a composite index
      fetchedAssignments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setAssignments(fetchedAssignments);
    } catch (error) {
      console.error("Error fetching assignments:", error);
      toast({ title: "Error", description: "Could not fetch assignments.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading assignments...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <BookUser className="mr-2 h-6 w-6 text-primary" /> All Daily Assignments
        </CardTitle>
        <CardDescription>Here is a history of all assigned areas and stores in the system.</CardDescription>
      </CardHeader>
      <CardContent>
        {assignments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>No assignments found in the system.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><Calendar className="inline-block mr-2 h-4 w-4" />Date</TableHead>
                  <TableHead><User className="inline-block mr-2 h-4 w-4" />Order Booker</TableHead>
                  <TableHead><MapPin className="inline-block mr-2 h-4 w-4" />Assigned Area</TableHead>
                  <TableHead><Landmark className="inline-block mr-2 h-4 w-4" />Assigned Store</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((assignment) => (
                  <TableRow key={assignment.id}>
                    <TableCell className="font-medium">{new Date(assignment.date).toLocaleDateString()}</TableCell>
                    <TableCell>{assignment.orderBookerName}</TableCell>
                    <TableCell>{assignment.areaName}</TableCell>
                    <TableCell>{assignment.storeName}</TableCell>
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
