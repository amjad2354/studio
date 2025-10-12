
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart } from 'lucide-react';

export default function DispatchedStockView() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <ShoppingCart className="mr-2" /> Today's Dispatched Stock
        </CardTitle>
        <CardDescription>
          Detailed report of all stock dispatched from the warehouse today.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">Detailed report for Dispatched Stock will be available here.</p>
      </CardContent>
    </Card>
  );
}
