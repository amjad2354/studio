
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Building2, Search, Loader2 } from 'lucide-react';
import type { Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

const initialFormData: Omit<Company, 'id'> = {
    name: "",
    type: "",
    spokesPerson: "",
    contactNumber: "",
    email: ""
};

export default function CompanyManagement() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  useEffect(() => {
    const fetchCompanies = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const companiesCollection = collection(db, "companies");
        const companySnapshot = await getDocs(companiesCollection);
        const companyList = companySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company));
        setCompanies(companyList);
      } catch (error) {
        console.error("Error fetching companies:", error);
        toast({ title: "Error", description: "Could not fetch companies.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchCompanies();
  }, [toast, currentUser]);

  const filteredCompanies = companies.filter(company =>
    company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    company.type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.type || !formData.spokesPerson || !formData.contactNumber) {
      toast({ title: "Validation Error", description: "All fields except email are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      if (editingCompany) {
        const companyDocRef = doc(db, "companies", editingCompany.id);
        await updateDoc(companyDocRef, formData);
        setCompanies(companies.map(c => c.id === editingCompany.id ? { ...c, ...formData } : c));
        toast({ title: "Success", description: "Company updated successfully." });
      } else {
        const docRef = await addDoc(collection(db, "companies"), formData);
        setCompanies([...companies, { id: docRef.id, ...formData }]);
        toast({ title: "Success", description: "Company added successfully." });
      }
      setFormData(initialFormData);
      setEditingCompany(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving company:", error);
      toast({ title: "Error", description: "Could not save company.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (company: Company) => {
    setEditingCompany(company);
    setFormData({ 
        name: company.name, 
        type: company.type, 
        spokesPerson: company.spokesPerson, 
        contactNumber: company.contactNumber, 
        email: company.email 
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (companyId: string) => {
    if (!confirm("Are you sure you want to delete this company?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "companies", companyId));
      setCompanies(companies.filter(c => c.id !== companyId));
      toast({ title: "Success", description: "Company deleted successfully." });
    } catch (error) {
      console.error("Error deleting company:", error);
      toast({ title: "Error", description: "Could not delete company.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingCompany(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading companies...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Building2 className="mr-2 h-6 w-6 text-primary" /> Company Management</CardTitle>
          <CardDescription>Define and manage partner companies or manufacturers.</CardDescription>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAddDialog} className="bg-accent hover:bg-accent/90">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Company
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Building2 className="mr-2 h-6 w-6 text-primary"/>{editingCompany ? 'Edit Company' : 'Add New Company'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div><Label htmlFor="name">Company Name</Label><Input id="name" name="name" value={formData.name} onChange={handleInputChange} /></div>
              <div><Label htmlFor="type">Company Type</Label><Input id="type" name="type" value={formData.type} onChange={handleInputChange} /></div>
              <div><Label htmlFor="spokesPerson">Spokes Person</Label><Input id="spokesPerson" name="spokesPerson" value={formData.spokesPerson} onChange={handleInputChange} /></div>
              <div><Label htmlFor="contactNumber">Contact Number</Label><Input id="contactNumber" name="contactNumber" value={formData.contactNumber} onChange={handleInputChange} /></div>
              <div><Label htmlFor="email">Email Address (Optional)</Label><Input id="email" name="email" type="email" value={formData.email} onChange={handleInputChange} /></div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingCompany ? 'Save Changes' : 'Add Company')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by name or type..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredCompanies.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{companies.length === 0 ? "No companies found. Add a new one to get started." : "No companies found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Spokes Person</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCompanies.map((company) => (
                <TableRow key={company.id}>
                  <TableCell className="font-medium">{company.name}</TableCell>
                  <TableCell>{company.type}</TableCell>
                  <TableCell>{company.spokesPerson}</TableCell>
                  <TableCell>{company.contactNumber}</TableCell>
                  <TableCell>{company.email}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(company)} aria-label="Edit company" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(company.id)} aria-label="Delete company" disabled={isSubmitting}>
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
