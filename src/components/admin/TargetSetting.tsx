
"use client";
import React, { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Region, Zone, Area, Territory, SubDistributor, Company, Target } from '@/types';
import { Loader2, Target as TargetIcon, CalendarIcon, Building2 } from 'lucide-react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { cn } from '@/lib/utils';
import type { DateRange } from 'react-day-picker';

const targetSchema = z.object({
  level: z.enum(['KM', 'Region', 'Zone', 'Area', 'Territory', 'Town', 'SD'], { required_error: 'Target level is required.' }),
  entityId: z.string().optional(),
  companyId: z.string().optional(),
  targetAmount: z.coerce.number().min(0).optional(),
  targetCartons: z.coerce.number().int().min(0).optional(),
  dateRange: z.object({
      from: z.date({ required_error: 'Start date is required.'}),
      to: z.date({ required_error: 'End date is required.'}),
  }),
}).refine(data => data.targetAmount || data.targetCartons, {
    message: "Either Target Amount or Target Cartons must be provided.",
    path: ["targetAmount"],
});

type TargetFormValues = z.infer<typeof targetSchema>;

export default function TargetSetting() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [entities, setEntities] = useState<{ id: string; name: string }[]>([]);

  const [regions, setRegions] = useState<Region[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);

  const form = useForm<TargetFormValues>({
    resolver: zodResolver(targetSchema),
    defaultValues: {
      level: 'KM',
      dateRange: {
        from: startOfMonth(new Date()),
        to: endOfMonth(new Date()),
      },
      targetAmount: 0,
      targetCartons: 0,
    },
  });

  const { control, watch, setValue, handleSubmit, formState: { errors } } = form;
  const watchedLevel = watch('level');

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [regionsSnap, zonesSnap, areasSnap, territoriesSnap, sdsSnap, companiesSnap] = await Promise.all([
          getDocs(query(collection(db, "regions"))),
          getDocs(query(collection(db, "zones"))),
          getDocs(query(collection(db, "areas"))),
          getDocs(query(collection(db, "territories"))),
          getDocs(query(collection(db, "sds"))),
          getDocs(query(collection(db, "companies"))),
        ]);
        setRegions(regionsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Region)));
        setZones(zonesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Zone)));
        setAreas(areasSnap.docs.map(d => ({ id: d.id, ...d.data() } as Area)));
        setTerritories(territoriesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Territory)));
        setSds(sdsSnap.docs.map(d => ({ id: d.id, ...d.data() } as SubDistributor)));
        setCompanies(companiesSnap.docs.map(c => ({id: c.id, ...c.data()} as Company)));
      } catch (error) {
        toast({ title: "Error", description: "Could not load data for setting targets.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast]);

  useEffect(() => {
    let entityList: { id: string; name: string }[] = [];
    switch (watchedLevel) {
      case 'Region': entityList = regions; break;
      case 'Zone': entityList = zones; break;
      case 'Area': entityList = areas; break;
      case 'Territory': entityList = territories; break;
      case 'Town': entityList = areas; break; // Assuming Town is equivalent to Area
      case 'SD': entityList = sds; break;
      case 'KM': entityList = [{ id: 'KM', name: 'KM Company (Overall)' }]; break;
    }
    setEntities(entityList);
    setValue('entityId', entityList.length > 0 ? entityList[0].id : '');
  }, [watchedLevel, regions, zones, areas, territories, sds, setValue]);

  const onSubmit = async (data: TargetFormValues) => {
    setIsSubmitting(true);
    try {
        const entityName = data.level === 'KM' ? 'KM Company (Overall)' : entities.find(e => e.id === data.entityId)?.name;
        if ((data.level !== 'KM') && !entityName) {
            throw new Error("Selected entity not found.");
        }
        
        const companyId = data.companyId === 'all' ? undefined : data.companyId;
        const selectedCompany = companyId ? companies.find(c => c.id === companyId) : null;

        const newTarget: Omit<Target, 'id'> = {
            level: data.level,
            entityId: data.entityId || 'KM',
            entityName: entityName!,
            companyId: companyId,
            companyName: selectedCompany?.name,
            targetAmount: data.targetAmount,
            targetCartons: data.targetCartons,
            startDate: data.dateRange.from,
            endDate: data.dateRange.to,
        };

        await addDoc(collection(db, "targets"), newTarget);
        toast({ title: "Success", description: `Target for ${entityName} has been set.` });
        form.reset({
             level: 'KM',
             dateRange: { from: startOfMonth(new Date()), to: endOfMonth(new Date()) },
             targetAmount: 0,
             targetCartons: 0,
        });

    } catch (error: any) {
        toast({ title: "Error", description: `Failed to set target: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center"><TargetIcon className="mr-2 h-6 w-6 text-primary" /> Set New Target</CardTitle>
        <CardDescription>Define sales targets for different levels of your organization for a specific period.</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label>Target Level</Label>
              <Controller
                name="level"
                control={control}
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="KM">KM (Company Wide)</SelectItem>
                      <SelectItem value="Region">Region</SelectItem>
                      <SelectItem value="Zone">Zone</SelectItem>
                      <SelectItem value="Area">Area</SelectItem>
                      <SelectItem value="Territory">Territory</SelectItem>
                      <SelectItem value="Town">Town</SelectItem>
                      <SelectItem value="SD">Sub-Distributor (SD)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-2">
              <Label>Entity</Label>
              <Controller
                name="entityId"
                control={control}
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value} disabled={isLoading || entities.length === 0 || watchedLevel === 'KM'}>
                    <SelectTrigger><SelectValue placeholder="Select an entity..." /></SelectTrigger>
                    <SelectContent>
                      {entities.map(entity => (
                        <SelectItem key={entity.id} value={entity.id}>{entity.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>Company (Optional)</Label>
                <Controller
                  name="companyId"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger>
                        <Building2 className="mr-2 h-4 w-4" />
                        <SelectValue placeholder="All Companies" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Companies</SelectItem>
                        {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            <div className="space-y-2">
                <Label>Target Period</Label>
                 <Controller
                    name="dateRange"
                    control={control}
                    render={({ field }) => (
                         <Popover>
                            <PopoverTrigger asChild>
                            <Button
                                id="date"
                                variant={"outline"}
                                className={cn("w-full justify-start text-left font-normal", !field.value && "text-muted-foreground")}
                            >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {field.value?.from ? (
                                field.value.to ? (
                                    <>{format(field.value.from, "LLL dd, y")} - {format(field.value.to, "LLL dd, y")}</>
                                ) : (
                                    format(field.value.from, "LLL dd, y")
                                )
                                ) : (
                                <span>Pick a date range</span>
                                )}
                            </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                initialFocus
                                mode="range"
                                defaultMonth={field.value?.from}
                                selected={field.value}
                                onSelect={field.onChange}
                                numberOfMonths={2}
                            />
                            </PopoverContent>
                        </Popover>
                    )}
                 />
                 {errors.dateRange && <p className="text-sm text-destructive">{errors.dateRange.from?.message || errors.dateRange.to?.message}</p>}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             <div className="space-y-2">
                <Label htmlFor="targetAmount">Target Amount (Rs.)</Label>
                <Input id="targetAmount" type="number" {...form.register("targetAmount")} placeholder="e.g., 500000" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="targetCartons">Target Cartons (Qty)</Label>
                <Input id="targetCartons" type="number" {...form.register("targetCartons")} placeholder="e.g., 1000" />
              </div>
          </div>
          {errors.targetAmount && <p className="text-sm text-destructive">{errors.targetAmount.message}</p>}
        </CardContent>
        <CardFooter>
            <Button type="submit" disabled={isSubmitting || isLoading}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Set Target
            </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
