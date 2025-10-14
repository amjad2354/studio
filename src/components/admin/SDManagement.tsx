

"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PlusCircle, Edit3, Trash2, ShoppingCart, Store as StoreIconLucide, Search, Loader2, MapPin, Info, ArrowUpCircle, ArrowDownCircle, Printer, Download, Wallet, BookOpen, CreditCard, RefreshCw, Globe, Locate, Milestone, Map, Gift, Building2, Check } from 'lucide-react';
import type { SubDistributor, Area, Order, Payment, Product, LedgerEntry, Town, Region, Zone, Territory, Company } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, orderBy, getCountFromServer, getDoc, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { ScrollArea } from '../ui/scroll-area';
import OrderBillView from '../shared/OrderBillView';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addHeaderWithLogo, addReportFooter, getHeadStyles } from '@/lib/pdfUtils';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import TradeOfferManagement from './TradeOfferManagement';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ChevronsUpDown } from 'lucide-react';
import { toTitleCase } from '@/lib/utils';

interface SDManagementProps {
  setActiveView: (view: string, data?: any) => void;
}

const initialFormData: Omit<SubDistributor, 'id' | 'tsoName' | 'areaName' | 'sdCode' | 'townName' | 'regionName' | 'zoneName' | 'territoryName'> = { 
  name: "", 
  location: "", 
  outstandingAmount: 0,
  contactPerson: "",
  contactPhone: "",
  sdType: "",
  areaId: "",
  tsoId: "",
  ntnNumber: "",
  salesTaxNumber: "",
  customerStatus: "Registered",
  cnic: "",
  strnStatus: "NON STRN",
  strnNumber: "",
  townId: "",
  regionId: "",
  zoneId: "",
  territoryId: "",
  townType: "Primary",
  assignedCompanyIds: [],
  assignedCompanyNames: [],
};

