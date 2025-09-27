
"use client";
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Undo2, Building } from 'lucide-react';
import ReturnManagement from './ReturnManagement';
import CompanyReturnManagement from './CompanyReturnManagement';

export default function ReturnsDashboard() {
  return (
    <Tabs defaultValue="sd-returns" className="w-full">
      <TabsList className="grid w-full grid-cols-2 mb-6">
        <TabsTrigger value="sd-returns" className="flex items-center gap-2">
          <Undo2 className="h-4 w-4" /> Returns from SD
        </TabsTrigger>
        <TabsTrigger value="company-returns" className="flex items-center gap-2">
          <Building className="h-4 w-4" /> Returns to Company
        </TabsTrigger>
      </TabsList>
      <TabsContent value="sd-returns">
        <ReturnManagement />
      </TabsContent>
      <TabsContent value="company-returns">
        <CompanyReturnManagement />
      </TabsContent>
    </Tabs>
  );
}
