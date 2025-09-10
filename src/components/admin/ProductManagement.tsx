
"use client";
import React, { useState, useEffect } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Edit3, Trash2, PackageSearch, PackagePlus, Package, Loader2, Landmark, Search, Building2, AlertTriangle } from 'lucide-react';
import type { Product, Store, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, doc, updateDoc, query, where, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const productSchema = z.object({
  name: z.string().min(2, "Product name must be at least 2 characters"),
  pricePerPiece: z.coerce.number().positive("Price must be a positive number"),
  pricePerCarton: z.coerce.number().positive("Price must be a positive number"),
  description: z.string().optional(),
  category: z.string().min(1, "Category is required").optional(),
  sku: z.string().min(1, "SKU is required").optional(),
  unitOfMeasure: z.string().min(1, "Unit of Measure is required").optional(),
  piecesPerCarton: z.coerce.number().int().positive("Pieces per carton must be a positive number"),
  assignedStoreId: z.string().min(1, "An assigned store is required"),
  companyId: z.string().min(1, "A company must be selected"),
});

type ProductFormValues = z.infer<typeof productSchema>;

export default function ProductManagement() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      pricePerPiece: 0,
      pricePerCarton: 0,
      description: "",
      category: "",
      sku: "",
      unitOfMeasure: "",
      piecesPerCarton: 1,
      assignedStoreId: "",
      companyId: "",
    },
  });

  const { watch, setValue } = form;
  const pricePerPiece = watch("pricePerPiece");
  const piecesPerCarton = watch("piecesPerCarton");

  useEffect(() => {
    if (pricePerPiece > 0 && piecesPerCarton > 0) {
      setValue("pricePerCarton", pricePerPiece * piecesPerCarton);
    } else {
      setValue("pricePerCarton", 0);
    }
  }, [pricePerPiece, piecesPerCarton, setValue]);


  const fetchData = async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [productSnapshot, storeSnapshot, companySnapshot] = await Promise.all([
          getDocs(collection(db, "products")),
          getDocs(collection(db, "stores")),
          getDocs(collection(db, "companies"))
      ]);

      const productList = productSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      setProducts(productList);

      const storeList = storeSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Store));
      setStores(storeList);
      
      const companyList = companySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company));
      setCompanies(companyList);

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch products, stores, or companies.", variant: "destructive" });
    }
    setIsLoading(false);
  };
  
  useEffect(() => {
    fetchData();
  }, [toast, currentUser]);

  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (product.sku || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const onSubmit: SubmitHandler<ProductFormValues> = async (data) => {
    setIsSubmitting(true);
    const selectedStore = stores.find(s => s.id === data.assignedStoreId);
    if (!selectedStore) {
        toast({ title: "Error", description: "Selected store not found.", variant: "destructive"});
        setIsSubmitting(false);
        return;
    }
    const selectedCompany = companies.find(c => c.id === data.companyId);
    if (!selectedCompany) {
        toast({ title: "Error", description: "Selected company not found.", variant: "destructive"});
        setIsSubmitting(false);
        return;
    }

    try {
      if (editingProduct) {
         const productData: Omit<Product, 'id' | 'currentStock'> = {
            name: data.name,
            pricePerPiece: data.pricePerPiece,
            pricePerCarton: data.pricePerCarton,
            description: data.description || '',
            category: data.category || '',
            sku: data.sku || '',
            unitOfMeasure: data.unitOfMeasure || '',
            piecesPerCarton: data.piecesPerCarton,
            assignedStoreId: data.assignedStoreId,
            assignedStoreName: selectedStore.name,
            companyId: data.companyId,
            companyName: selectedCompany.name,
        };
        const productDocRef = doc(db, "products", editingProduct.id);
        await updateDoc(productDocRef, productData as any);
        toast({ title: "Success", description: "Product updated successfully." });
      } else {
        const productData: Omit<Product, 'id'> = {
          name: data.name,
          pricePerPiece: data.pricePerPiece,
          pricePerCarton: data.pricePerCarton,
          currentStock: 0, // Initial stock is always 0
          description: data.description || '',
          category: data.category || '',
          sku: data.sku || '',
          unitOfMeasure: data.unitOfMeasure || '',
          piecesPerCarton: data.piecesPerCarton,
          assignedStoreId: data.assignedStoreId,
          assignedStoreName: selectedStore.name,
          companyId: data.companyId,
          companyName: selectedCompany.name,
        };
        const q = query(collection(db, "products"), where("sku", "==", productData.sku));
        const existingSku = await getDocs(q);
        if (!existingSku.empty) {
            toast({ title: "Error", description: `Product with SKU "${productData.sku}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        await addDoc(collection(db, "products"), productData);
        toast({ title: "Success", description: "Product added successfully." });
      }
      form.reset();
      setEditingProduct(null);
      setIsDialogOpen(false);
      fetchData(); // Refresh data
    } catch (error) {
      console.error("Error saving product:", error);
      toast({ title: "Error", description: "Could not save product.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    form.reset({
      name: product.name,
      pricePerPiece: product.pricePerPiece,
      pricePerCarton: product.pricePerCarton,
      description: product.description || "",
      category: product.category || "",
      sku: product.sku || "",
      unitOfMeasure: product.unitOfMeasure || "",
      piecesPerCarton: product.piecesPerCarton || 1,
      assignedStoreId: product.assignedStoreId,
      companyId: product.companyId,
    });
    setIsDialogOpen(true);
  };

  const handleResetAllStock = async () => {
    setIsSubmitting(true);
    try {
        const productsSnapshot = await getDocs(collection(db, "products"));
        const batch = writeBatch(db);
        
        productsSnapshot.docs.forEach(productDoc => {
            const productRef = doc(db, "products", productDoc.id);
            batch.update(productRef, { currentStock: 0 });
        });
        
        await batch.commit();
        toast({ title: "Success", description: "Stock for all products has been reset to zero." });
        fetchData(); // Refresh the view
    } catch (error) {
        console.error("Error resetting stock:", error);
        toast({ title: "Error", description: "Could not reset stock for all products.", variant: "destructive" });
    }
    setIsSubmitting(false);
    setIsResetDialogOpen(false);
  };

  const openAddDialog = () => {
    setEditingProduct(null);
    form.reset({
      name: "",
      pricePerPiece: 0,
      pricePerCarton: 0,
      description: "",
      category: "",
      sku: "",
      unitOfMeasure: "",
      piecesPerCarton: 1,
      assignedStoreId: stores.length > 0 ? stores[0].id : "",
      companyId: companies.length > 0 ? companies[0].id : ""
    });
    setIsDialogOpen(true);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading products and stores...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Package className="mr-2 h-6 w-6 text-primary" /> Product Management</CardTitle>
          <CardDescription>Add, edit, or remove products. Stock is managed automatically via orders.</CardDescription>
        </div>
        <div className="flex gap-2">
            <Button variant="destructive" onClick={() => setIsResetDialogOpen(true)}>
                <AlertTriangle className="mr-2 h-5 w-5" /> Reset All Stock to Zero
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={openAddDialog}>
                  <PlusCircle className="mr-2 h-5 w-5" /> Add New Product
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="font-headline flex items-center"><PackagePlus className="mr-2 h-6 w-6 text-primary"/>{editingProduct ? 'Edit Product' : 'Add New Product'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
                  <div>
                    <Label htmlFor="name">Product Name</Label>
                    <Input id="name" {...form.register("name")} placeholder="e.g., Super Soda" />
                    {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="sku">SKU</Label>
                      <Input id="sku" {...form.register("sku")} placeholder="e.g., SS-001" />
                      {form.formState.errors.sku && <p className="text-sm text-destructive">{form.formState.errors.sku.message}</p>}
                    </div>
                    <div>
                      <Label htmlFor="category">Category</Label>
                      <Input id="category" {...form.register("category")} placeholder="e.g., Beverages" />
                      {form.formState.errors.category && <p className="text-sm text-destructive">{form.formState.errors.category.message}</p>}
                    </div>
                  </div>

                   <div>
                    <Label htmlFor="companyId">Company</Label>
                    <Select
                      value={form.watch("companyId")}
                      onValueChange={(value) => form.setValue("companyId", value, { shouldValidate: true })}
                    >
                      <SelectTrigger id="companyId">
                         <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder="Select a company" />
                      </SelectTrigger>
                      <SelectContent>
                        {companies.map(company => (
                          <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {form.formState.errors.companyId && <p className="text-sm text-destructive">{form.formState.errors.companyId.message}</p>}
                  </div>

                  <div>
                    <Label htmlFor="assignedStoreId">Assign to Store</Label>
                    <Select
                      value={form.watch("assignedStoreId")}
                      onValueChange={(value) => form.setValue("assignedStoreId", value, { shouldValidate: true })}
                    >
                      <SelectTrigger id="assignedStoreId">
                        <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                        <SelectValue placeholder="Select a store" />
                      </SelectTrigger>
                      <SelectContent>
                        {stores.map(store => (
                          <SelectItem key={store.id} value={store.id}>{store.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {form.formState.errors.assignedStoreId && <p className="text-sm text-destructive">{form.formState.errors.assignedStoreId.message}</p>}
                  </div>
                  
                  <div>
                      <Label htmlFor="piecesPerCarton">Pieces Per Carton</Label>
                      <Input id="piecesPerCarton" type="number" {...form.register("piecesPerCarton")} placeholder="e.g., 12" />
                      {form.formState.errors.piecesPerCarton && <p className="text-sm text-destructive">{form.formState.errors.piecesPerCarton.message}</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="pricePerPiece">Price Per Piece (Rs.)</Label>
                      <Input id="pricePerPiece" type="number" step="0.01" {...form.register("pricePerPiece")} placeholder="e.g., 150.00" />
                      {form.formState.errors.pricePerPiece && <p className="text-sm text-destructive">{form.formState.errors.pricePerPiece.message}</p>}
                    </div>
                    <div>
                      <Label htmlFor="pricePerCarton">Price Per Carton (Rs.)</Label>
                      <Input id="pricePerCarton" type="number" step="0.01" {...form.register("pricePerCarton")} placeholder="e.g., 1800.00" readOnly className="bg-muted"/>
                      {form.formState.errors.pricePerCarton && <p className="text-sm text-destructive">{form.formState.errors.pricePerCarton.message}</p>}
                    </div>
                  </div>
                  
                  <div>
                    <Label htmlFor="unitOfMeasure">Unit of Measure (for display)</Label>
                    <Input id="unitOfMeasure" {...form.register("unitOfMeasure")} placeholder="e.g., piece, pack" />
                    {form.formState.errors.unitOfMeasure && <p className="text-sm text-destructive">{form.formState.errors.unitOfMeasure.message}</p>}
                  </div>
                  
                  <div>
                    <Label htmlFor="description">Description (Optional)</Label>
                    <Textarea id="description" {...form.register("description")} placeholder="Brief description of the product" />
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button type="button" variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button type="submit" disabled={isSubmitting || form.formState.isSubmitting}>
                      {isSubmitting || form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : (editingProduct ? 'Save Changes' : 'Add Product')}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by product name or SKU..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredProducts.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <PackageSearch size={48} className="mx-auto mb-2" />
            <p>{products.length === 0 ? "No products found. Add a new product to get started." : "No products found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Assigned Store</TableHead>
                <TableHead>Pieces/Carton</TableHead>
                <TableHead className="text-right">Piece Price</TableHead>
                <TableHead className="text-right">Carton Price</TableHead>
                <TableHead className="text-right">Stock (Pieces)</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProducts.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell>{product.sku || '-'}</TableCell>
                  <TableCell>{product.companyName || '-'}</TableCell>
                  <TableCell>{product.assignedStoreName || product.assignedStoreId}</TableCell>
                  <TableCell>{product.piecesPerCarton || '-'}</TableCell>
                  <TableCell className="text-right">Rs. {(product.pricePerPiece || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right">Rs. {(product.pricePerCarton || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right">{product.currentStock}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="icon" onClick={() => handleEdit(product)} aria-label="Edit product" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        )}
      </CardContent>

      <AlertDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will permanently set the stock for ALL products to ZERO.
              This is irreversible. This should only be done for initial setup or major inventory correction.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleResetAllStock} className={cn(buttonVariants({ variant: "destructive" }))}>
              Yes, Reset All Stock
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </Card>
  );
}
