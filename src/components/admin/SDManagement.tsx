
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PlusCircle, Edit3, Trash2, ShoppingCart, Store as StoreIconLucide, Search, Loader2, MapPin, Info, ArrowUpCircle, ArrowDownCircle, Printer, Download, Wallet, BookOpen } from 'lucide-react';
import type { SubDistributor, Area, Order, Payment } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '../ui/scroll-area';
import OrderBillView from '../shared/OrderBillView';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportHeader, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';

interface SDManagementProps {
  setActiveView: (view: string) => void;
}

const initialFormData: Omit<SubDistributor, 'id' | 'tsoName' | 'areaName' | 'walletBalance'> = { 
  name: "", 
  location: "", 
  outstandingAmount: 0,
  contactPerson: "",
  contactPhone: "",
  sdType: "",
  areaId: "",
  tsoId: "",
};


const CreditHistoryPopover = ({ sdId, onOrderClick }: { sdId: string; onOrderClick: (order: Order) => void; }) => {
    type Transaction = { date: Date; type: 'Order' | 'Payment'; amount: number; id: string; details: string; orderObject?: Order };
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchHistory = async () => {
        if (!sdId) return;
        setIsLoading(true);
        try {
            const ordersQuery = query(collection(db, 'orders'), where('sdId', '==', sdId));
            const paymentsQuery = query(collection(db, 'manualPayments'), where('sdId', '==', sdId));

            const [ordersSnap, paymentsSnap] = await Promise.all([
                getDocs(ordersQuery),
                getDocs(paymentsQuery)
            ]);

            const orderTransactions: Transaction[] = ordersSnap.docs.map(d => {
                const order = { id: d.id, ...d.data() } as Order;
                return {
                    id: d.id,
                    date: new Date(order.date),
                    type: 'Order',
                    amount: order.outstandingAmountForThisOrder,
                    details: `Order #${order.orderId}`,
                    orderObject: order,
                };
            });
            
            const paymentTransactions: Transaction[] = paymentsSnap.docs.map(d => {
                const payment = d.data() as Payment;
                return {
                    id: d.id,
                    date: new Date(payment.date),
                    type: 'Payment',
                    amount: -payment.amount, // Payments reduce the balance
                    details: `Payment (${payment.paymentMethod})`
                };
            });

            const allTransactions = [...orderTransactions, ...paymentTransactions]
              .sort((a, b) => b.date.getTime() - a.date.getTime());

            setTransactions(allTransactions);

        } catch (error) {
            console.error("Failed to fetch credit history:", error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Popover onOpenChange={(open) => { if (open) fetchHistory() }}>
            <PopoverTrigger asChild>
                <Button variant="link" className="p-0 h-auto font-semibold text-red-600">
                    <Info className="mr-1 h-3 w-3" />
                    Details
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
                <div className="space-y-2">
                    <h4 className="font-medium leading-none">Transaction History</h4>
                    <p className="text-sm text-muted-foreground">A log of all credits and debits for this SD.</p>
                </div>
                {isLoading ? (
                    <div className="flex items-center justify-center p-4">
                        <Loader2 className="animate-spin" />
                    </div>
                ) : (
                <ScrollArea className="h-48 mt-4">
                    <div className="grid gap-2">
                        {transactions.length === 0 ? <p className="text-sm text-muted-foreground text-center">No transaction history found.</p> :
                        transactions.map(t => (
                            <div key={t.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3">
                                {t.type === 'Order' ? <ArrowUpCircle className="h-4 w-4 text-red-500"/> : <ArrowDownCircle className="h-4 w-4 text-green-500" />}
                                <div className="grid gap-1">
                                    {t.type === 'Order' && t.orderObject ? (
                                        <button onClick={() => onOrderClick(t.orderObject!)} className="text-sm font-medium leading-none hover:underline text-left p-0">
                                            {t.details}
                                        </button>
                                    ) : (
                                        <p className="text-sm font-medium leading-none">{t.details}</p>
                                    )}
                                    <p className="text-xs text-muted-foreground">{t.date.toLocaleDateString()}</p>
                                </div>
                                <div className={`text-sm font-medium text-right ${t.type === 'Order' ? 'text-destructive' : 'text-green-600'}`}>
                                    {t.type === 'Order' ? `Rs. ${t.amount.toFixed(2)}` : `-Rs. ${Math.abs(t.amount).toFixed(2)}`}
                                </div>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
                )}
            </PopoverContent>
        </Popover>
    );
};


export default function SDManagement({ setActiveView }: SDManagementProps) {
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSd, setEditingSd] = useState<SubDistributor | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState<Omit<SubDistributor, 'id' | 'tsoName' | 'areaName'>>(initialFormData);
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const sdsSnapshot = await getDocs(collection(db, "sds"));
        setSds(sdsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));

        const areasSnapshot = await getDocs(collection(db, "areas"));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));

      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "Could not fetch Sub Distributors or areas.", variant: "destructive" });
      }
      setIsLoading(false);
    };
    fetchData();
  }, [toast, currentUser]);

  const filteredSds = sds.filter(sd =>
    sd.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (sd.areaName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (sd.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (sd.contactPhone || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (sd.sdType || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ 
        ...prev, 
        [name]: type === 'number' ? parseFloat(value) || 0 : value 
    }));
  };

  const handleSelectChange = (name: 'areaId', value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.location || !formData.areaId) {
      toast({ title: "Validation Error", description: "Name, location, and area are required.", variant: "destructive" });
      return;
    }
    if (!formData.contactPerson || !formData.contactPhone || !formData.sdType) {
      toast({ title: "Validation Error", description: "Contact person, phone, and SD type are required.", variant: "destructive" });
      return;
    }

    if (!currentUser) {
        toast({ title: "Error", description: "You must be logged in.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    const selectedArea = areas.find(a => a.id === formData.areaId);

    try {
      if (editingSd) {
        const sdUpdateData = {
          name: formData.name,
          location: formData.location,
          outstandingAmount: formData.outstandingAmount,
          contactPerson: formData.contactPerson,
          contactPhone: formData.contactPhone,
          sdType: formData.sdType,
          areaId: formData.areaId || "",
          areaName: selectedArea?.name || "",
          walletBalance: formData.walletBalance || 0,
        };

        const sdDocRef = doc(db, "sds", editingSd.id);
        await updateDoc(sdDocRef, sdUpdateData);
        setSds(sds.map(s => s.id === editingSd.id ? { ...s, ...sdUpdateData } as SubDistributor : s));
        toast({ title: "Success", description: "Sub Distributor updated successfully." });
      } else {
        const newSdData: Omit<SubDistributor, 'id'> = {
          name: formData.name,
          location: formData.location,
          outstandingAmount: formData.outstandingAmount,
          contactPerson: formData.contactPerson,
          contactPhone: formData.contactPhone,
          sdType: formData.sdType,
          areaId: formData.areaId || "",
          areaName: selectedArea?.name || "",
          tsoId: currentUser.uid,
          tsoName: currentUser.displayName || "Admin",
          walletBalance: formData.walletBalance || 0,
        };
        const docRef = await addDoc(collection(db, "sds"), newSdData);
        setSds([...sds, { id: docRef.id, ...newSdData }]);
        toast({ title: "Success", description: "Sub Distributor added successfully." });
      }
      setFormData(initialFormData);
      setEditingSd(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving Sub Distributor:", error);
      toast({ title: "Error", description: "Could not save Sub Distributor.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (sd: SubDistributor) => {
    setEditingSd(sd);
    setFormData({ 
      name: sd.name, 
      location: sd.location, 
      outstandingAmount: sd.outstandingAmount,
      contactPerson: sd.contactPerson || "",
      contactPhone: sd.contactPhone || "",
      sdType: sd.sdType || "",
      areaId: sd.areaId || "",
      tsoId: sd.tsoId,
      walletBalance: sd.walletBalance || 0,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (sdId: string) => {
    if (!confirm("Are you sure you want to delete this Sub Distributor?")) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, "sds", sdId));
      setSds(sds.filter(s => s.id !== sdId));
      toast({ title: "Success", description: "Sub Distributor deleted successfully." });
    } catch (error) {
      console.error("Error deleting Sub Distributor:", error);
      toast({ title: "Error", description: "Could not delete Sub Distributor.", variant: "destructive" });
    }
    setIsSubmitting(false);
  };

  const openAddDialog = () => {
    setEditingSd(null);
    setFormData(initialFormData);
    setIsDialogOpen(true);
  };

  const handleViewBill = (order: Order) => {
    setSelectedOrderBill(order);
    setIsBillDialogOpen(true);
  };
  
  const handleDownloadPdf = () => {
    if (!selectedOrderBill) return;
    const order = selectedOrderBill;
    const doc = new jsPDF({ compress: true });
    
    addReportHeader(doc, 'Invoice');
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Bill To:', 14, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(order.sdName || '', 14, 45);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Invoice #:', 140, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(order.orderId || `ORD-${order.id.substring(0, 6).toUpperCase()}`, 160, 40);

    doc.setFont('helvetica', 'bold');
    doc.text('Date:', 140, 45);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(order.date).toLocaleString(), 150, 45);
    
    doc.setFont('helvetica', 'bold');
    doc.text('TSO:', 140, 50);
    doc.setFont('helvetica', 'normal');
    doc.text(order.tsoName || '', 148, 50);

    (doc as any).autoTable({
      startY: 60,
      head: [['Item', 'Qty (Box/Piece)', 'Rate', 'Subtotal', 'Discount', 'Total']],
      body: order.items.map(item => [
        item.productName,
        `${item.boxQuantity || 0} / ${item.pieceQuantity || 0}`,
        `Rs. ${item.pricePerBox.toFixed(2)} / ${item.pricePerPiece.toFixed(2)}`,
        `Rs. ${item.itemSubtotal.toFixed(2)}`,
        `- Rs. ${item.itemDiscount.toFixed(2)}`,
        `Rs. ${item.totalPrice.toFixed(2)}`
      ]),
      headStyles: getHeadStyles(),
      theme: 'grid',
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'center' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
      }
    });

    let finalY = (doc as any).lastAutoTable.finalY + 10;
    const rightAlignX = doc.internal.pageSize.getWidth() - 14;

    const totals = [
      { label: 'Subtotal', value: `Rs. ${(order.subtotal || 0).toFixed(2)}` },
      { label: 'Total Discount', value: `- Rs. ${(order.discountAmount || 0).toFixed(2)}` },
      { label: 'Grand Total', value: `Rs. ${(order.totalAmount || 0).toFixed(2)}`, isBold: true },
      { label: `Amount Paid (${order.paymentType.replace('_', ' ')})`, value: `Rs. ${(order.amountPaid || 0).toFixed(2)}` },
      { label: 'Balance Due', value: `Rs. ${(order.outstandingAmountForThisOrder || 0).toFixed(2)}`, isBold: true, isRed: true }
    ];

    doc.setFontSize(10);
    totals.forEach(total => {
        if (total.isBold) doc.setFont('helvetica', 'bold');
        if (total.isRed) doc.setTextColor(220, 53, 69);
        
        doc.text(total.label, 140, finalY, { align: 'right' });
        doc.text(total.value, rightAlignX, finalY, { align: 'right' });
        
        if (total.isBold) doc.setFont('helvetica', 'normal');
        if (total.isRed) doc.setTextColor(0, 0, 0);
        
        finalY += 7;
    });

    addReportFooter(doc);
    doc.save(`Bill-${order.orderId || order.id}.pdf`);
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-12 h-12 animate-spin text-primary" /> <p className="ml-2">Loading Sub Distributors...</p></div>;
  }

  return (
    <>
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-2xl font-headline flex items-center"><ShoppingCart className="mr-2 h-6 w-6 text-primary" /> Sub Distributor Management</CardTitle>
          <CardDescription>Manage Sub Distributor details, locations, and other information.</CardDescription>
        </div>
        <div className="flex gap-2">
            <Button variant="outline" onClick={() => setActiveView('sd-ledger')}>
                <BookOpen className="mr-2 h-5 w-5" /> SD Payments
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={openAddDialog}>
                  <PlusCircle className="mr-2 h-5 w-5" /> Add New SD
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="font-headline flex items-center"><StoreIconLucide className="mr-2 h-6 w-6 text-primary"/>{editingSd ? 'Edit SD' : 'Add New SD'}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
                  <div>
                    <Label htmlFor="name">SD Name</Label>
                    <Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Corner Mart" />
                  </div>
                  <div>
                    <Label htmlFor="location">Location / Address</Label>
                    <Input id="location" name="location" value={formData.location} onChange={handleInputChange} placeholder="e.g., 123 Main St, Anytown" />
                  </div>
                  <div>
                    <Label htmlFor="contactPerson">Contact Person</Label>
                    <Input id="contactPerson" name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} placeholder="e.g., Mr. John Doe" />
                  </div>
                  <div>
                    <Label htmlFor="contactPhone">Contact Phone</Label>
                    <Input id="contactPhone" name="contactPhone" type="tel" value={formData.contactPhone} onChange={handleInputChange} placeholder="e.g., 0300-1234567" />
                  </div>
                  <div>
                    <Label htmlFor="sdType">SD Type</Label>
                    <Input id="sdType" name="sdType" value={formData.sdType} onChange={handleInputChange} placeholder="e.g., General Store, Kiosk" />
                  </div>
                  <div>
                    <Label htmlFor="areaId">Assign Area</Label>
                    <Select 
                        value={formData.areaId || ""} 
                        onValueChange={(value) => handleSelectChange('areaId', value)}
                    >
                      <SelectTrigger id="areaId">
                        <SelectValue placeholder="Select an area" />
                      </SelectTrigger>
                      <SelectContent>
                        {areas.map(area => (
                            <SelectItem key={area.id} value={area.id}>{area.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="outstandingAmount">Initial Outstanding Amount (Rs.)</Label>
                    <Input id="outstandingAmount" name="outstandingAmount" type="number" step="0.01" value={formData.outstandingAmount} onChange={handleInputChange} placeholder="0.00" disabled={!!editingSd} />
                  </div>
                   <div>
                    <Label htmlFor="walletBalance">Initial Wallet Balance (Rs.)</Label>
                    <Input id="walletBalance" name="walletBalance" type="number" step="0.01" value={formData.walletBalance || 0} onChange={handleInputChange} placeholder="0.00" />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button onClick={handleSubmit} disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="animate-spin" /> : (editingSd ? 'Save Changes' : 'Add SD')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                  placeholder="Search by name, area, contact, type..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full md:w-1/3"
              />
          </div>
        </div>
        {filteredSds.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <Search size={48} className="mx-auto mb-2" />
            <p>{sds.length === 0 ? "No Sub Distributors found. Add one to get started." : "No Sub Distributors found matching your search."}</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Contact Person</TableHead>
                <TableHead>Contact Phone</TableHead>
                <TableHead>SD Type</TableHead>
                <TableHead>Added By</TableHead>
                <TableHead className="text-right">Wallet Balance</TableHead>
                <TableHead className="text-right">Outstanding Amt.</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSds.map((sd, index) => (
                <TableRow key={sd.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{sd.name}</TableCell>
                  <TableCell>{sd.location}</TableCell>
                  <TableCell>{sd.areaName || '-'}</TableCell>
                  <TableCell>{sd.contactPerson || '-'}</TableCell>
                  <TableCell>{sd.contactPhone || '-'}</TableCell>
                  <TableCell>{sd.sdType || '-'}</TableCell>
                  <TableCell>{sd.tsoName || 'N/A'}</TableCell>
                  <TableCell className={`text-right font-semibold ${(sd.walletBalance || 0) <= 0 ? 'text-red-600' : 'text-green-600'}`}>Rs. {(sd.walletBalance || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end">
                        <span className="font-semibold text-red-600">Rs. {(sd.outstandingAmount || 0).toFixed(2)}</span>
                        {(sd.outstandingAmount || 0) > 0.01 && <CreditHistoryPopover sdId={sd.id} onOrderClick={handleViewBill} />}
                    </div>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="icon" onClick={() => handleEdit(sd)} aria-label="Edit SD" disabled={isSubmitting}>
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => handleDelete(sd.id)} aria-label="Delete SD" disabled={isSubmitting}>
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

    <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle>
        </DialogHeader>
        {selectedOrderBill && <OrderBillView order={selectedOrderBill} />}
        <DialogFooter className="gap-2 sm:justify-end no-print">
          <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700">
              <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
          <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90">
            <Printer className="mr-2 h-4 w-4" /> Print Bill
          </Button>
          <DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}



    