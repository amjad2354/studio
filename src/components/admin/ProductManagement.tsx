"use client";
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Package, FileText, ShoppingCart } from 'lucide-react';
import ProductListTab from './ProductListTab';
import CompanyInvoiceManagement from './CompanyInvoiceManagement';
import PurchaseOrderManagement from './PurchaseOrderManagement';
import CompanyOrdersGeneration from './CompanyOrdersGeneration';

export default function ProductManagement() {
  return (
    <Tabs defaultValue="products" className="w-full">
      <TabsList className="grid w-full grid-cols-4 mb-6">
        <TabsTrigger value="products" className="flex items-center gap-2">
          <Package className="h-4 w-4" /> Product List
        </TabsTrigger>
        <TabsTrigger value="invoices" className="flex items-center gap-2">
          <FileText className="h-4 w-4" /> Company Invoices
        </TabsTrigger>
        <TabsTrigger value="purchase-orders" className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" /> Purchase Orders
        </TabsTrigger>
        <TabsTrigger value="company-orders-generation" className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" /> Company Orders Generation
        </TabsTrigger>
      </TabsList>
      <TabsContent value="products">
        <ProductListTab />
      </TabsContent>
      <TabsContent value="invoices">
        <CompanyInvoiceManagement />
      </TabsContent>
      <TabsContent value="purchase-orders">
        <PurchaseOrderManagement />
      </TabsContent>
      <TabsContent value="company-orders-generation">
        <CompanyOrdersGeneration />
      </TabsContent>
    </Tabs>
  );
}
