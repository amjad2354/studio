

"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Building2, Search, Loader2, BookOpen } from 'lucide-react';
import type { Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { toTitleCase } from '@/lib/utils';

interface CompanyManagementProps {
  setActiveView: (view: string, data?: any) => void;
}

const initialFormData: Omit<Company, 'id'> = {
    name: "",
    category: "",
    managerContact: "",
    contactNumber: "",
    headOfficeEmail: "",
    managerEmail: ""
};

export default function CompanyManagement({ setActiveView }: CompanyManagementProps) {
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
    company.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.category || !formData.managerContact || !formData.contactNumber) {
      toast({ title: "Validation Error", description: "All fields except emails are required.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    
    const processedData = {
        name: toTitleCase(formData.name),
        category: toTitleCase(formData.category),
        managerContact: toTitleCase(formData.managerContact),
        contactNumber: formData.contactNumber,
        headOfficeEmail: formData.headOfficeEmail,
        managerEmail: formData.managerEmail,
    };
    
    if (editingCompany) {
        const companyDocRef = doc(db, "companies", editingCompany.id);
        updateDoc(companyDocRef, processedData)
            .then(() => {
                setCompanies(companies.map(c => c.id === editingCompany.id ? { ...c, ...processedData, id: editingCompany.id } : c));
                toast({ title: "Success", description: "Company updated successfully." });
                setIsDialogOpen(false);
            })
            .catch(async (serverError) => {
                errorEmitter.emit('permission-error', new FirestorePermissionError({
                    path: companyDocRef.path, operation: 'update', requestResourceData: processedData
                }));
            })
            .finally(() => setIsSubmitting(false));
    } else {
        const companyCollection = collection(db, "companies");
        addDoc(companyCollection, processedData)
            .then((docRef) => {
                setCompanies([...companies, { id: docRef.id, ...processedData }]);
                toast({ title: "Success", description: "Company added successfully." });
                setIsDialogOpen(false);
            })
            .catch(async (serverError) => {
                errorEmitter.emit('permission-error', new FirestorePermissionError({
                    path: companyCollection.path, operation: 'create', requestResourceData: processedData
                }));
            })
            .finally(() => setIsSubmitting(false));
    }
    setFormData(initialFormData);
    setEditingCompany(null);
  };

  const handleEdit = (company: Company) => {
    setEditingCompany(company);
    setFormData({ 
        name: company.name, 
        category: company.category, 
        managerContact: company.managerContact, 
        contactNumber: company.contactNumber, 
        headOfficeEmail: company.headOfficeEmail,
        managerEmail: company.managerEmail,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (companyId: string) => {
    if (!confirm("Are you sure you want to delete this company?")) return;
    setIsSubmitting(true);
    
    const companyDocRef = doc(db, "companies", companyId);
    deleteDoc(companyDocRef)
        .then(() => {
            setCompanies(companies.filter(c => c.id !== companyId));
            toast({ title: "Success", description: "Company deleted successfully." });
        })
        .catch(async (serverError) => {
            errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: companyDocRef.path, operation: 'delete'
            }));
        })
        .finally(() => setIsSubmitting(false));
  };

  const openAddDialog = () => {
    setEditingCompany(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };
  
  const handleViewLedger = (companyId: string, companyName: string) => {
    setActiveView('company-ledger', { companyId, companyName });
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
            <Button onClick={openAddDialog}>
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Company
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Building2 className="mr-2 h-6 w-6 text-primary"/>{editingCompany ? 'Edit Company' : 'Add New Company'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div><Label htmlFor="name">Company Name</Label><Input id="name" name="name" value={formData.name} onChange={handleInputChange} /></div>
              <div><Label htmlFor="category">Company Category</Label><Input id="category" name="category" value={formData.category} onChange={handleInputChange} /></div>
              <div><Label htmlFor="managerContact">Manager Contact</Label><Input id="managerContact" name="managerContact" value={formData.managerContact} onChange={handleInputChange} /></div>
              <div><Label htmlFor="contactNumber">Contact Number</Label><Input id="contactNumber" name="contactNumber" value={formData.contactNumber} onChange={handleInputChange} /></div>
              <div><Label htmlFor="headOfficeEmail">Head Office E-mail</Label><Input id="headOfficeEmail" name="headOfficeEmail" type="email" value={formData.headOfficeEmail} onChange={handleInputChange} /></div>
              <div><Label htmlFor="managerEmail">Manager E-mail</Label><Input id="managerEmail" name="managerEmail" type="email" value={formData.managerEmail || ""} onChange={handleInputChange} /></div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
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
                  placeholder="Search by name or category..."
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
                <TableHead>Category</TableHead>
                <TableHead>Manager Contact</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Head Office E-mail</TableHead>
                <TableHead>Manager E-mail</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCompanies.map((company) => (
                <TableRow key={company.id}>
                  <TableCell className="font-medium">{company.name}</TableCell>
                  <TableCell>{company.category}</TableCell>
                  <TableCell>{company.managerContact}</TableCell>
                  <TableCell>{company.contactNumber}</TableCell>
                  <TableCell>{company.headOfficeEmail}</TableCell>
                  <TableCell>{company.managerEmail}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => handleViewLedger(company.id, company.name)}>
                      <BookOpen className="h-4 w-4 mr-2" /> Ledger
                    </Button>
                    <Button size="icon" onClick={() => handleEdit(company)} aria-label="Edit company" disabled={isSubmitting}>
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
