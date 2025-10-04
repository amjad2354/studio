"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Info } from 'lucide-react';

export default function CompanyOrdersGeneration() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Company Orders Generation</CardTitle>
        <CardDescription>This section is under construction.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center justify-center h-64 text-center text-muted-foreground bg-muted/50 rounded-lg">
            <Info className="h-12 w-12 mb-4" />
            <p className="text-lg font-semibold">Coming Soon</p>
            <p>This feature for generating company orders is currently being developed.</p>
        </div>
      </CardContent>
    </Card>
  );
}
