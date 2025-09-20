
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Progress } from '@/components/ui/progress';
import { Loader2, PlusCircle, Target, Building2, CalendarIcon, Edit3, Trash2 } from 'lucide-react';
import type { Company, CompanyInvoice, Target as TargetType } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, addDoc, doc, updateDoc, deleteDoc, where, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { format, startOfDay, endOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import type { DateRange } from 'react-day-picker';

const targetSchema = z.object({
  name: z.string().min(3, "Target name is required."),
  companyId: z.string().min(1, "Please select a company."),
  targetAmount: z.coerce.number().positive("Target amount must be a positive number."),
  dateRange: z.object({
    from: z.date({ required_error: "Start date is required." }),
    to: z.date({ required_error: "End date is required." }),
  }),
});

type TargetFormValues = z.infer<typeof targetSchema>;

export default function TargetManagement() {
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [companies, setCompanies] = useState<Company[]>([]);
  const [targets, setTargets] = useState<TargetType[]>([]);
  const [invoices, setInvoices] = useState<CompanyInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TargetType | null>(null);

  const form = useForm<TargetFormValues>({
    resolver: zodResolver(targetSchema),
    defaultValues: {
      name: "",
      companyId: "",
      targetAmount: 0,
      dateRange: { from: undefined, to: undefined },
    },
  });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [companiesSnap, targetsSnap, invoicesSnap] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'targets')),
        getDocs(collection(db, 'companyInvoices')),
      ]);
      setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
      const fetchedTargets = targetsSnap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          startDate: (data.startDate as Timestamp).toDate(),
          endDate: (data.endDate as Timestamp).toDate(),
        } as TargetType;
      });
      setTargets(fetchedTargets);
      setInvoices(invoicesSnap.docs.map(d => ({ id: d.id, ...d.data() } as CompanyInvoice)));
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to fetch initial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const targetsWithProgress = useMemo(() => {
    return targets.map(target => {
      const relevantInvoices = invoices.filter(invoice => 
        invoice.companyId === target.companyId &&
        new Date(invoice.date) >= target.startDate &&
        new Date(invoice.date) <= target.endDate
      );
      const achievedAmount = relevantInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
      const progress = target.targetAmount > 0 ? (achievedAmount / target.targetAmount) * 100 : 0;
      return { ...target, achievedAmount, progress };
    });
  }, [targets, invoices]);

  const handleOpenDialog = (target?: TargetType) => {
    if (target) {
      setEditingTarget(target);
      form.reset({
        name: target.name,
        companyId: target.companyId,
        targetAmount: target.targetAmount,
        dateRange: { from: target.startDate, to: target.endDate },
      });
    } else {
      setEditingTarget(null);
      form.reset();
    }
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: TargetFormValues) => {
    if (!currentUser) return;
    setIsSubmitting(true);
    const company = companies.find(c => c.id === data.companyId);

    const targetData = {
      name: data.name,
      companyId: data.companyId,
      companyName: company?.name || '',
      targetAmount: data.targetAmount,
      startDate: startOfDay(data.dateRange.from),
      endDate: endOfDay(data.dateRange.to),
    };

    try {
      if (editingTarget) {
        await updateDoc(doc(db, 'targets', editingTarget.id), targetData);
        toast({ title: "Success", description: "Target updated successfully." });
      } else {
        await addDoc(collection(db, 'targets'), targetData);
        toast({ title: "Success", description: "New target has been set." });
      }
      setIsDialogOpen(false);
      fetchData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to save target.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };
  
  const handleDelete = async (targetId: string) => {
    if (!confirm("Are you sure you want to delete this target?")) return;
    try {
      await deleteDoc(doc(db, "targets", targetId));
      toast({ title: "Success", description: "Target deleted." });
      fetchData();
    } catch (error) {
      toast({ title: "Error", description: "Could not delete target.", variant: "destructive" });
    }
  };

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-2xl font-headline flex items-center"><Target className="mr-2 h-6 w-6 text-primary" /> Company Purchase Targets</CardTitle>
            <CardDescription>Set and monitor purchase targets from your distribution companies.</CardDescription>
          </div>
          <Button onClick={() => handleOpenDialog()}>
            <PlusCircle className="mr-2 h-5 w-5" /> Set New Target
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow>
              <TableHead>Target / Company</TableHead>
              <TableHead>Tenure</TableHead>
              <TableHead className="text-right">Target Value</TableHead>
              <TableHead className="text-right">Achieved Value</TableHead>
              <TableHead className="w-[20%]">Progress</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center"><Loader2 className="animate-spin" /></TableCell></TableRow>
              ) : targetsWithProgress.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center h-24">No targets set yet.</TableCell></TableRow>
              ) : (
                targetsWithProgress.map(t => (
                  <TableRow key={t.id}>
                    <TableCell><p className="font-medium">{t.name}</p><p className="text-sm text-muted-foreground">{t.companyName}</p></TableCell>
                    <TableCell>{format(t.startDate, 'PP')} - {format(t.endDate, 'PP')}</TableCell>
                    <TableCell className="text-right font-semibold">Rs. {t.targetAmount.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-semibold text-green-600">Rs. {t.achievedAmount.toLocaleString()}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={t.progress} className="w-[80%]" />
                        <span className="text-sm font-medium">{Math.round(t.progress)}%</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button variant="outline" size="icon" onClick={() => handleOpenDialog(t)}><Edit3 className="h-4 w-4" /></Button>
                      <Button variant="destructive" size="icon" onClick={() => handleDelete(t.id)}><Trash2 className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingTarget ? 'Edit' : 'Set New'} Purchase Target</DialogTitle></DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-2">
            <div><Label htmlFor="name">Target Name</Label><Input id="name" {...form.register('name')} placeholder="e.g., Q4 Nestle Purchase Goal" />{form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}</div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label htmlFor="companyId">Company</Label><Controller name="companyId" control={form.control} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Building2 className="mr-2 h-4 w-4"/><SelectValue placeholder="Select..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>)} />{form.formState.errors.companyId && <p className="text-sm text-destructive">{form.formState.errors.companyId.message}</p>}</div>
              <div><Label htmlFor="targetAmount">Target Amount (Rs.)</Label><Input id="targetAmount" type="number" {...form.register('targetAmount')} />{form.formState.errors.targetAmount && <p className="text-sm text-destructive">{form.formState.errors.targetAmount.message}</p>}</div>
            </div>
            <div><Label>Target Tenure</Label>
              <Controller name="dateRange" control={form.control} render={({ field }) => (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !field.value?.from && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {field.value?.from ? (field.value.to ? `${format(field.value.from, "LLL dd, y")} - ${format(field.value.to, "LLL dd, y")}` : format(field.value.from, "LLL dd, y")) : <span>Pick a date range</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="range" selected={field.value} onSelect={field.onChange} numberOfMonths={2} />
                  </PopoverContent>
                </Popover>
              )} />
              {form.formState.errors.dateRange?.from && <p className="text-sm text-destructive">{form.formState.errors.dateRange.from.message}</p>}
              {form.formState.errors.dateRange?.to && <p className="text-sm text-destructive">{form.formState.errors.dateRange.to.message}</p>}
            </div>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline" type="button">Cancel</Button></DialogClose>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : 'Save Target'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
