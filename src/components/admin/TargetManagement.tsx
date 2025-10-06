
"use client";
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Target, Globe, Locate, Milestone, MapPin, ShoppingCart, PlusCircle, ListChecks, Building2 } from 'lucide-react';
import RegionManagement from './RegionManagement';
import ZoneManagement from './ZoneManagement';
import TerritoryManagement from './TerritoryManagement';
import AreaManagement from './AreaManagement';
import TargetSetting from './TargetSetting';
import TargetList from './TargetList';
import TownManagement from './TownManagement';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Company } from '@/types';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '../ui/label';

export default function TargetManagement() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchCompanies = async () => {
      setIsLoading(true);
      try {
        const companiesSnap = await getDocs(collection(db, 'companies'));
        setCompanies(companiesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Company)));
      } catch (error) {
        console.error("Failed to fetch companies", error);
      }
      setIsLoading(false);
    }
    fetchCompanies();
  }, []);

  return (
    <Tabs defaultValue="list" className="w-full">
      <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8 mb-6">
        <TabsTrigger value="list" className="flex items-center gap-2"><ListChecks className="h-4 w-4" /> View Targets</TabsTrigger>
        <TabsTrigger value="set-target" className="flex items-center gap-2"><PlusCircle className="h-4 w-4" /> Set Target</TabsTrigger>
        <TabsTrigger value="regions" className="flex items-center gap-2"><Globe className="h-4 w-4" /> Regions</TabsTrigger>
        <TabsTrigger value="zones" className="flex items-center gap-2"><Locate className="h-4 w-4" /> Zones</TabsTrigger>
        <TabsTrigger value="areas" className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Areas</TabsTrigger>
        <TabsTrigger value="territories" className="flex items-center gap-2"><Milestone className="h-4 w-4" /> Territories</TabsTrigger>
        <TabsTrigger value="towns" className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Towns</TabsTrigger>
        <TabsTrigger value="sds" className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" /> SDs</TabsTrigger>
      </TabsList>
      
      <TabsContent value="list">
         <Card className="mb-6">
            <CardContent className="pt-6">
                <div className="max-w-xs space-y-2">
                    <Label htmlFor="company-filter-targets">Filter by Company</Label>
                    <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId} disabled={isLoading}>
                        <SelectTrigger id="company-filter-targets">
                            <Building2 className="mr-2 h-4 w-4" />
                            <SelectValue placeholder="All Companies" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Companies</SelectItem>
                            {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
            </CardContent>
        </Card>
        <TargetList companyId={selectedCompanyId} />
      </TabsContent>
      <TabsContent value="set-target">
        <TargetSetting />
      </TabsContent>
      <TabsContent value="regions">
        <RegionManagement />
      </TabsContent>
      <TabsContent value="zones">
        <ZoneManagement />
      </TabsContent>
      <TabsContent value="areas">
        <AreaManagement />
      </TabsContent>
      <TabsContent value="territories">
        <TerritoryManagement />
      </TabsContent>
      <TabsContent value="towns">
        <TownManagement />
      </TabsContent>
      <TabsContent value="sds">
        <p className="p-4 text-muted-foreground">SD Management can be found in its dedicated section in the main navigation.</p>
      </TabsContent>
    </Tabs>
  );
}
