
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { PlusCircle, Edit3, Trash2, Users, Search, Loader2, CalendarIcon } from 'lucide-react';
import type { Employee } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { format, differenceInYears, getYear, getMonth, getDate, isValid, set } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Textarea } from '../ui/textarea';
import { toTitleCase } from '@/lib/utils';

const initialFormData: Omit<Employee, 'id'> = {
    name: "",
    designation: "",
    salary: 0,
    contactPhone: "",
    cnic: "",
    dob: new Date().toISOString(),
    age: 0,
    address: "",
    joiningDate: new Date().toISOString(),
    status: 'active',
    emergencyContactName: "",
    emergencyContactPhone: "",
};

const DateSelector = ({ date, onDateChange, yearRange }: { date: Date, onDateChange: (date: Date) => void, yearRange: number[] }) => {
    const day = getDate(date);
    const month = getMonth(date);
    const year = getYear(date);

    const handleDayChange = (value: string) => {
        const newDate = set(date, { date: parseInt(value) });
        if(isValid(newDate)) onDateChange(newDate);
    };
    const handleMonthChange = (value: string) => {
        const newDate = set(date, { month: parseInt(value) });
        if(isValid(newDate)) onDateChange(newDate);
    };
    const handleYearChange = (value: string) => {
        const newDate = set(date, { year: parseInt(value) });
        if(isValid(newDate)) onDateChange(newDate);
    };

    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    const months = Array.from({ length: 12 }, (_, i) => ({ value: i, name: format(new Date(0, i), 'MMMM') }));

    return (
        <div className="grid grid-cols-3 gap-2">
            <Select value={String(day)} onValueChange={handleDayChange}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                    {days.map(d => <SelectItem key={d} value={String(d)}>{d}</SelectItem>)}
                </SelectContent>
            </Select>
            <Select value={String(month)} onValueChange={handleMonthChange}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                    {months.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.name}</SelectItem>)}
                </SelectContent>
            </Select>
            <Select value={String(year)} onValueChange={handleYearChange}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                    {yearRange.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                </SelectContent>
            </Select>
        </div>
    );
}

