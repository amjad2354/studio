
"use client";
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch } from 'lucide-react';
import type { InventoryReportItem, Product, Store } from '@/types';

// Dummy Data
const dummyProducts: Product[] = [
  { id: 'prod1', name: 'Super Soda', price: 1.5, currentStock: 950, description: 'Refreshing carbonated beverage' },
  { id: 'prod2', name: 'Crispy Chips', price: 2.0, currentStock: 400, description: 'Salty potato chips' },
  { id: 'prod3', name: 'Energy Drink X', price: 3.0, currentStock: 720, description: 'Boosts your energy levels' },
  { id: 'prod4', name: 'Aqua Pure Water', price: 1.0, currentStock: 1180, description: 'Pure bottled water' },
  { id: 'prod5', name: 'Choco Delight Bar', price: 1.25, currentStock: 400, description: 'Rich chocolate bar' },
];

const dummyStores: Store[] = [
  { id: 'store1', name: 'Downtown Warehouse', location: '1 Warehouse Rd' },
  { id: 'store2', name: 'Uptown Storage', location: '2 Storage Ln' },
  { id: 'store3', name: 'Central Depot', location: '3 Depot Ave' },
];

// Generate more diverse inventory items based on products and stores
const initialInventoryItems: InventoryReportItem[] = [];
dummyProducts.forEach(product => {
    dummyStores.forEach((store, index) => {
        // Distribute stock somewhat realistically or randomly
        let stock = 0;
        if (product.id === 'prod1') stock = store.id === 'store1' ? 600 : (store.id === 'store2' ? 350 : 0);
        else if (product.id === 'prod2') stock = store.id === 'store1' ? 150 : (store.id === 'store2' ? 250 : 0);
        else if (product.id === 'prod3') stock = store.id === 'store1' ? 400 : (store.id === 'store3' ? 320 : 0);
        else if (product.id === 'prod4') stock = store.id === 'store2' ? 700 : (store.id === 'store3' ? 480 : 0);
        else if (product.id === 'prod5') stock = store.id === 'store1' ? 100 : (store.id === 'store2' ? 150 : (store.id === 'store3' ? 150 : 0));
        
        if (stock > 0) {
            initialInventoryItems.push({
                productId: product.id,
                productName: product.name,
                storeId: store.id,
                storeName: store.name,
                stock: stock
            });
        }
    });
});


export default function InventoryReportTab() {
  const [inventoryItems, setInventoryItems] = useState<InventoryReportItem[]>(initialInventoryItems);
  const [isLoading, setIsLoading] = useState(false);

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><PackageSearch className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading inventory report...</p></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl font-headline flex items-center">
          <PackageSearch className="mr-2 h-5 w-5 text-primary" /> Current Inventory Levels
        </CardTitle>
      </CardHeader>
      <CardContent>
        {inventoryItems.length === 0 ? (
          <p className="text-muted-foreground">No inventory data available.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Name</TableHead>
                  <TableHead>Store Name</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventoryItems.map((item, index) => (
                  <TableRow key={`${item.productId}-${item.storeId}-${index}`}>
                    <TableCell className="font-medium">{item.productName}</TableCell>
                    <TableCell>{item.storeName}</TableCell>
                    <TableCell className="text-right">{item.stock} units</TableCell>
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
