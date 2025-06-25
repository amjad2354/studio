
"use client";
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FileText, PackageSearch, ShoppingBag, DollarSign, BarChart, Truck } from 'lucide-react';
import InventoryReportTab from './reports/InventoryReportTab';
import OrderReportTab from './reports/OrderReportTab';
import PaymentReportTab from './reports/PaymentReportTab';
import LoadPassReportTab from './reports/LoadPassReportTab';
import BillingReportTab from './reports/BillingReportTab';

export default function AdminReportsView() {
  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <FileText className="mr-2 h-6 w-6 text-primary" /> System Reports
        </CardTitle>
        <CardDescription>Analyze inventory, orders, and financial data.</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="inventory" className="w-full">
          <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-5 mb-6">
            <TabsTrigger value="inventory" className="flex items-center gap-2">
              <PackageSearch className="h-4 w-4" /> Inventory
            </TabsTrigger>
            <TabsTrigger value="orders" className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" /> Orders
            </TabsTrigger>
            <TabsTrigger value="payments" className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" /> Payments
            </TabsTrigger>
             <TabsTrigger value="loadpass" className="flex items-center gap-2">
              <Truck className="h-4 w-4" /> Load Pass
            </TabsTrigger>
            <TabsTrigger value="billing" className="flex items-center gap-2">
              <BarChart className="h-4 w-4" /> Billing
            </TabsTrigger>
          </TabsList>
          <TabsContent value="inventory">
            <InventoryReportTab />
          </TabsContent>
          <TabsContent value="orders">
            <OrderReportTab />
          </TabsContent>
          <TabsContent value="payments">
            <PaymentReportTab />
          </TabsContent>
          <TabsContent value="loadpass">
            <LoadPassReportTab />
          </TabsContent>
           <TabsContent value="billing">
            <BillingReportTab />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
