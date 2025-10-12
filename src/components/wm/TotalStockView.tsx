
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Archive } from 'lucide-react';

export default function TotalStockView() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <Archive className="mr-2" /> Total Stock Received
        </CardTitle>
        <CardDescription>
          Detailed view of all stock currently in the warehouse.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">Detailed report for Total Stock will be available here.</p>
      </CardContent>
    </Card>
  );
}
