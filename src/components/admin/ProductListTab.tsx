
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Edit3, Trash2, PackageSearch, PackagePlus, Package, Loader2, Landmark, Search, Building2 } from 'lucide-react';
import type { Product, Store, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, getDocs, doc, updateDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

const productSchema = z.object({
  name: z.string().min(2, "Product name must be at least 2 characters"),
  pricePerCarton: z.coerce.number().positive("Invoice price must be a positive number"),
  retailPricePerCarton: z.coerce.number().positive("Retail price must be a positive number"),
  description: z.string().optional(),
  category: z.string().min(1, "Category is required").optional(),
  sku: z.string().min(1, "SKU is required").optional(),
  unitOfMeasure: z.string().min(1, "Unit of Measure is required").optional(),
  boxesPerCarton: z.coerce.number().int().positive("Boxes per carton must be a positive number"),
  assignedStoreId: z.string().min(1, "An assigned store is required"),
  companyId: z.string().min(1, "A company must be selected"),
});

type ProductFormValues = z.infer<typeof productSchema>;

export default function ProductListTab() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      pricePerCarton: 0,
      retailPricePerCarton: 0,
      description: "",
      category: "",
      sku: "",
      unitOfMeasure: "",
      boxesPerCarton: 1,
      assignedStoreId: "",
      companyId: "",
    },
  });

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
    
    const pricePerBox = data.pricePerCarton / data.boxesPerCarton;

    try {
      if (editingProduct) {
         const productData: Omit<Product, 'id' | 'currentStock'> = {
            name: data.name,
            pricePerBox: pricePerBox,
            pricePerCarton: data.pricePerCarton,
            retailPricePerCarton: data.retailPricePerCarton,
            description: data.description || '',
            category: data.category || '',
            sku: data.sku || '',
            unitOfMeasure: data.unitOfMeasure || '',
            boxesPerCarton: data.boxesPerCarton,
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
          pricePerBox: pricePerBox,
          pricePerCarton: data.pricePerCarton,
          retailPricePerCarton: data.retailPricePerCarton,
          currentStock: 0, // Initial stock is always 0
          description: data.description || '',
          category: data.category || '',
          sku: data.sku || '',
          unitOfMeasure: data.unitOfMeasure || '',
          boxesPerCarton: data.boxesPerCarton,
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
      pricePerCarton: product.pricePerCarton,
      retailPricePerCarton: product.retailPricePerCarton || 0,
      description: product.description || "",
      category: product.category || "",
      sku: product.sku || "",
      unitOfMeasure: product.unitOfMeasure || "",
      boxesPerCarton: product.boxesPerCarton || 1,
      assignedStoreId: product.assignedStoreId,
      companyId: product.companyId,
    });
    setIsDialogOpen(true);
  };

  const openAddDialog = () => {
    setEditingProduct(null);
    form.reset({
      name: "",
      pricePerCarton: 0,
      retailPricePerCarton: 0,
      description: "",
      category: "",
      sku: "",
      unitOfMeasure: "",
      boxesPerCarton: 1,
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
          <CardTitle className="text-2xl font-headline flex items-center"><Package className="mr-2 h-6 w-6 text-primary" /> Product List</CardTitle>
          <CardDescription>Add, edit, or remove products from the system.</CardDescription>
        </div>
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
              
              <div className="grid grid-cols-2 gap-4">
                  <div>
                      <Label htmlFor="boxesPerCarton">Boxes Per Carton</Label>
                      <Input id="boxesPerCarton" type="number" {...form.register("boxesPerCarton")} placeholder="e.g., 12" />
                      {form.formState.errors.boxesPerCarton && <p className="text-sm text-destructive">{form.formState.errors.boxesPerCarton.message}</p>}
                  </div>
                  <div>
                    <Label htmlFor="pricePerCarton">Invoice Price/Carton (Rs.)</Label>
                    <Input id="pricePerCarton" type="number" step="0.01" {...form.register("pricePerCarton")} placeholder="e.g., 1800.00" />
                    {form.formState.errors.pricePerCarton && <p className="text-sm text-destructive">{form.formState.errors.pricePerCarton.message}</p>}
                  </div>
              </div>
               <div className="grid grid-cols-2 gap-4">
                   <div>
                    <Label htmlFor="retailPricePerCarton">Retail Price/Carton (Rs.)</Label>
                    <Input id="retailPricePerCarton" type="number" step="0.01" {...form.register("retailPricePerCarton")} placeholder="e.g., 2000.00" />
                    {form.formState.errors.retailPricePerCarton && <p className="text-sm text-destructive">{form.formState.errors.retailPricePerCarton.message}</p>}
                  </div>
                  <div>
                    <Label htmlFor="unitOfMeasure">Unit of Measure (display)</Label>
                    <Input id="unitOfMeasure" {...form.register("unitOfMeasure")} placeholder="e.g., box, pack" />
                    {form.formState.errors.unitOfMeasure && <p className="text-sm text-destructive">{form.formState.errors.unitOfMeasure.message}</p>}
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
                <Button type="submit" disabled={isSubmitting || form.formState.isSubmitting}>
                  {isSubmitting || form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : (editingProduct ? 'Save Changes' : 'Add Product')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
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
                <TableHead>SKU Description</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Store</TableHead>
                <TableHead>Boxes/Carton</TableHead>
                <TableHead className="text-right">Invoice Price/Carton</TableHead>
                <TableHead className="text-right">Retail Price/Carton</TableHead>
                <TableHead className="text-right">Stock (Cartons)</TableHead>
                <TableHead className="text-right">Total Boxes (Stock)</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProducts.map((product) => {
                const stockInCartons = product.boxesPerCarton > 0 ? Math.floor(product.currentStock / product.boxesPerCarton) : 0;
                return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell>{product.sku || '-'}</TableCell>
                      <TableCell>{product.companyName || '-'}</TableCell>
                      <TableCell>{product.assignedStoreName || product.assignedStoreId}</TableCell>
                      <TableCell>{product.boxesPerCarton || '-'}</TableCell>
                      <TableCell className="text-right">Rs. {(product.pricePerCarton || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">Rs. {(product.retailPricePerCarton || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">{stockInCartons}</TableCell>
                      <TableCell className="text-right font-semibold">{product.currentStock}</TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button size="icon" onClick={() => handleEdit(product)} aria-label="Edit product" disabled={isSubmitting}>
                          <Edit3 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        )}
      </CardContent>
    </Card>
  );
}
