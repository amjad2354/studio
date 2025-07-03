
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch, Loader2, Download } from 'lucide-react';
import type { Product } from '@/types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';

interface InventoryReportTabProps {
  storeId: string;
}

const addHeader = (doc: jsPDF, title: string) => {
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Laraib Traders', doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Contact: 0341-3551934', doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, doc.internal.pageSize.getWidth() / 2, 27, { align: 'center' });
};

const addFooter = (doc: jsPDF) => {
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const pageSize = doc.internal.pageSize;
      const pgWidth = pageSize.getWidth();
      const pgHeight = pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, pgHeight - 10);
      doc.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - 10, { align: 'right' });
    }
};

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
    addHeader(doc, 'Inventory Report');

    (doc as any).autoTable({
        head: [['S.No.', 'Product Name', 'SKU', 'Piece Price (Rs.)', 'Box Price (Rs.)', 'Pcs/Box', 'Stock (Boxes)', 'Stock (Pieces)']],
        body: filteredProducts.map((p, i) => {
            const piecesPerBox = p.piecesPerBox || 1;
            const stockInBoxes = Math.floor(p.currentStock / piecesPerBox);
            const stockInPieces = p.currentStock % piecesPerBox;
            return [
                i + 1,
                p.name,
                p.sku || '-',
                (p.pricePerPiece || 0).toFixed(2),
                (p.pricePerBox || 0).toFixed(2),
                p.piecesPerBox || '-',
                stockInBoxes,
                stockInPieces
            ]
        }),
        startY: 35,
        headStyles: { fontStyle: 'bold', fillColor: [227, 235, 244] },
        columnStyles: {
            0: { cellWidth: 10 },
            3: { halign: 'right' },
            4: { halign: 'right' },
            5: { halign: 'right' },
            6: { halign: 'right' },
            7: { halign: 'right' },
        },
    });

    addFooter(doc);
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
                  <TableHead className="text-right">Box Price</TableHead>
                  <TableHead className="text-right">Pieces/Box</TableHead>
                  <TableHead className="text-right">Stock (Boxes)</TableHead>
                  <TableHead className="text-right">Stock (Pieces)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.map((product) => {
                  const piecesPerBox = product.piecesPerBox || 1;
                  const stockInBoxes = Math.floor(product.currentStock / piecesPerBox);
                  const stockInPieces = product.currentStock % piecesPerBox;
                  const lowStockThresholdBoxes = 5;
                  const mediumStockThresholdBoxes = 10;
                  
                  const stockLevelClass = stockInBoxes < lowStockThresholdBoxes ? 'text-destructive' : 
                                          stockInBoxes < mediumStockThresholdBoxes ? 'text-orange-500' : 
                                          'text-green-600';

                  return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell>{product.sku || '-'}</TableCell>
                      <TableCell className="text-right">Rs. {(product.pricePerPiece || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {(product.pricePerBox || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">{product.piecesPerBox || '-'}</TableCell>
                      <TableCell className={`text-right font-semibold ${stockLevelClass}`}>
                        {stockInBoxes}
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
