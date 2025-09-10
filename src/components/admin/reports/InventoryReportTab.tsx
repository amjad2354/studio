
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch, Loader2, Download, Search } from 'lucide-react';
import type { Product } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

interface InventoryReportTabProps {
  storeId: string;
}

export default function InventoryReportTab({ storeId }: InventoryReportTabProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!currentUser || !storeId) return;

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const productsQuery = query(
          collection(db, "products"),
          where("assignedStoreId", "==", storeId)
        );
        const productsSnapshot = await getDocs(productsQuery);
        const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        fetchedProducts.sort((a, b) => a.name.localeCompare(b.name));
        setProducts(fetchedProducts);
      } catch (error) {
        console.error("Error fetching products for report:", error);
        toast({ title: "Error", description: "Could not fetch product inventory for this store.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser, storeId]);

  const filteredProducts = products.filter(product => {
    return product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
           (product.sku || '').toLowerCase().includes(searchTerm.toLowerCase());
  });

  const handleDownloadPdf = () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    addReportHeader(doc, 'Inventory Report');

    (doc as any).autoTable({
        head: [['S.No.', 'Product Name', 'SKU', 'Piece Price (Rs.)', 'Carton Price (Rs.)', 'Pcs/Carton', 'Stock (Cartons)', 'Stock (Pieces)']],
        body: filteredProducts.map((p, i) => {
            const piecesPerCarton = p.piecesPerCarton || 1;
            const stockInCartons = Math.floor(p.currentStock / piecesPerCarton);
            const stockInPieces = p.currentStock % piecesPerCarton;
            return [
                i + 1,
                p.name,
                p.sku || '-',
                (p.pricePerPiece || 0).toFixed(2),
                (p.pricePerCarton || 0).toFixed(2),
                p.piecesPerCarton || '-',
                stockInCartons,
                stockInPieces
            ]
        }),
        startY: 35,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        columnStyles: {
            0: { cellWidth: 10 },
        },
        didDrawPage: () => addReportFooter(doc),
    });

    addReportFooter(doc);
    doc.save('Inventory_Report.pdf');
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><Loader2 className="w-10 h-10 animate-pulse text-primary" /> <p className="ml-2">Loading inventory report...</p></div>;
  }

  return (
    <Card id="inventory-report-card">
      <CardHeader>
        <div className="flex justify-between items-start no-print">
          <div>
            <CardTitle className="text-xl font-headline flex items-center">
              <PackageSearch className="mr-2 h-5 w-5 text-primary" /> Product Stock Levels
            </CardTitle>
            <CardDescription>Overview of stock for products in the selected store.</CardDescription>
          </div>
          <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline" disabled={filteredProducts.length === 0}>
            <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 no-print">
            <Input 
                placeholder="Search by product name or SKU..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                leftIcon={Search}
            />
        </div>
      </CardHeader>
      <CardContent>
        {filteredProducts.length === 0 ? (
          <p className="text-muted-foreground text-center py-6">No products found for this store.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Name</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead className="text-right">Piece Price</TableHead>
                  <TableHead className="text-right">Carton Price</TableHead>
                  <TableHead className="text-right">Pieces/Carton</TableHead>
                  <TableHead className="text-right">Stock (Cartons)</TableHead>
                  <TableHead className="text-right">Stock (Pieces)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.map((product) => {
                  const piecesPerCarton = product.piecesPerCarton || 1;
                  const stockInCartons = Math.floor(product.currentStock / piecesPerCarton);
                  const stockInPieces = product.currentStock % piecesPerCarton;
                  const lowStockThresholdCartons = 5;
                  const mediumStockThresholdCartons = 10;
                  
                  const stockLevelClass = stockInCartons < lowStockThresholdCartons ? 'text-destructive' : 
                                          stockInCartons < mediumStockThresholdCartons ? 'text-orange-500' : 
                                          'text-green-600';

                  return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell>{product.sku || '-'}</TableCell>
                      <TableCell className="text-right">Rs. {(product.pricePerPiece || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {(product.pricePerCarton || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">{product.piecesPerCarton || '-'}</TableCell>
                      <TableCell className={`text-right font-semibold ${stockLevelClass}`}>
                        {stockInCartons}
                      </TableCell>
                      <TableCell className={`text-right font-semibold ${stockLevelClass}`}>
                        {stockInPieces}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
