
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch, Loader2 } from 'lucide-react';
import type { Product } from '@/types';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

// This report shows global stock for each product, consistent with ProductManagement.
// For per-store inventory, a more complex data model (e.g., an "inventory" collection or map on store object) would be needed.
export default function InventoryReportTab() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const fetchProducts = async () => {
      setIsLoading(true);
      try {
        const productsQuery = query(collection(db, "products"), orderBy("name"));
        const productsSnapshot = await getDocs(productsQuery);
        const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        setProducts(fetchedProducts);
      } catch (error) {
        console.error("Error fetching products for report:", error);
        toast({ title: "Error", description: "Could not fetch product inventory.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchProducts();
  }, [toast]);

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading inventory report...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl font-headline flex items-center">
          <PackageSearch className="mr-2 h-5 w-5 text-primary" /> Current Product Stock Levels
        </CardTitle>
        <CardDescription>Overview of current stock for all products.</CardDescription>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <p className="text-muted-foreground text-center py-6">No product inventory data available.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Price (Rs.)</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.name}</TableCell>
                    <TableCell className="max-w-xs truncate">{product.description || '-'}</TableCell>
                    <TableCell className="text-right">{product.price.toFixed(2)}</TableCell>
                    <TableCell className={`text-right font-semibold ${product.currentStock < 50 ? 'text-destructive' : (product.currentStock < 200 ? 'text-orange-500' : 'text-green-600')}`}>
                      {product.currentStock} units
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
