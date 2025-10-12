
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TrendingUp } from 'lucide-react';

export default function CumulativeSalesView() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <TrendingUp className="mr-2" /> Cumulative Sales
        </CardTitle>
        <CardDescription>
          Detailed report of all-time sales from this warehouse.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">Detailed report for Cumulative Sales will be available here.</p>
      </CardContent>
    </Card>
  );
}