export default function EmployeeManagement() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState<Omit<Employee, 'id'>>(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
        const employeesSnapshot = await getDocs(collection(db, "employees"));
        const employeeList = employeesSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Employee));
        setEmployees(employeeList.sort((a,b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch employees.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredEmployees = employees.filter(employee =>
    employee.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    employee.designation.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (employee.contactPhone || '').includes(searchTerm)
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const isNumber = type === 'number';
    setFormData(prev => ({ ...prev, [name]: isNumber ? parseFloat(value) || 0 : value }));
  };
  
  const handleSelectChange = (name: 'status', value: 'active' | 'inactive') => {
    setFormData(prev => ({ ...prev, [name]: value }));
  }

  const handleDateChange = (date: Date | undefined, field: 'joiningDate' | 'dob') => {
    if(date && isValid(date)) {
        setFormData(prev => {
            const newDob = field === 'dob' ? date.toISOString() : prev.dob;
            const age = newDob ? differenceInYears(new Date(), new Date(newDob)) : 0;
            return { 
                ...prev, 
                [field]: date.toISOString(),
                age: age
            };
        });
    }
  }

  const handleSubmit = async () => {
    if (!formData.name || !formData.designation || !formData.contactPhone) {
      toast({ title: "Validation Error", description: "Name, designation, and contact phone are required.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    
    const processedData = {
        ...formData,
        name: toTitleCase(formData.name),
        designation: toTitleCase(formData.designation),
        address: toTitleCase(formData.address || ''),
        emergencyContactName: toTitleCase(formData.emergencyContactName || ''),
    };

    try {
        if (editingEmployee) {
            const employeeDocRef = doc(db, "employees", editingEmployee.id);
            await updateDoc(employeeDocRef, processedData as any);
            toast({ title: "Success", description: "Employee updated successfully." });
        } else {
            await addDoc(collection(db, "employees"), processedData);
            toast({ title: "Success", description: "Employee added successfully." });
        }
        
        setIsDialogOpen(false);
        fetchData(); 

    } catch (error: any) {
        console.error("Error saving employee:", error);
        toast({ title: "Error", description: `Could not save employee: ${error.message}.`, variant: "destructive" });
    }
    
    setIsSubmitting(false);
  };
  
  const handleAddNew = () => {
    setEditingEmployee(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  }

  const handleEdit = (employee: Employee) => {
    setEditingEmployee(employee);
    setFormData(employee);
    setIsDialogOpen(true);
  };

  const handleDelete = async (employeeId: string) => {
    if (!confirm("Are you sure you want to delete this employee? This action cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, "employees", employeeId));
      toast({ title: "Success", description: "Employee deleted." });
      setEmployees(prev => prev.filter(s => s.id !== employeeId));
    } catch (error) {
      console.error("Error deleting employee:", error);
      toast({ title: "Error", description: "Could not delete employee.", variant: "destructive" });
    }
  };
  
  const dobYears = Array.from({ length: 70 }, (_, i) => getYear(new Date()) - 18 - i);
  const joiningYears = Array.from({ length: 20 }, (_, i) => getYear(new Date()) - i);

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading employees...</p></div>;
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><Users className="mr-2 h-6 w-6 text-primary" /> Employee Management</CardTitle>
          <CardDescription>Manage all company employees' information.</CardDescription>
        </div>
        <Button onClick={handleAddNew}>
            <PlusCircle className="mr-2 h-5 w-5" /> Add New Employee
        </Button>
      </CardHeader>
      <CardContent>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-headline flex items-center"><Users className="mr-2 h-6 w-6 text-primary"/>{editingEmployee ? 'Edit Employee' : 'Add New Employee'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
              <div><Label>Employee Name</Label><Input name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., John Doe" /></div>
              <div><Label>Designation</Label><Input name="designation" value={formData.designation} onChange={handleInputChange} placeholder="e.g., Sales Manager" /></div>
              <div><Label>Salary</Label><Input name="salary" type="number" value={formData.salary} onChange={handleInputChange} placeholder="e.g., 50000" /></div>
              <div><Label>Contact Phone</Label><Input name="contactPhone" type="tel" value={formData.contactPhone} onChange={handleInputChange} placeholder="e.g., 03001234567" /></div>
              <div><Label>CNIC</Label><Input name="cnic" value={formData.cnic} onChange={handleInputChange} placeholder="e.g., 12345-1234567-1" /></div>
              <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label>Date of Birth</Label>
                    <DateSelector 
                        date={formData.dob ? new Date(formData.dob) : new Date()} 
                        onDateChange={(d) => handleDateChange(d, 'dob')}
                        yearRange={dobYears}
                    />
                  </div>
                  <div><Label>Age (Calculated)</Label><Input name="age" type="number" value={formData.age} readOnly disabled /></div>
              </div>
              <div><Label>Address</Label><Textarea name="address" value={formData.address} onChange={handleInputChange} placeholder="Full address" /></div>
              <div className="space-y-2">
                <Label>Joining Date</Label>
                 <DateSelector 
                    date={formData.joiningDate ? new Date(formData.joiningDate) : new Date()}
                    onDateChange={(d) => handleDateChange(d, 'joiningDate')}
                    yearRange={joiningYears}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label>Emergency Contact Name</Label>
                    <Input name="emergencyContactName" value={formData.emergencyContactName} onChange={handleInputChange} />
                </div>
                 <div>
                    <Label>Emergency Contact Phone</Label>
                    <Input name="emergencyContactPhone" type="tel" value={formData.emergencyContactPhone} onChange={handleInputChange} />
                </div>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={formData.status} onValueChange={(v) => handleSelectChange('status', v as any)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : (editingEmployee ? 'Save Changes' : 'Create Employee')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by name, designation, or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>

        {filteredEmployees.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground"><Search size={48} className="mx-auto mb-2" /><p>No employees found.</p></div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sr. No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Salary</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>CNIC</TableHead>
                <TableHead>Age</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Joining Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEmployees.map((employee, index) => (
                <TableRow key={employee.id}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell className="font-medium">{employee.name}</TableCell>
                  <TableCell>{employee.designation}</TableCell>
                  <TableCell>Rs. {employee.salary.toLocaleString()}</TableCell>
                  <TableCell>{employee.contactPhone}</TableCell>
                  <TableCell>{employee.cnic}</TableCell>
                  <TableCell>{employee.age}</TableCell>
                  <TableCell>{employee.address}</TableCell>
                  <TableCell>{format(new Date(employee.joiningDate), 'dd MMM yyyy')}</TableCell>
                  <TableCell>{employee.status}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(employee)} aria-label="Edit Employee" disabled={isSubmitting}><Edit3 className="h-4 w-4" /></Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(employee.id)} aria-label="Delete Employee" disabled={isSubmitting}><Trash2 className="h-4 w-4" /></Button>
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