const numberToWords = (num: number): string => {
    if (num === 0) return "Zero";

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const thousands = ['', 'Thousand', 'Million', 'Billion'];

    const numToWords = (n: number): string => {
        if (n < 10) return ones[n];
        if (n < 20) return teens[n - 10];
        if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
        if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + numToWords(n % 100) : '');
        return '';
    };

    const numStr = Math.floor(num).toString();
    const chunks = [];
    for (let i = numStr.length; i > 0; i -= 3) {
        chunks.push(numStr.substring(Math.max(0, i - 3), i));
    }

    if (chunks.length === 0) return '';
    if (chunks.length > thousands.length) return 'Number is too large to convert.';

    let words = chunks.map((chunk, i) => {
        if (chunk === '000') return '';
        return numToWords(parseInt(chunk)) + (i > 0 ? ' ' + thousands[i] : '');
    }).filter(Boolean).reverse().join(' ');

    return `Rupees ${words} Only`;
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
  const [regions, setRegions] = useState<Region[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [towns, setTowns] = useState<Town[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isOfferDialogOpen, setIsOfferDialogOpen] = useState(false);
  const [editingSd, setEditingSd] = useState<SubDistributor | null>(null);
  const { toast } = useToast();
  const [formData, setFormData] = useState<Omit<SubDistributor, 'id' | 'tsoName' | 'areaName' | 'sdCode' | 'townName' | 'regionName' | 'zoneName' | 'territoryName'>>(initialFormData);
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedOrderBill, setSelectedOrderBill] = useState<Order | null>(null);
  const [isBillDialogOpen, setIsBillDialogOpen] = useState(false);

  const [sdToSettle, setSdToSettle] = useState<SubDistributor | null>(null);
  const [isSettlementDialogOpen, setIsSettlementDialogOpen] = useState(false);

  const [isCompanyPickerOpen, setIsCompanyPickerOpen] = useState(false);
  
  const [showNewRegionDialog, setShowNewRegionDialog] = useState(false);
  const [showNewZoneDialog, setShowNewZoneDialog] = useState(false);
  const [showNewAreaDialog, setShowNewAreaDialog] = useState(false);
  const [showNewTerritoryDialog, setShowNewTerritoryDialog] = useState(false);
  const [showNewTownDialog, setShowNewTownDialog] = useState(false);
  
  const [newLocationName, setNewLocationName] = useState('');


  const isUnregistered = useMemo(() => 
    formData.customerStatus?.toLowerCase() === 'unregistered',
    [formData.customerStatus]
  );
  
  useEffect(() => {
    if (isUnregistered) {
      setFormData(prev => ({
        ...prev,
        ntnNumber: "-",
        salesTaxNumber: "-",
        strnStatus: "NON STRN",
        strnNumber: "-",
      }));
    } else {
      // Clear fields if they were previously set to placeholder
      setFormData(prev => ({
        ...prev,
        ntnNumber: prev.ntnNumber === '-' ? '' : prev.ntnNumber,
        salesTaxNumber: prev.salesTaxNumber === '-' ? '' : prev.salesTaxNumber,
        strnNumber: prev.strnNumber === '-' ? '' : prev.strnNumber,
      }));
    }
  }, [isUnregistered, setFormData]);


  const fetchLocations = useCallback(async () => {
    try {
        const [regionsSnapshot, zonesSnapshot, areasSnapshot, territoriesSnapshot, townsSnapshot] = await Promise.all([
            getDocs(collection(db, "regions")),
            getDocs(collection(db, "zones")),
            getDocs(collection(db, "areas")),
            getDocs(collection(db, "territories")),
            getDocs(collection(db, "towns")),
        ]);
        setRegions(regionsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Region)));
        setZones(zonesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Zone)));
        setAreas(areasSnapshot.docs.map(a => ({ id: a.id, ...a.data() } as Area)));
        setTerritories(territoriesSnapshot.docs.map(t => ({ id: t.id, ...t.data() } as Territory)));
        setTowns(townsSnapshot.docs.map(t => ({ id: t.id, ...t.data() } as Town)));
    } catch (error) {
        console.error("Error fetching locations:", error);
        toast({ title: "Error", description: "Could not refresh location data.", variant: "destructive" });
    }
  }, [toast]);

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [sdsSnapshot, productsSnapshot, companiesSnapshot] = await Promise.all([
        getDocs(collection(db, "sds")),
        getDocs(collection(db, "products")),
        getDocs(collection(db, "companies")),
      ]);
      setSds(sdsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));
      setProducts(productsSnapshot.docs.map(p => ({id: p.id, ...p.data()} as Product)));
      setCompanies(companiesSnapshot.docs.map(c => ({ id: c.id, ...c.data() } as Company)));
      await fetchLocations();
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Could not fetch Sub Distributors or areas.", variant: "destructive" });
    }
    setIsLoading(false);
  }, [currentUser, toast, fetchLocations]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  const handleAddNewLocation = async (locationType: 'Region' | 'Zone' | 'Area' | 'Territory' | 'Town') => {
      if (!newLocationName) {
        toast({ title: 'Error', description: 'Name is required.', variant: 'destructive'});
        return;
      }
      setIsSubmitting(true);
      
      let collectionName = '';
      let parentData: any = {};
      
      switch(locationType) {
        case 'Region': collectionName = 'regions'; break;
        case 'Zone': 
          collectionName = 'zones';
          if (!formData.regionId) { toast({ title: 'Error', description: 'Please select a Region first.', variant: 'destructive'}); setIsSubmitting(false); return; }
          parentData = { regionId: formData.regionId, regionName: regions.find(r => r.id === formData.regionId)?.name };
          break;
        case 'Area':
          collectionName = 'areas';
          if (!formData.zoneId) { toast({ title: 'Error', description: 'Please select a Zone first.', variant: 'destructive'}); setIsSubmitting(false); return; }
          parentData = { zoneId: formData.zoneId, zoneName: zones.find(z => z.id === formData.zoneId)?.name };
          break;
        case 'Territory':
          collectionName = 'territories';
          if (!formData.areaId) { toast({ title: 'Error', description: 'Please select an Area first.', variant: 'destructive'}); setIsSubmitting(false); return; }
          parentData = { areaId: formData.areaId, areaName: areas.find(a => a.id === formData.areaId)?.name };
          break;
        case 'Town':
          collectionName = 'towns';
          if (!formData.territoryId) { toast({ title: 'Error', description: 'Please select a Territory first.', variant: 'destructive'}); setIsSubmitting(false); return; }
          parentData = { territoryId: formData.territoryId, territoryName: territories.find(t => t.id === formData.territoryId)?.name };
          break;
      }

      try {
        const docRef = await addDoc(collection(db, collectionName), { name: newLocationName, ...parentData });
        toast({ title: 'Success', description: `${locationType} "${newLocationName}" added.`});
        await fetchLocations(); // Refresh only location data
        
        switch(locationType) {
            case 'Region': setFormData(prev => ({...prev, regionId: docRef.id})); setShowNewRegionDialog(false); break;
            case 'Zone': setFormData(prev => ({...prev, zoneId: docRef.id})); setShowNewZoneDialog(false); break;
            case 'Area': setFormData(prev => ({...prev, areaId: docRef.id})); setShowNewAreaDialog(false); break;
            case 'Territory': setFormData(prev => ({...prev, territoryId: docRef.id})); setShowNewTerritoryDialog(false); break;
            case 'Town': setFormData(prev => ({...prev, townId: docRef.id})); setShowNewTownDialog(false); break;
        }

        setNewLocationName('');
      } catch (error) {
        toast({ title: 'Error', description: `Could not add ${locationType}.`, variant: 'destructive'});
      }
      setIsSubmitting(false);
  }

  const renderAddLocationDialog = (
    open: boolean,
    onOpenChange: (open: boolean) => void,
    title: string,
    onConfirm: () => void
  ) => (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <Label htmlFor={`new-${title.toLowerCase().replace(' ','-')}-name`}>Name</Label>
          <Input id={`new-${title.toLowerCase().replace(' ','-')}-name`} value={newLocationName} onChange={(e) => setNewLocationName(e.target.value)} />
        </div>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button onClick={onConfirm} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : "Add"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );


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

  const handleSelectChange = (name: 'regionId' | 'zoneId' | 'areaId' | 'territoryId' | 'townId' | 'strnStatus' | 'customerStatus' | 'townType', value: string) => {
    setFormData(prev => {
        const newState: any = { ...prev, [name]: value };
        if (name === 'regionId') {
            newState.zoneId = "";
            newState.areaId = "";
            newState.territoryId = "";
            newState.townId = "";
        } else if (name === 'zoneId') {
            newState.areaId = "";
            newState.territoryId = "";
            newState.townId = "";
        } else if (name === 'areaId') {
            newState.territoryId = "";
            newState.townId = "";
        } else if (name === 'territoryId') {
            newState.townId = "";
        }
        return newState;
    });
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
    const selectedRegion = regions.find(r => r.id === formData.regionId);
    const selectedZone = zones.find(z => z.id === formData.zoneId);
    const selectedArea = areas.find(a => a.id === formData.areaId);
    const selectedTerritory = territories.find(t => t.id === formData.territoryId);
    const selectedTown = towns.find(t => t.id === formData.townId);
    const selectedCompanies = companies.filter(c => (formData.assignedCompanyIds || []).includes(c.id));

    try {
      if (editingSd) {
        const sdUpdateData = {
          name: toTitleCase(formData.name),
          location: toTitleCase(formData.location),
          outstandingAmount: formData.outstandingAmount,
          contactPerson: toTitleCase(formData.contactPerson),
          contactPhone: formData.contactPhone,
          sdType: toTitleCase(formData.sdType),
          regionId: formData.regionId || "",
          regionName: selectedRegion?.name || "",
          zoneId: formData.zoneId || "",
          zoneName: selectedZone?.name || "",
          areaId: formData.areaId || "",
          areaName: selectedArea?.name || "",
          territoryId: formData.territoryId || "",
          territoryName: selectedTerritory?.name || "",
          townId: formData.townId || "",
          townName: selectedTown?.name || "",
          townType: formData.townType || "Primary",
          walletBalance: formData.walletBalance || 0,
          ntnNumber: formData.ntnNumber,
          salesTaxNumber: formData.salesTaxNumber,
          customerStatus: formData.customerStatus,
          cnic: formData.cnic,
          strnStatus: formData.strnStatus,
          strnNumber: formData.strnStatus === 'STRN' ? formData.strnNumber : '',
          assignedCompanyIds: selectedCompanies.map(c => c.id),
          assignedCompanyNames: selectedCompanies.map(c => c.name),
        };

        const sdDocRef = doc(db, "sds", editingSd.id);
        await updateDoc(sdDocRef, sdUpdateData);
        toast({ title: "Success", description: "Sub Distributor updated successfully." });
      } else {
        // Validation check for new SD
        const q = query(collection(db, "sds"), where("name", "==", formData.name), where("regionId", "==", formData.regionId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            toast({ title: "Error", description: `An SD with the name "${formData.name}" already exists in the selected region.`, variant: "destructive" });
            setIsSubmitting(false);
            return;
        }

        const sdCountSnap = await getCountFromServer(collection(db, "sds"));
        const newSdNumber = (sdCountSnap.data().count + 1).toString().padStart(5, '0');
        const newSdCode = `RWP-${newSdNumber}`;
        
        const newSdData: Omit<SubDistributor, 'id'> = {
          sdCode: newSdCode,
          name: toTitleCase(formData.name),
          location: toTitleCase(formData.location),
          outstandingAmount: formData.outstandingAmount,
          contactPerson: toTitleCase(formData.contactPerson),
          contactPhone: formData.contactPhone,
          sdType: toTitleCase(formData.sdType),
          regionId: formData.regionId || "",
          regionName: selectedRegion?.name || "",
          zoneId: formData.zoneId || "",
          zoneName: selectedZone?.name || "",
          areaId: formData.areaId || "",
          areaName: selectedArea?.name || "",
          territoryId: formData.territoryId || "",
          territoryName: selectedTerritory?.name || "",
          townId: formData.townId || "",
          townName: selectedTown?.name || "",
          townType: formData.townType || "Primary",
          tsoId: currentUser.uid,
          tsoName: currentUser.displayName || "Admin",
          walletBalance: formData.walletBalance || 0,
          ntnNumber: formData.ntnNumber,
          salesTaxNumber: formData.salesTaxNumber,
          customerStatus: formData.customerStatus,
          cnic: formData.cnic,
          strnStatus: formData.strnStatus,
          strnNumber: formData.strnStatus === 'STRN' ? formData.strnNumber : '',
          assignedCompanyIds: selectedCompanies.map(c => c.id),
          assignedCompanyNames: selectedCompanies.map(c => c.name),
        };
        await addDoc(collection(db, "sds"), newSdData);
        toast({ title: "Success", description: `Sub Distributor added successfully with Code ${newSdCode}.` });
      }
      setFormData(initialFormData);
      setEditingSd(null);
      setIsDialogOpen(false);
      fetchData(); // Refresh all data after save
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
      regionId: sd.regionId || "",
      zoneId: sd.zoneId || "",
      areaId: sd.areaId || "",
      territoryId: sd.territoryId || "",
      townId: sd.townId || "",
      townType: sd.townType || "Primary",
      tsoId: sd.tsoId,
      walletBalance: sd.walletBalance || 0,
      ntnNumber: sd.ntnNumber || "",
      salesTaxNumber: sd.salesTaxNumber || "",
      customerStatus: sd.customerStatus || "Registered",
      cnic: sd.cnic || "",
      strnStatus: sd.strnStatus || "NON STRN",
      strnNumber: sd.strnNumber || "",
      assignedCompanyIds: sd.assignedCompanyIds || [],
      assignedCompanyNames: sd.assignedCompanyNames || [],
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (sdId: string) => {
    const sdDocRef = doc(db, "sds", sdId);
    
    const deleteWithUndo = () => {
      // Optimistically remove from UI
      const originalSds = [...sds];
      setSds(prev => prev.filter(s => s.id !== sdId));

      const deleteTimeout = setTimeout(() => {
        deleteDoc(sdDocRef).catch(async (serverError) => {
          setSds(originalSds); // Revert on error
          errorEmitter.emit('permission-error', new FirestorePermissionError({ path: sdDocRef.path, operation: 'delete' }));
        });
      }, 5000); // 5 seconds to undo

      const handleUndo = () => {
        clearTimeout(deleteTimeout);
        setSds(originalSds);
        toast({ title: "Deletion Cancelled", description: "The Sub Distributor has been restored." });
      };

      toast({
        title: "Sub Distributor Marked for Deletion",
        description: "This will be permanently deleted in 5 seconds.",
        action: <Button variant="outline" onClick={handleUndo}>Undo</Button>,
        duration: 5000,
      });
    };

    deleteWithUndo();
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
  
  const handleDownloadPdf = async () => {
      const doc = new jsPDF('l', 'mm', 'a4');
      await addHeaderWithLogo(doc, 'Sub-Distributors List');

      const tableHeaders = ["Sr.", "Code", "Name", "Companies", "Region", "Zone", "Area", "Territory", "Town", "Contact", "Phone", "Type", "Wallet", "Outstanding"];
      
      const tableData = filteredSds.map((sd, i) => [
        i + 1,
        sd.sdCode || '-',
        sd.name,
        sd.assignedCompanyNames?.join(', ') || 'N/A',
        sd.regionName || '-',
        sd.zoneName || '-',
        sd.areaName || '-',
        sd.territoryName || '-',
        sd.townName || '-',
        sd.contactPerson || '-',
        sd.contactPhone || '-',
        sd.sdType || '-',
        `Rs. ${(sd.walletBalance || 0).toFixed(2)}`,
        `Rs. ${(sd.outstandingAmount || 0).toFixed(2)}`,
      ]);

      const totalWallet = filteredSds.reduce((sum, sd) => sum + (sd.walletBalance || 0), 0);
      const totalOutstanding = filteredSds.reduce((sum, sd) => sum + (sd.outstandingAmount || 0), 0);
      
      (doc as any).autoTable({
          head: [tableHeaders],
          body: tableData,
          startY: 35,
          headStyles: { ...getHeadStyles(), fontSize: 8 },
          bodyStyles: { fontSize: 7, halign: 'center', valign: 'middle' },
          columnStyles: {
              2: { cellWidth: 'auto' }, 
              3: { cellWidth: 'auto' },
          },
          foot: [
              [
                  { content: 'Grand Total', colSpan: 12, styles: { halign: 'right' } },
                  { content: `Rs. ${totalWallet.toFixed(2)}`, styles: { fontStyle: 'bold' } },
                  { content: `Rs. ${totalOutstanding.toFixed(2)}`, styles: { fontStyle: 'bold' } },
              ]
          ],
          footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0], halign: 'center', fontSize: 8 },
          didDrawPage: () => addReportFooter(doc),
      });
      
      addReportFooter(doc);
      doc.save(`SD_List_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
  };

  const handleViewLedger = (sdId: string) => {
    setActiveView('sd-ledger', { sdId });
  };
  
  const handleSettleBalance = async () => {
    if (!sdToSettle || !currentUser) return;
    const { id, name, outstandingAmount, walletBalance } = sdToSettle;
    const amountToSettle = outstandingAmount;
    if (!amountToSettle || amountToSettle <= 0) {
      toast({ title: "No outstanding balance to settle.", variant: "destructive" });
      return;
    }
    
    setIsSubmitting(true);
    try {
        await runTransaction(db, async (transaction) => {
            const sdRef = doc(db, "sds", id);
            
            // --- READ ---
            const sdDoc = await transaction.get(sdRef);
            if (!sdDoc.exists()) throw new Error("Sub Distributor not found.");
            
            const currentData = sdDoc.data() as SubDistributor;
            const currentWallet = currentData.walletBalance || 0;
            const currentOutstanding = currentData.outstandingAmount || 0;
            
            if (currentWallet < currentOutstanding) {
                throw new Error("Insufficient wallet balance to settle.");
            }
            if (currentOutstanding <= 0) {
                 throw new Error("No outstanding balance to settle.");
            }
            
            // --- WRITE ---
            // 1. Create a ledger entry for the settlement
            const newEntryRef = doc(collection(db, "ledgerEntries"));
            const settlementEntry: Omit<LedgerEntry, 'id'> = {
                sdId: id,
                sdName: name,
                date: new Date().toISOString(),
                type: 'Amount Received', 
                amount: currentOutstanding,
                notes: `Settlement of outstanding balance from wallet.`,
                recordedById: currentUser.uid,
                recordedByName: currentUser.displayName || "Admin",
                balanceAfter: 0,
                paymentChannel: 'Wallet', // Representing internal transfer
                receiverAccount: 'KM Cash Wallet',
            };
            transaction.set(newEntryRef, settlementEntry);

            // 2. Update the SD's balances
            const newWalletBalance = currentWallet - currentOutstanding;
            transaction.update(sdRef, {
                outstandingAmount: 0,
                walletBalance: newWalletBalance
            });
        });
        
        toast({ title: "Success", description: `Rs. ${amountToSettle.toFixed(2)} settled for ${name}. Balances updated.` });
        await fetchData(); // Refresh the list
    } catch (error: any) {
        toast({ title: "Error", description: `Failed to settle balance: ${error.message}`, variant: "destructive" });
    } finally {
        setIsSubmitting(false);
        setIsSettlementDialogOpen(false);
        setSdToSettle(null);
    }
  };

  const availableZones = useMemo(() => {
    if (!formData.regionId) return [];
    return zones.filter(z => z.regionId === formData.regionId);
  }, [formData.regionId, zones]);

  const availableAreas = useMemo(() => {
    if (!formData.zoneId) return [];
    return areas.filter(a => a.zoneId === formData.zoneId);
  }, [formData.zoneId, areas]);

  const availableTerritories = useMemo(() => {
    if (!formData.areaId) return [];
    return territories.filter(t => t.areaId === formData.areaId);
  }, [formData.areaId, territories]);

  const availableTowns = useMemo(() => {
    if (!formData.territoryId) return [];
    return towns.filter(t => t.territoryId === formData.territoryId);
  }, [formData.territoryId, towns]);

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
            <Button onClick={handleDownloadPdf} disabled={filteredSds.length === 0} variant="outline"><Download className="mr-2 h-4 w-4"/>Download PDF</Button>
            <Button onClick={() => setIsOfferDialogOpen(true)} variant="outline"><Gift className="mr-2 h-4 w-4"/>Trade Offers</Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={openAddDialog}>
                  <PlusCircle className="mr-2 h-5 w-5" /> Add New SD
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle className="font-headline flex items-center"><StoreIconLucide className="mr-2 h-6 w-6 text-primary"/>{editingSd ? 'Edit SD' : 'Add New SD'}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
                  <div><Label htmlFor="name">SD Name</Label><Input id="name" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g., Corner Mart" /></div>
                  <div><Label htmlFor="location">Location / Address</Label><Input id="location" name="location" value={formData.location} onChange={handleInputChange} placeholder="e.g., 123 Main St, Anytown" /></div>
                  <div><Label htmlFor="contactPerson">Contact Person</Label><Input id="contactPerson" name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} placeholder="e.g., Mr. John Doe" /></div>
                  <div><Label htmlFor="contactPhone">Contact Phone</Label><Input id="contactPhone" name="contactPhone" type="tel" value={formData.contactPhone} onChange={handleInputChange} placeholder="e.g., 0300-1234567" /></div>
                  <div><Label htmlFor="sdType">SD Type</Label><Input id="sdType" name="sdType" value={formData.sdType} onChange={handleInputChange} placeholder="e.g., General Store, Kiosk" /></div>
                  
                  <div className="p-4 border rounded-md space-y-4">
                    <Label className="font-semibold text-base">Location Hierarchy</Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                       <div className="flex items-end gap-2"><div className="flex-grow"><Label>Region</Label><Select value={formData.regionId} onValueChange={(v) => handleSelectChange('regionId', v)}><SelectTrigger><Globe className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Region"/></SelectTrigger><SelectContent>{regions.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div><Button type="button" size="icon" variant="outline" onClick={() => {setNewLocationName(''); setShowNewRegionDialog(true);}}><PlusCircle className="h-4 w-4"/></Button></div>
                       <div className="flex items-end gap-2"><div className="flex-grow"><Label>Zone</Label><Select value={formData.zoneId} onValueChange={(v) => handleSelectChange('zoneId', v)} disabled={!formData.regionId}><SelectTrigger><Locate className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Zone"/></SelectTrigger><SelectContent>{availableZones.map(z => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent></Select></div><Button type="button" size="icon" variant="outline" onClick={() => {setNewLocationName(''); setShowNewZoneDialog(true);}} disabled={!formData.regionId}><PlusCircle className="h-4 w-4"/></Button></div>
                       <div className="flex items-end gap-2"><div className="flex-grow"><Label>Area</Label><Select value={formData.areaId} onValueChange={(v) => handleSelectChange('areaId', v)} disabled={!formData.zoneId}><SelectTrigger><MapPin className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Area"/></SelectTrigger><SelectContent>{availableAreas.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div><Button type="button" size="icon" variant="outline" onClick={() => {setNewLocationName(''); setShowNewAreaDialog(true);}} disabled={!formData.zoneId}><PlusCircle className="h-4 w-4"/></Button></div>
                       <div className="flex items-end gap-2"><div className="flex-grow"><Label>Territory</Label><Select value={formData.territoryId} onValueChange={(v) => handleSelectChange('territoryId', v)} disabled={!formData.areaId}><SelectTrigger><Milestone className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Territory"/></SelectTrigger><SelectContent>{availableTerritories.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></div><Button type="button" size="icon" variant="outline" onClick={() => {setNewLocationName(''); setShowNewTerritoryDialog(true);}} disabled={!formData.areaId}><PlusCircle className="h-4 w-4"/></Button></div>
                       <div className="flex items-end gap-2"><div className="flex-grow"><Label>Town</Label><Select value={formData.townId} onValueChange={(v) => handleSelectChange('townId', v)} disabled={!formData.territoryId}><SelectTrigger><Map className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Town"/></SelectTrigger><SelectContent>{availableTowns.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></div><Button type="button" size="icon" variant="outline" onClick={() => {setNewLocationName(''); setShowNewTownDialog(true);}} disabled={!formData.territoryId}><PlusCircle className="h-4 w-4"/></Button></div>
                        <div>
                            <Label>Town Type</Label>
                             <RadioGroup onValueChange={(v) => handleSelectChange('townType', v)} value={formData.townType} className="flex space-x-4 pt-2">
                                <div className="flex items-center space-x-2"><RadioGroupItem value="Primary" id="primary" /><Label htmlFor="primary">Primary</Label></div>
                                <div className="flex items-center space-x-2"><RadioGroupItem value="Secondary" id="secondary" /><Label htmlFor="secondary">Secondary</Label></div>
                            </RadioGroup>
                        </div>
                    </div>
                  </div>

                  <div>
                    <Label>Assigned Companies</Label>
                    <Popover open={isCompanyPickerOpen} onOpenChange={setIsCompanyPickerOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" aria-expanded={isCompanyPickerOpen} className="w-full justify-between">
                                <span className="truncate">
                                    {(formData.assignedCompanyIds && formData.assignedCompanyIds.length > 0)
                                        ? `${formData.assignedCompanyIds.length} companies selected`
                                        : "Select companies..."}
                                </span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                                <CommandInput placeholder="Search company..." />
                                <CommandEmpty>No company found.</CommandEmpty>
                                <CommandGroup>
                                    <CommandList>
                                    {companies.map((company) => (
                                        <CommandItem
                                            key={company.id}
                                            value={company.name}
                                            onSelect={() => {
                                                const selectedIds = formData.assignedCompanyIds || [];
                                                const isSelected = selectedIds.includes(company.id);
                                                if (isSelected) {
                                                    setFormData(prev => ({...prev, assignedCompanyIds: selectedIds.filter(id => id !== company.id)}));
                                                } else {
                                                    setFormData(prev => ({...prev, assignedCompanyIds: [...selectedIds, company.id]}));
                                                }
                                            }}
                                        >
                                            <Check className={cn("mr-2 h-4 w-4", (formData.assignedCompanyIds || []).includes(company.id) ? "opacity-100" : "opacity-0")} />
                                            {company.name}
                                        </CommandItem>
                                    ))}
                                    </CommandList>
                                </CommandGroup>
                            </Command>
                        </PopoverContent>
                    </Popover>
                  </div>

                  <div><Label htmlFor="cnic">CNIC</Label><Input id="cnic" name="cnic" value={formData.cnic} onChange={handleInputChange} /></div>
                  <div>
                    <Label htmlFor="customerStatus">Customer Status</Label>
                    <Select value={formData.customerStatus || "Registered"} onValueChange={(value) => handleSelectChange('customerStatus', value as any)}>
                        <SelectTrigger id="customerStatus"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Registered">Registered</SelectItem>
                            <SelectItem value="Unregistered">Unregistered</SelectItem>
                        </SelectContent>
                    </Select>
                  </div>
                  <div><Label htmlFor="ntnNumber">NTN No.</Label><Input id="ntnNumber" name="ntnNumber" value={formData.ntnNumber} onChange={handleInputChange} disabled={isUnregistered} /></div>
                  <div><Label htmlFor="salesTaxNumber">Sales Tax No.</Label><Input id="salesTaxNumber" name="salesTaxNumber" value={formData.salesTaxNumber} onChange={handleInputChange} disabled={isUnregistered}/></div>
                  <div className="grid grid-cols-2 gap-4 items-end">
                    <div>
                        <Label htmlFor="strnStatus">STRN Status</Label>
                        <Select value={formData.strnStatus} onValueChange={(value) => handleSelectChange('strnStatus', value as 'STRN' | 'NON STRN')} disabled={isUnregistered}>
                            <SelectTrigger id="strnStatus"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="STRN">STRN</SelectItem><SelectItem value="NON STRN">NON STRN</SelectItem></SelectContent>
                        </Select>
                    </div>
                    {formData.strnStatus === 'STRN' && !isUnregistered && (
                        <div><Label htmlFor="strnNumber">STRN No.</Label><Input id="strnNumber" name="strnNumber" value={formData.strnNumber} onChange={handleInputChange} /></div>
                    )}
                  </div>
                  <div><Label htmlFor="outstandingAmount">Initial Outstanding Amount (Rs.)</Label><Input id="outstandingAmount" name="outstandingAmount" type="number" step="0.01" value={formData.outstandingAmount} onChange={handleInputChange} placeholder="0.00" disabled={!!editingSd} /></div>
                   <div><Label htmlFor="walletBalance">Initial Wallet Balance (Rs.)</Label><Input id="walletBalance" name="walletBalance" type="number" step="0.01" value={formData.walletBalance || 0} onChange={handleInputChange} placeholder="0.00" /></div>
                </div>
                <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
                  <Button onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin" /> : (editingSd ? 'Save Changes' : 'Add SD')}</Button>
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
                  placeholder="Search SDs..."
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
                <TableHead>SD Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Assigned Companies</TableHead>
                <TableHead>Region</TableHead>
                <TableHead>Zone</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Territory</TableHead>
                <TableHead>Town</TableHead>
                <TableHead>Contact Person</TableHead>
                <TableHead>Contact Phone</TableHead>
                <TableHead>SD Type</TableHead>
                <TableHead>CNIC</TableHead>
                <TableHead>NTN</TableHead>
                <TableHead>Sales Tax #</TableHead>
                <TableHead>Customer Status</TableHead>
                <TableHead>STRN Status</TableHead>
                <TableHead>STRN #</TableHead>
                <TableHead>Added By</TableHead>
                <TableHead className="text-right">Wallet Balance</TableHead>
                <TableHead className="text-right">Outstanding Amt.</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSds.map((sd) => {
                const canSettle = (sd.outstandingAmount || 0) > 0 && (sd.walletBalance || 0) >= (sd.outstandingAmount || 0);
                return (
                  <TableRow key={sd.id}>
                    <TableCell className="font-mono">{sd.sdCode || sd.id.substring(0,8)}</TableCell>
                    <TableCell className="font-medium">{sd.name}</TableCell>
                    <TableCell>{sd.assignedCompanyNames?.join(', ') || 'N/A'}</TableCell>
                    <TableCell>{sd.regionName || '-'}</TableCell>
                    <TableCell>{sd.zoneName || '-'}</TableCell>
                    <TableCell>{sd.areaName || '-'}</TableCell>
                    <TableCell>{sd.territoryName || '-'}</TableCell>
                    <TableCell>{sd.townName || '-'}</TableCell>
                    <TableCell>{sd.contactPerson}</TableCell>
                    <TableCell>{sd.contactPhone}</TableCell>
                    <TableCell>{sd.sdType}</TableCell>
                    <TableCell>{sd.cnic || 'N/A'}</TableCell>
                    <TableCell>{sd.ntnNumber || 'N/A'}</TableCell>
                    <TableCell>{sd.salesTaxNumber || 'N/A'}</TableCell>
                    <TableCell>{sd.customerStatus || 'N/A'}</TableCell>
                    <TableCell>{sd.strnStatus || 'N/A'}</TableCell>
                    <TableCell>{sd.strnNumber || 'N/A'}</TableCell>
                    <TableCell>{sd.tsoName || 'N/A'}</TableCell>
                    <TableCell className={`text-right font-semibold ${(sd.walletBalance || 0) <= 0 ? 'text-red-600' : 'text-green-600'}`}>Rs. {(sd.walletBalance || 0).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end">
                          <span className="font-semibold text-red-600">Rs. {(sd.outstandingAmount || 0).toFixed(2)}</span>
                          {(sd.outstandingAmount || 0) > 0.01 && <CreditHistoryPopover sdId={sd.id} onOrderClick={handleViewBill} />}
                      </div>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      {canSettle && (
                        <Button variant="outline" size="sm" onClick={() => { setSdToSettle(sd); setIsSettlementDialogOpen(true); }}>
                          <RefreshCw className="h-4 w-4 mr-2" /> Settle Balance
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => handleViewLedger(sd.id)}>
                          <BookOpen className="h-4 w-4 mr-2" /> Ledger
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleEdit(sd)} aria-label="Edit SD" disabled={isSubmitting}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="icon" onClick={() => handleDelete(sd.id)} aria-label="Delete SD" disabled={isSubmitting}>
                        <Trash2 className="h-4 w-4" />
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
    
    {renderAddLocationDialog(showNewRegionDialog, setShowNewRegionDialog, "Add New Region", () => handleAddNewLocation("Region"))}
    {renderAddLocationDialog(showNewZoneDialog, setShowNewZoneDialog, "Add New Zone", () => handleAddNewLocation("Zone"))}
    {renderAddLocationDialog(showNewAreaDialog, setShowNewAreaDialog, "Add New Area", () => handleAddNewLocation("Area"))}
    {renderAddLocationDialog(showNewTerritoryDialog, setShowNewTerritoryDialog, "Add New Territory", () => handleAddNewLocation("Territory"))}
    {renderAddLocationDialog(showNewTownDialog, setShowNewTownDialog, "Add New Town", () => handleAddNewLocation("Town"))}

    <TradeOfferManagement isOpen={isOfferDialogOpen} onOpenChange={setIsOfferDialogOpen} />

    <Dialog open={isBillDialogOpen} onOpenChange={setIsBillDialogOpen}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-headline flex items-center"><Printer className="mr-2 h-6 w-6 text-primary"/>Order Bill</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[70vh]">
          {selectedOrderBill && <OrderBillView order={selectedOrderBill} products={products} />}
        </ScrollArea>
        <DialogFooter className="gap-2 sm:justify-end no-print">
          <Button onClick={() => selectedOrderBill && handleDownloadPdf()} className="bg-green-600 hover:bg-green-700">
              <Download className="mr-2 h-4 w-4" /> Download PDF
          </Button>
          <Button onClick={() => { if (typeof window !== 'undefined') window.print(); }} className="bg-accent hover:bg-accent/90">
            <Printer className="mr-2 h-4 w-4" /> Print Bill
          </Button>
          <DialogClose asChild><Button type="button" variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog open={isSettlementDialogOpen} onOpenChange={setIsSettlementDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Balance Settlement</AlertDialogTitle>
            <AlertDialogDescription>
                Are you sure you want to settle the outstanding balance for <strong>{sdToSettle?.name}</strong>?
                <br /><br />
                An amount of <strong className="text-destructive">Rs. {(sdToSettle?.outstandingAmount || 0).toFixed(2)}</strong> will be deducted from their wallet and their outstanding balance will be set to zero. This action will be recorded in their ledger.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSettleBalance} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin mr-2" /> : null}
                Confirm & Settle
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

    
