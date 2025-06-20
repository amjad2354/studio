
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch, Loader2, Landmark } from 'lucide-react';
import type { Product } from '@/types';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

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
          <PackageSearch className="mr-2 h-5 w-5 text-primary" /> Product Stock Levels
        </CardTitle>
        <CardDescription>Overview of stock for products in their assigned stores.</CardDescription>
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
                  <TableHead>SKU</TableHead>
                  <TableHead>Assigned Store</TableHead>
                  <TableHead className="text-right">Price (Rs.)</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                  <TableHead>Unit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.name}</TableCell>
                    <TableCell>{product.sku || '-'}</TableCell>
                    <TableCell>
                        <div className="flex items-center">
                            <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                            {product.assignedStoreName || product.assignedStoreId}
                        </div>
                    </TableCell>
                    <TableCell className="text-right">{product.price.toFixed(2)}</TableCell>
                    <TableCell className={`text-right font-semibold ${product.currentStock < 50 ? 'text-destructive' : (product.currentStock < 200 ? 'text-orange-500' : 'text-green-600')}`}>
                      {product.currentStock}
                    </TableCell>
                    <TableCell>{product.unitOfMeasure || '-'}</TableCell>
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
