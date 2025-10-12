
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowDownToDot } from 'lucide-react';

export default function ReceivedStockView() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <ArrowDownToDot className="mr-2" /> Today's Received Stock
        </CardTitle>
        <CardDescription>
          Detailed report of all stock received into the warehouse today.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">Detailed report for Received Stock will be available here.</p>
      </CardContent>
    </Card>
  );
}
