
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingCart, Truck, BarChart3, UserCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const StatCard = ({ title, value, icon: Icon }: { title: string; value: string | number; icon: React.ElementType }) => (
  <Card className="shadow-md hover:shadow-lg transition-shadow">
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-bold">{value}</div>
    </CardContent>
  </Card>
);

export default function DistributorOverview() {
  const { currentUser } = useAuth();

  // Dummy stats for demonstration
  const stats = {
    myShopsCount: 5,
    deliveriesToday: 2,
    totalOutstanding: 475.50,
  };

  return (
    <Card className="shadow-xl">
      <CardHeader>
        <CardTitle className="text-3xl font-headline flex items-center">
          <UserCircle className="mr-3 h-8 w-8 text-primary" /> Welcome, {currentUser?.displayName || 'Distributor'}!
        </CardTitle>
        <CardDescription>Your personal dashboard for managing deliveries and shops.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <StatCard title="My Assigned Shops" value={stats.myShopsCount} icon={ShoppingCart} />
          <StatCard title="Deliveries Today" value={stats.deliveriesToday} icon={Truck} />
          <StatCard title="Total Outstanding from My Shops" value={`Rs. ${stats.totalOutstanding.toFixed(2)}`} icon={BarChart3} />
        </div>
        <Card className="mt-6 shadow-md">
            <CardHeader>
                <CardTitle className="text-xl font-headline">Quick Actions</CardTitle>
                 <CardDescription>Common tasks at your fingertips (links are illustrative).</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-4">
                <button className="p-3 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors text-sm">
                    Record New Delivery
                </button>
                 <button className="p-3 bg-accent text-accent-foreground rounded-md hover:bg-accent/90 transition-colors text-sm">
                    View My Shops
                </button>
                 <button className="p-3 bg-secondary text-secondary-foreground rounded-md hover:bg-secondary/80 transition-colors text-sm">
                    Check Delivery Log
                </button>
            </CardContent>
        </Card>
      </CardContent>
    </Card>
  );
}
