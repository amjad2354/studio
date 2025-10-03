
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ListChecks, Target as TargetIcon, Trash2 } from 'lucide-react';
import { collection, getDocs, deleteDoc, doc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Target } from '@/types';
import { format } from 'date-fns';
import { Button } from '../ui/button';

// Helper function to safely convert Firestore Timestamp to Date
const toDate = (date: any): Date | null => {
  if (!date) return null;
  if (date instanceof Date) return date;
  if (date instanceof Timestamp) return date.toDate();
  if (typeof date === 'string' || typeof date === 'number') {
    const d = new Date(date);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

export default function TargetList() {
  const [targets, setTargets] = useState<Target[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchTargets = async () => {
    setIsLoading(true);
    try {
      const targetsSnapshot = await getDocs(collection(db, "targets"));
      const targetList = targetsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Target));
      // Sort by end date, most recent first
      targetList.sort((a, b) => {
        const dateA = toDate(a.endDate);
        const dateB = toDate(b.endDate);
        if (dateA && dateB) {
            return dateB.getTime() - dateA.getTime();
        }
        return 0;
      });
      setTargets(targetList);
    } catch (error) {
      console.error("Error fetching targets:", error);
      toast({ title: "Error", description: "Could not fetch targets.", variant: "destructive" });
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchTargets();
  }, [toast]);

  const handleDelete = async (targetId: string) => {
    if (!confirm("Are you sure you want to delete this target?")) return;
    try {
        await deleteDoc(doc(db, "targets", targetId));
        toast({ title: "Success", description: "Target has been deleted." });
        fetchTargets(); // Refresh the list
    } catch (error) {
        console.error("Error deleting target:", error);
        toast({ title: "Error", description: "Failed to delete target.", variant: "destructive" });
    }
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading targets...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center"><ListChecks className="mr-2 h-6 w-6 text-primary" /> Active Targets</CardTitle>
        <CardDescription>A list of all sales targets currently set across the organization.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Level</TableHead>
                <TableHead>Entity Name</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Period</TableHead>
                <TableHead className="text-right">Target Amount</TableHead>
                <TableHead className="text-right">Target Cartons</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {targets.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center h-24">No targets have been set yet.</TableCell></TableRow>
              ) : (
                targets.map(target => {
                  const startDate = toDate(target.startDate);
                  const endDate = toDate(target.endDate);
                  return (
                    <TableRow key={target.id}>
                      <TableCell className="font-semibold">{target.level}</TableCell>
                      <TableCell>{target.entityName}</TableCell>
                      <TableCell>{target.companyName || 'All Companies'}</TableCell>
                      <TableCell>
                        {startDate && endDate
                          ? `${format(startDate, 'dd MMM yy')} - ${format(endDate, 'dd MMM yy')}`
                          : 'Invalid Date'}
                      </TableCell>
                      <TableCell className="text-right">Rs. {target.targetAmount?.toLocaleString() || '-'}</TableCell>
                      <TableCell className="text-right">{target.targetCartons?.toLocaleString() || '-'}</TableCell>
                      <TableCell className="text-right">
                          <Button variant="destructive" size="icon" onClick={() => handleDelete(target.id)}>
                              <Trash2 className="h-4 w-4" />
                          </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
