
"use client";
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FileText, PackageSearch, Truck, DollarSign } from 'lucide-react';
import InventoryReportTab from './reports/InventoryReportTab';
import DeliveryReportTab from './reports/DeliveryReportTab';
import PaymentReportTab from './reports/PaymentReportTab';

export default function AdminReportsView() {
  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <FileText className="mr-2 h-6 w-6 text-primary" /> System Reports
        </CardTitle>
        <CardDescription>Analyze inventory, deliveries, and financial data.</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="inventory" className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-6">
            <TabsTrigger value="inventory" className="flex items-center gap-2">
              <PackageSearch className="h-4 w-4" /> Inventory
            </TabsTrigger>
            <TabsTrigger value="deliveries" className="flex items-center gap-2">
              <Truck className="h-4 w-4" /> Deliveries
            </TabsTrigger>
            <TabsTrigger value="payments" className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" /> Payments
            </TabsTrigger>
          </TabsList>
          <TabsContent value="inventory">
            <InventoryReportTab />
          </TabsContent>
          <TabsContent value="deliveries">
            <DeliveryReportTab />
          </TabsContent>
          <TabsContent value="payments">
            <PaymentReportTab />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
