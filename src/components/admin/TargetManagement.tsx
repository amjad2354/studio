
"use client";
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Target, Globe, Locate, Milestone, MapPin, ShoppingCart, PlusCircle, ListChecks } from 'lucide-react';
import RegionManagement from './RegionManagement';
import ZoneManagement from './ZoneManagement';
import TerritoryManagement from './TerritoryManagement';
import AreaManagement from './AreaManagement';
import TargetSetting from './TargetSetting';
import TargetList from './TargetList';

export default function TargetManagement() {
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
        <TargetList />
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
        {/* For now, towns will show AreaManagement. This can be changed later. */}
        <AreaManagement />
      </TabsContent>
      <TabsContent value="sds">
        <p className="p-4 text-muted-foreground">SD Management can be found in its dedicated section in the main navigation.</p>
      </TabsContent>
    </Tabs>
  );
}
