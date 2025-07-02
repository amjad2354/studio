
"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch, Loader2, Landmark, Download } from 'lucide-react';
import type { Product, Store } from '@/types';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';

export default function InventoryReportTab() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { currentUser } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStore, setSelectedStore] = useState('all');

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const productsQuery = query(collection(db, "products"), orderBy("name"));
        const productsSnapshot = await getDocs(productsQuery);
        const fetchedProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        setProducts(fetchedProducts);

        const storesSnapshot = await getDocs(collection(db, "stores"));
        const fetchedStores = storesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
        setStores(fetchedStores);

      } catch (error) {
        console.error("Error fetching products for report:", error);
        toast({ title: "Error", description: "Could not fetch product inventory.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (product.sku || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStore = selectedStore === 'all' || product.assignedStoreId === selectedStore;
    return matchesSearch && matchesStore;
  });

  const handleDownloadPdf = () => {
    const input = document.getElementById('inventory-report-card');
    if (input) {
      const elementsToHide = input.querySelectorAll('.no-print');
      elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');

      const header = document.createElement('div');
      header.className = 'text-center p-4';
      header.innerHTML = `
        <h1 class="text-2xl font-bold">Laraib Traders</h1>
        <p class="text-sm">Contact: 0341-3551934</p>
      `;
      input.prepend(header);

      html2canvas(input, { scale: 2, useCORS: true }).then((canvas) => {
        header.remove();
        elementsToHide.forEach(el => (el as HTMLElement).style.display = '');

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgProps = pdf.getImageProperties(imgData);
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

        const pageCount = pdf.internal.getNumberOfPages();
        const date = new Date();
        const footerText1 = `Generated on: ${date.toLocaleString()}`;
        const footerText2 = "This is a system-generated document.";

        for (let i = 1; i <= pageCount; i++) {
            pdf.setPage(i);
            const pageSize = pdf.internal.pageSize;
            const pgWidth = pageSize.getWidth();
            const pgHeight = pageSize.getHeight();
            pdf.setFontSize(8);
            pdf.setTextColor(150);
            pdf.text(footerText1, 14, pgHeight - 10);
            pdf.text(footerText2, pgWidth / 2, pgHeight - 10, { align: 'center' });
        }

        pdf.save('Inventory_Report.pdf');
      });
    }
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
            <CardDescription>Overview of stock for products in their assigned stores.</CardDescription>
          </div>
          <Button id="download-pdf-button" onClick={handleDownloadPdf} size="sm" variant="outline">
            <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 no-print">
            <Input 
                placeholder="Search by product name or SKU..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
            />
            <Select value={selectedStore} onValueChange={setSelectedStore}>
                <SelectTrigger>
                    <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                    <SelectValue placeholder="Filter by store" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Stores</SelectItem>
                    {stores.map(store => (
                        <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
      </CardHeader>
      <CardContent>
        {filteredProducts.length === 0 ? (
          <p className="text-muted-foreground text-center py-6">No products found matching your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Name</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Assigned Store</TableHead>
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
                      <TableCell>
                          <div className="flex items-center">
                              <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                              {product.assignedStoreName || product.assignedStoreId}
                          </div>
                      </TableCell>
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
