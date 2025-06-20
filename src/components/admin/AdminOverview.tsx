
"use client";
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Users, Package, ShoppingCart, Landmark, Activity, DollarSign } from 'lucide-react';
import { collection, getCountFromServer } from 'firebase/firestore';
import { db } from '@/lib/firebase';

interface OverviewStats {
  products: number;
  distributors: number;
  shops: number;
  stores: number;
  // deliveries: number; // Example for future
  // totalRevenue: number; // Example for future
}

const StatCard = ({ title, value, icon: Icon, description }: { title: string; value: string | number; icon: React.ElementType; description?: string }) => (
  <Card className="shadow-md hover:shadow-lg transition-shadow">
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-bold">{value}</div>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </CardContent>
  </Card>
);

export default function AdminOverview() {
  const [stats, setStats] = useState<OverviewStats>({
    products: 5, // Default dummy values
    distributors: 3,
    shops: 8,
    stores: 3,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      setIsLoading(true);
      try {
        const productsSnap = await getCountFromServer(collection(db, "products"));
        // Assuming 'users' collection stores distributors with role 'distributor'
        // This is a simplification; a more robust approach might query where role == 'distributor'
        // For now, we'll use a placeholder for distributor count or fetch all users if no specific 'distributors' collection
        const usersSnap = await getCountFromServer(collection(db, "users")); // This counts all users
        const shopsSnap = await getCountFromServer(collection(db, "shops"));
        const storesSnap = await getCountFromServer(collection(db, "stores"));
        
        setStats({
          products: productsSnap.data().count,
          distributors: usersSnap.data().count, // Placeholder: using total users as distributor count
          shops: shopsSnap.data().count,
          stores: storesSnap.data().count,
        });
      } catch (error) {
        console.error("Error fetching admin overview stats:", error);
        // Keep dummy values if fetch fails
      }
      setIsLoading(false);
    };

    // fetchStats(); // Uncomment to fetch live data from Firestore
    // For now, using dummy data directly to avoid Firestore reads during prototyping if not set up
    setIsLoading(false); 
  }, []);


  return (
    <Card className="shadow-xl">
      <CardHeader>
        <CardTitle className="text-3xl font-headline flex items-center">
          <Activity className="mr-3 h-8 w-8 text-primary" /> Admin Dashboard Overview
        </CardTitle>
        <CardDescription>A quick glance at your StockFlow operations.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <p>Loading overview data...</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Products" value={stats.products} icon={Package} description="Number of unique products" />
            <StatCard title="Registered Distributors" value={stats.distributors} icon={Users} description="Total distributor accounts" />
            <StatCard title="Managed Shops" value={stats.shops} icon={ShoppingCart} description="Shops receiving deliveries" />
            <StatCard title="Available Stores" value={stats.stores} icon={Landmark} description="Warehouses / Storage units" />
          </div>
        )}
        
        <Card className="mt-6 shadow-md">
            <CardHeader>
                <CardTitle className="text-xl font-headline">Key Metrics (Sample)</CardTitle>
                <CardDescription>Illustrative data points of system activity.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-4">
                <div className="p-4 bg-muted/30 rounded-lg">
                    <h4 className="font-semibold text-primary">Deliveries Today: 12</h4>
                    <p className="text-sm text-muted-foreground">Represents ongoing field activity.</p>
                </div>
                <div className="p-4 bg-muted/30 rounded-lg">
                    <h4 className="font-semibold text-accent">Total Sales (Month): Rs. 15,230.50</h4>
                    <p className="text-sm text-muted-foreground">Aggregated from completed deliveries.</p>
                </div>
                 <div className="p-4 bg-muted/30 rounded-lg">
                    <h4 className="font-semibold text-destructive">Stock Alerts: 3</h4>
                    <p className="text-sm text-muted-foreground">Products running low on stock.</p>
                </div>
                <div className="p-4 bg-muted/30 rounded-lg">
                    <h4 className="font-semibold" style={{color: 'hsl(var(--chart-4))'}}>Pending Assignments: 2</h4>
                    <p className="text-sm text-muted-foreground">Distributors awaiting area assignments.</p>
                </div>
            </CardContent>
        </Card>

      </CardContent>
    </Card>
  );
}
