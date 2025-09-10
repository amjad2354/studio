
"use client";
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Package, FileText } from 'lucide-react';
import ProductListTab from './ProductListTab';
import CompanyInvoiceManagement from './CompanyInvoiceManagement';

export default function ProductManagement() {
  return (
    <Tabs defaultValue="products" className="w-full">
      <TabsList className="grid w-full grid-cols-2 mb-6">
        <TabsTrigger value="products" className="flex items-center gap-2">
          <Package className="h-4 w-4" /> Product List
        </TabsTrigger>
        <TabsTrigger value="invoices" className="flex items-center gap-2">
          <FileText className="h-4 w-4" /> Company Invoices
        </TabsTrigger>
      </TabsList>
      <TabsContent value="products">
        <ProductListTab />
      </TabsContent>
      <TabsContent value="invoices">
        <CompanyInvoiceManagement />
      </TabsContent>
    </Tabs>
  );
}
