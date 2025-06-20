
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
import { PlusCircle, Edit3, Trash2, PackageSearch, PackagePlus, Package } from 'lucide-react';
import type { Product } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const productSchema = z.object({
  name: z.string().min(2, "Product name must be at least 2 characters"),
  price: z.coerce.number().positive("Price must be a positive number"),
  currentStock: z.coerce.number().int().min(0, "Stock cannot be negative"),
  description: z.string().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

const initialProducts: Product[] = [
  { id: 'prod1', name: 'Super Soda', price: 1.5, currentStock: 1000, description: 'Refreshing carbonated beverage' },
  { id: 'prod2', name: 'Crispy Chips', price: 2.0, currentStock: 500, description: 'Salty potato chips' },
  { id: 'prod3', name: 'Energy Drink X', price: 3.0, currentStock: 750, description: 'Boosts your energy levels' },
  { id: 'prod4', name: 'Aqua Pure Water', price: 1.0, currentStock: 1200, description: 'Pure bottled water' },
  { id: 'prod5', name: 'Choco Delight Bar', price: 1.25, currentStock: 600, description: 'Rich chocolate bar' },
];

export default function ProductManagement() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const { toast } = useToast();

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: { name: "", price: 0, currentStock: 0, description: "" },
  });

  useEffect(() => {
    const fetchProducts = async () => {
      setIsLoading(true);
      try {
        const productsCollection = collection(db, "products");
        const productSnapshot = await getDocs(productsCollection);
        let productList = productSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        
        if (productList.length === 0) {
          // If Firestore is empty, populate with initialProducts for demo purposes
          // This part would typically be a one-time seeding script, not in component logic
          // For this demo, we'll add them if the collection is empty.
          // In a real app, this should be handled differently.
          for (const p of initialProducts) {
            // Check if already exists by name to avoid duplicates if this runs multiple times.
            const q = query(productsCollection, where("name", "==", p.name));
            const existing = await getDocs(q);
            if (existing.empty) {
                const { id, ...dataToSave } = p; // Exclude 'id' from data to save for auto-gen
                await addDoc(productsCollection, dataToSave);
            }
          }
          // Re-fetch after adding
          const updatedSnapshot = await getDocs(productsCollection);
          productList = updatedSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
        }
        setProducts(productList.length > 0 ? productList : initialProducts);

      } catch (error) {
        console.error("Error fetching products:", error);
        toast({ title: "Error", description: "Could not fetch products. Displaying mock data.", variant: "destructive" });
        setProducts(initialProducts); // Fallback to mock data on error
      }
      setIsLoading(false);
    };
    fetchProducts();
  }, [toast]);

  const onSubmit: SubmitHandler<ProductFormValues> = async (data) => {
    setIsSubmitting(true);
    try {
      if (editingProduct) {
        const productDocRef = doc(db, "products", editingProduct.id);
        await updateDoc(productDocRef, data);
        setProducts(products.map(p => p.id === editingProduct.id ? { ...p, ...data } : p));
        toast({ title: "Success", description: "Product updated successfully." });
      } else {
        // Check if product with same name already exists
        const q = query(collection(db, "products"), where("name", "==", data.name));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `Product with name "${data.name}" already exists.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }
        const docRef = await addDoc(collection(db, "products"), data);
        setProducts([...products, { id: docRef.id, ...data }]);
        toast({ title: "Success", description: "Product added successfully." });
      }
      form.reset();
      setEditingProduct(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving product:", error);
      toast({ title: "Error", description: "Could not save product.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    form.reset(product);
    setIsDialogOpen(true);
  };

  const handleDelete = async (productId: string) => {
    if (!confirm("Are you sure you want to delete this product? This action cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, "products", productId));
      setProducts(products.filter(p => p.id !== productId));
      toast({ title: "Success", description: "Product deleted successfully." });
    } catch (error) {
      console.error("Error deleting product:", error);
      toast({ title: "Error", description: "Could not delete product.", variant: "destructive" });
    }
  };

  const openAddDialog = () => {
    setEditingProduct(null);
    form.reset({ name: "", price: 0, currentStock: 0, description: "" });
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><PackageSearch className="w-12 h-12 animate-pulse text-primary" /> <p className="ml-2">Loading products...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Package className="mr-2 h-6 w-6 text-primary" /> Product Management</CardTitle>
          <CardDescription>Add, edit, or remove products and manage their inventory.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Product
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><PackagePlus className="mr-2 h-6 w-6 text-primary"/>{editingProduct ? 'Edit Product' : 'Add New Product'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Product Name</Label>
                <Input id="name" {...form.register("name")} placeholder="e.g., Super Soda" />
                {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="price">Price (Rs.)</Label>
                  <Input id="price" type="number" step="0.01" {...form.register("price")} placeholder="e.g., 150.00" />
                  {form.formState.errors.price && <p className="text-sm text-destructive">{form.formState.errors.price.message}</p>}
                </div>
                <div>
                  <Label htmlFor="currentStock">Current Stock</Label>
                  <Input id="currentStock" type="number" {...form.register("currentStock")} placeholder="e.g., 100" />
                  {form.formState.errors.currentStock && <p className="text-sm text-destructive">{form.formState.errors.currentStock.message}</p>}
                </div>
              </div>
              <div>
                <Label htmlFor="description">Description (Optional)</Label>
                <Textarea id="description" {...form.register("description")} placeholder="Brief description of the product" />
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                  {isSubmitting ? (editingProduct ? 'Saving...' : 'Adding...') : (editingProduct ? 'Save Changes' : 'Add Product')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {products.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <PackageSearch size={48} className="mx-auto mb-2" />
            <p>No products found. Add a new product to get started.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell className="text-right">Rs. {product.price.toFixed(2)}</TableCell>
                  <TableCell className="text-right">{product.currentStock}</TableCell>
                  <TableCell className="max-w-xs truncate">{product.description || '-'}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(product)} aria-label="Edit product">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(product.id)} aria-label="Delete product">
                      <Trash2 className="h-4 w-4" />
                    </Button>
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
