
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Loader2, DollarSign, Banknote, Landmark, Search, TrendingUp, TrendingDown, CreditCard, ReceiptText, ShoppingBag, ArrowRightLeft, HandCoins, Building, FilePenLine, Download, Fuel, CalendarIcon, User, WalletCards, View, Edit, Trash2, Filter, Zap, Wrench, Wallet, BookOpen, Repeat, Car, Landmark as TaxationIcon } from 'lucide-react';
import type { SubDistributor, Payment, Order, Voucher, Company, DeliveryMan, UserProfile, ReceiverAccount, LedgerEntry, Employee } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { collection, getDocs, query, orderBy, runTransaction, doc, addDoc, where, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfDay, endOfDay, isWithinInterval, format, startOfMonth, endOfMonth } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { addReportFooter, addReportHeader, getHeadStyles } from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';
import UnifiedDateFilter from '../shared/UnifiedDateFilter';
import type { DateRange } from 'react-day-picker';
import { receiverAccounts as receiverAccountConstants, banks, mobileServices } from '@/lib/constants';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import BalanceSheetTab from './BalanceSheetTab';


const paymentSchema = z.object({
  amount: z.coerce.number().positive("Amount must be a positive number."),
  paymentMethod: z.enum(['Online', 'Cash', 'Cheque']),
  notes: z.string().optional(),
});
type PaymentFormValues = z.infer<typeof paymentSchema>;

const voucherSchema = z.object({
  amount: z.coerce.number().positive("Amount must be a positive number."),
  type: z.enum(['Company Payment', 'Miscellaneous Expense', 'Fuel Payment', 'Employee Salary', 'Utility Bill', 'Maintenance', 'SD Loan Repayment', 'Internal Loan', 'Investment', 'Taxation', 'Credit Notes']),
  paidFromAccountId: z.string().optional(),
  companyId: z.string().optional(),
  
  // Misc Expense Fields
  payeeName: z.string().optional(),
  purpose: z.string().optional(),
  description: z.string().optional(),
  miscPaymentMethod: z.string().optional(),

  // Company Payment & Investment Fields
  companyPaymentMethod: z.string().optional(),
  bankPaymentMethod: z.string().optional(),
  mobileService: z.string().optional(),
  cashHandingOverPersonName: z.string().optional(),
  cashHandingOverPersonCnic: z.string().optional(),
  cashHandedOverToPersonName: z.string().optional(),
  cashHandedOverToPersonCnic: z.string().optional(),

  details: z.string().optional(),
  slipNo: z.string().optional(),
  payOrderNo: z.string().optional(),
  chequeNo: z.string().optional(),
  bankName: z.string().optional(),
  transactionId: z.string().optional(),
  dbNumber: z.string().optional(),
  
  // Fuel Payment Fields
  valueUnit: z.string().optional(),
  fuelType: z.string().optional(),
  employeeId: z.string().optional(),
  redemptionDate: z.date().optional(),
  fuelStationName: z.string().optional(),
  
  // Salary Fields
  payPeriodStartDate: z.date().optional(),
  payPeriodEndDate: z.date().optional(),
  basicSalary: z.coerce.number().optional(),
  allowances: z.coerce.number().optional(),
  deductions: z.coerce.number().optional(),
  deductionDetails: z.string().optional(),
  salaryPaymentMethod: z.string().optional(),
  
  // Utility Bill Fields
  utilityType: z.string().optional(),
  billDueDate: z.date().optional(),
  billPaymentDate: z.date().optional(),
  billSubmittingPerson: z.string().optional(),
  billPaymentMethod: z.string().optional(),
  
  // Maintenance Fields
  serviceVendorName: z.string().optional(),
  vendorContact: z.string().optional(),
  assetName: z.string().optional(),
  serviceDescription: z.string().optional(),
  vendorInvoiceNumber: z.string().optional(),
  invoiceDate: z.date().optional(),
  partsCost: z.coerce.number().optional(),
  laborCost: z.coerce.number().optional(),
  otherCharges: z.coerce.number().optional(),
  maintenancePaymentMethod: z.string().optional(),

  // SD Loan Repayment Fields
  sdId: z.string().optional(),
  deliveryManId: z.string().optional(),
  loanDate: z.date().optional(),
  
  // Internal Loan
  loanDirection: z.enum(['Loan Received by KM', 'Loan Repaid by KM']).optional(),
  lenderName: z.string().optional(),
  receivingKmAccount: z.string().optional(),

  // Investment
  investmentType: z.string().optional(),
  vehicleMake: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleCapacity: z.string().optional(),
  vehicleInvestmentType: z.string().optional(),
  verifyingPersonName: z.string().optional(),
  verifyingPersonRole: z.string().optional(),

  // Taxation
  taxationType: z.string().optional(),
  taxName: z.string().optional(),


}).refine(data => {
    if (data.type === 'Miscellaneous Expense') return !!data.payeeName && !!data.purpose;
    if (data.type === 'Company Payment') return !!data.companyId && data.companyId.length > 0;
    if (data.type === 'Fuel Payment') return !!data.employeeId && data.employeeId.length > 0 && !!data.fuelType;
    if (data.type === 'Employee Salary') return !!data.employeeId && !!data.payPeriodStartDate && !!data.payPeriodEndDate;
    if (data.type === 'Utility Bill') return !!data.utilityType && !!data.billDueDate && !!data.billPaymentDate && !!data.billSubmittingPerson && !!data.billPaymentMethod;
    if (data.type === 'Maintenance') return !!data.assetName && !!data.serviceDescription;
    if (data.type === 'SD Loan Repayment') return !!data.sdId && !!data.deliveryManId && !!data.loanDate;
    if (data.type === 'Internal Loan') {
      if (data.loanDirection === 'Loan Received by KM') return !!data.lenderName && !!data.receivingKmAccount;
      if (data.loanDirection === 'Loan Repaid by KM') return !!data.lenderName && !!data.paidFromAccountId;
    }
    if (data.type === 'Investment') return !!data.investmentType && !!data.paidFromAccountId;
    if (data.type === 'Taxation') return !!data.taxationType && !!data.paidFromAccountId;
    if (data.type === 'Credit Notes') return data.amount > 0;
    return true;
}, {
    message: "Required fields are missing for the selected voucher type.",
    path: ["details"],
});

type VoucherFormValues = z.infer<typeof voucherSchema>;

interface PaymentManagementProps {
  setActiveView: (view: string, data?: any) => void;
}

export default function PaymentManagement({ setActiveView }: PaymentManagementProps) {
  const [sds, setSds] = useState<SubDistributor[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [deliveryMen, setDeliveryMen] = useState<DeliveryMan[]>([]);
  const [employeesForFuel, setEmployeesForFuel] = useState<{id: string, name: string, type: 'TSO' | 'Delivery Man', vehicleNumber?: string}[]>([]);
  const [employeesForSalary, setEmployeesForSalary] = useState<Employee[]>([]);
  const [receiverAccounts, setReceiverAccounts] = useState<ReceiverAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [selectedSd, setSelectedSd] = useState<SubDistributor | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const { currentUser } = useAuth();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("summary");
  const [editingVoucher, setEditingVoucher] = useState<Voucher | null>(null);
  const [viewingVoucher, setViewingVoucher] = useState<Voucher | null>(null);
  const [voucherToDelete, setVoucherToDelete] = useState<Voucher | null>(null);
  const [isVoucherFormOpen, setIsVoucherFormOpen] = useState(false);
  const [isVoucherViewOpen, setIsVoucherViewOpen] = useState(false);
  const [isVoucherDeleteOpen, setIsVoucherDeleteOpen] = useState(false);
  const [isDebitCreditDialogOpen, setIsDebitCreditDialogOpen] = useState(false);
  const [isInternalLoanDialogOpen, setIsInternalLoanDialogOpen] = useState(false);
  
  // State for the new Debit/Credit form
  const [manualVoucherData, setManualVoucherData] = useState({
      target: 'SD',
      sdId: '',
      companyId: '',
      debitOrCredit: 'Credit',
      amount: 0,
      paidFromAccountId: '',
      notes: '',
      paymentChannel: 'Bank',
      bankPaymentMethod: 'Online Transfer',
      mobileService: 'JazzCash',
      bankName: '',
      chequeNo: '',
      slipNo: '',
      dbNumber: '',
      transactionId: '',
      payOrderNo: '',
      cashHandingOverPersonName: '',
      cashHandingOverPersonCnic: '',
      cashHandedOverToPersonName: '',
      cashHandedOverToPersonCnic: '',
  });

  const [voucherDateRange, setVoucherDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
  const [voucherTypeFilter, setVoucherTypeFilter] = useState('all');
  const [orderPaymentDateRange, setOrderPaymentDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });


  const paymentForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: 0, paymentMethod: 'Cash', notes: '' },
  });
  
  const voucherForm = useForm<VoucherFormValues>({
    resolver: zodResolver(voucherSchema),
    defaultValues: { amount: 0, type: 'Miscellaneous Expense', paidFromAccountId: '', details: '', slipNo: '', payOrderNo: '', chequeNo: '', bankName: '', companyId: '', valueUnit: '', fuelType: '', employeeId: '', redemptionDate: new Date(), fuelStationName: '', payPeriodStartDate: new Date(), payPeriodEndDate: new Date(), basicSalary: 0, allowances: 0, deductions: 0, deductionDetails: '', salaryPaymentMethod: 'Bank Transfer', utilityType: '', billDueDate: new Date(), billPaymentDate: new Date(), billSubmittingPerson: '', billPaymentMethod: 'Online Transfer', transactionId: '', serviceVendorName: '', vendorContact: '', assetName: '', serviceDescription: '', vendorInvoiceNumber: '', invoiceDate: new Date(), partsCost: 0, laborCost: 0, otherCharges: 0, maintenancePaymentMethod: 'Bank Transfer' },
  });
  const { watch: watchVoucherType, control: voucherControl, register: registerVoucher, handleSubmit: handleVoucherSubmit, setValue, reset: resetVoucherForm, formState: { errors: voucherErrors } } = voucherForm;
  const voucherType = watchVoucherType('type');
  const selectedEmployeeId = watchVoucherType('employeeId');
  const watchedBasicSalary = watchVoucherType('basicSalary');
  const watchedAllowances = watchVoucherType('allowances');
  const watchedDeductions = watchVoucherType('deductions');
  const watchedPartsCost = watchVoucherType('partsCost');
  const watchedLaborCost = watchVoucherType('laborCost');
  const watchedOtherCharges = watchVoucherType('otherCharges');
  const watchedSalaryPaymentMethod = watchVoucherType('salaryPaymentMethod');
  const watchedMaintenancePaymentMethod = watchVoucherType('maintenancePaymentMethod');
  const watchedUtilityPaymentMethod = watchVoucherType('billPaymentMethod');
  const watchedMiscPaymentMethod = watchVoucherType('miscPaymentMethod');
  const watchedCompanyPaymentMethod = watchVoucherType('companyPaymentMethod');
  const watchedBankPaymentMethod = watchVoucherType('bankPaymentMethod');
  const watchedLoanDirection = watchVoucherType('loanDirection');
  const watchedInvestmentType = watchVoucherType('investmentType');
  const watchedTaxationType = watchVoucherType('taxationType');
  
  const netSalary = useMemo(() => {
    const basic = Number(watchedBasicSalary) || 0;
    const allowances = Number(watchedAllowances) || 0;
    const deductions = Number(watchedDeductions) || 0;
    return (basic + allowances) - deductions;
  }, [watchedBasicSalary, watchedAllowances, watchedDeductions]);

  const maintenanceSubtotal = useMemo(() => {
      const parts = Number(watchedPartsCost) || 0;
      const labor = Number(watchedLaborCost) || 0;
      const other = Number(watchedOtherCharges) || 0;
      return parts + labor + other;
  }, [watchedPartsCost, watchedLaborCost, watchedOtherCharges]);

  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const [sdsSnap, paymentsSnap, ordersSnap, vouchersSnap, companiesSnap, deliveryMenSnap, tsoSnap, receiverAccountsSnap, ledgerEntriesSnap, employeesSnap] = await Promise.all([
        getDocs(query(collection(db, 'sds'), orderBy('name'))),
        getDocs(query(collection(db, 'manualPayments'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'orders'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'vouchers'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'companies'), orderBy('name'))),
        getDocs(collection(db, 'deliveryMen')),
        getDocs(query(collection(db, "users"), where("role", "==", "tso"))),
        getDocs(collection(db, 'receiverAccounts')),
        getDocs(query(collection(db, 'ledgerEntries'), orderBy('date', 'desc'))),
        getDocs(query(collection(db, 'employees'), orderBy('name'))),
      ]);
      setSds(sdsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubDistributor)));
      setPayments(paymentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Payment)));
      setOrders(ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      setVouchers(vouchersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Voucher)));
      setCompanies(companiesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company)));
      setReceiverAccounts(receiverAccountsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ReceiverAccount)));
      setLedgerEntries(ledgerEntriesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as LedgerEntry)));
      
      const deliveryMenList = deliveryMenSnap.docs.map(doc => {
        const data = doc.data() as DeliveryMan;
        return { id: doc.id, name: data.name, type: 'Delivery Man' as const, vehicleNumber: data.vehicleNumber };
      });
      const tsoList = tsoSnap.docs.map(doc => {
        const data = doc.data() as UserProfile;
        return { id: doc.id, name: data.displayName || 'Unnamed TSO', type: 'TSO' as const, vehicleNumber: '' };
      });

      setDeliveryMen(deliveryMenList);
      setEmployeesForFuel([...deliveryMenList, ...tsoList].sort((a,b) => a.name.localeCompare(b.name)));
      setEmployeesForSalary(employeesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Employee)));

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: 'Error', description: 'Failed to fetch financial data.', variant: 'destructive' });
    }
    setIsLoading(false);
  }, [toast, currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selectedVehicleNumber = useMemo(() => {
      if (!selectedEmployeeId) return '';
      return employeesForFuel.find(dm => dm.id === selectedEmployeeId)?.vehicleNumber || 'N/A';
  }, [selectedEmployeeId, employeesForFuel]);

  useEffect(() => {
    if (voucherType === 'Employee Salary') {
        setValue('amount', netSalary, { shouldValidate: true });
    } else if (voucherType === 'Maintenance') {
        setValue('amount', maintenanceSubtotal, { shouldValidate: true });
    }
  }, [netSalary, maintenanceSubtotal, voucherType, setValue]);


  const handleOpenPaymentDialog = (sd: SubDistributor) => {
    setSelectedSd(sd);
    paymentForm.reset();
    setIsPaymentDialogOpen(true);
  };

  const onPaymentSubmit = async (data: PaymentFormValues) => {
    if (!selectedSd || !currentUser) return;
    setIsSubmitting(true);
    try {
      await runTransaction(db, async (transaction) => {
        const sdRef = doc(db, "sds", selectedSd.id);
        const sdDoc = await transaction.get(sdRef);
        if (!sdDoc.exists()) throw new Error("Sub Distributor not found.");

        const sdData = sdDoc.data() as SubDistributor;
        const newOutstandingAmount = (sdData.outstandingAmount || 0) - data.amount;
        transaction.update(sdRef, { outstandingAmount: newOutstandingAmount });

        const paymentDocRef = doc(collection(db, "manualPayments"));
        const paymentData: Omit<Payment, 'id'> = {
          sdId: selectedSd.id,
          sdName: sdData.name,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          date: new Date().toISOString(),
          notes: data.notes || '',
          recordedById: currentUser.uid,
          recordedByName: currentUser.displayName || 'Admin',
          receiverAccount: 'KM Cash Wallet', // Manual payments default to cash
        };
        transaction.set(paymentDocRef, paymentData);
      });
      toast({ title: 'Success', description: `Payment for ${selectedSd.name} recorded.` });
      fetchData();
      setIsPaymentDialogOpen(false);
    } catch (error: any) {
      toast({ title: 'Error', description: `Failed to record payment: ${error.message}`, variant: 'destructive' });
    }
    setIsSubmitting(false);
  };
  
const onVoucherSubmit = async (data: VoucherFormValues) => {
    if (!currentUser) return;
    setIsSubmitting(true);

    try {
        await runTransaction(db, async (transaction) => {
            const isInternalLoan = data.type === 'Internal Loan';
            const isLoanReceived = isInternalLoan && data.loanDirection === 'Loan Received by KM';
            const isCreditNotesVoucher = data.type === 'Credit Notes';

            let accountIdToUpdate: string | undefined;
            let operation: 'credit' | 'debit' | 'none' = 'none';
            
            if (isCreditNotesVoucher) {
                accountIdToUpdate = 'Credit Notes';
                operation = 'credit';
            } else if (isInternalLoan) {
                if (isLoanReceived) {
                    if (!data.receivingKmAccount) throw new Error("Receiving KM account is required for receiving a loan.");
                    accountIdToUpdate = data.receivingKmAccount;
                    operation = 'credit';
                } else { // Loan Repaid by KM
                    if (!data.paidFromAccountId) throw new Error("Paying KM account is required for repaying a loan.");
                    accountIdToUpdate = data.paidFromAccountId;
                    operation = 'debit';
                }
            } else if (data.paidFromAccountId) {
                accountIdToUpdate = data.paidFromAccountId;
                operation = 'debit';
            }

            if (accountIdToUpdate && operation !== 'none') {
                const accountRef = doc(db, "receiverAccounts", accountIdToUpdate);
                const accountDoc = await transaction.get(accountRef);

                let currentBalance = 0;
                if (accountDoc.exists()) {
                    currentBalance = accountDoc.data().balance || 0;
                } else {
                    if (operation === 'debit') {
                        throw new Error(`Account "${accountIdToUpdate}" not found.`);
                    }
                }
                
                if (operation === 'debit' && currentBalance < data.amount) {
                    throw new Error(`Insufficient balance in ${accountIdToUpdate}. Available: Rs. ${currentBalance.toFixed(2)}`);
                }

                const newBalance = operation === 'debit' ? currentBalance - data.amount : currentBalance + data.amount;
                transaction.set(accountRef, { balance: newBalance }, { merge: true });
            }
            
            const baseVoucherData = {
                amount: data.amount,
                type: data.type,
                date: new Date().toISOString(),
                recordedById: currentUser.uid,
                recordedByName: currentUser.displayName || 'Admin',
                details: data.details || data.description || '',
            };

            let finalVoucherData: any;
            
            switch (data.type) {
                case 'Credit Notes':
                    finalVoucherData = { ...baseVoucherData, details: data.description || '' };
                    break;
                case 'Internal Loan':
                    finalVoucherData = {
                        ...baseVoucherData,
                        loanDirection: data.loanDirection,
                        lenderName: data.lenderName || '',
                        receivingKmAccount: data.receivingKmAccount || '',
                        paidFromAccountId: isLoanReceived ? '' : (data.paidFromAccountId || ''),
                        paidFromAccountName: isLoanReceived ? '' : (receiverAccounts.find(acc => acc.id === data.paidFromAccountId)?.id || data.paidFromAccountId || ''),
                        companyPaymentMethod: data.companyPaymentMethod || '',
                        bankPaymentMethod: data.bankPaymentMethod || '',
                        mobileService: data.mobileService || '',
                        slipNo: data.slipNo || '',
                        chequeNo: data.chequeNo || '',
                        dbNumber: data.dbNumber || '',
                        payOrderNo: data.payOrderNo || '',
                        bankName: data.bankName || '',
                        transactionId: data.transactionId || '',
                        cashHandingOverPersonName: data.cashHandingOverPersonName || '',
                        cashHandingOverPersonCnic: data.cashHandingOverPersonCnic || '',
                        cashHandedOverToPersonName: data.cashHandedOverToPersonName || '',
                        cashHandedOverToPersonCnic: data.cashHandedOverToPersonCnic || '',
                        verifyingPersonName: data.verifyingPersonName || '',
                        verifyingPersonRole: data.verifyingPersonRole || '',
                    };
                    break;
                case 'Company Payment':
                    const selectedCompanyPayment = companies.find(c => c.id === data.companyId);
                    finalVoucherData = {
                        ...baseVoucherData,
                        paidFromAccountId: data.paidFromAccountId || '',
                        paidFromAccountName: receiverAccounts.find(acc => acc.id === data.paidFromAccountId)?.id || data.paidFromAccountId || '',
                        companyId: data.companyId || '',
                        companyName: selectedCompanyPayment?.name || '',
                        companyPaymentMethod: data.companyPaymentMethod || '',
                        bankPaymentMethod: data.bankPaymentMethod || '',
                        mobileService: data.mobileService || '',
                        slipNo: data.slipNo || '',
                        chequeNo: data.chequeNo || '',
                        dbNumber: data.dbNumber || '',
                        payOrderNo: data.payOrderNo || '',
                        bankName: data.bankName || '',
                        transactionId: data.transactionId || '',
                        cashHandingOverPersonName: data.cashHandingOverPersonName || '',
                        cashHandingOverPersonCnic: data.cashHandingOverPersonCnic || '',
                        cashHandedOverToPersonName: data.cashHandedOverToPersonName || '',
                        cashHandedOverToPersonCnic: data.cashHandedOverToPersonCnic || '',
                        verifyingPersonName: data.verifyingPersonName || '',
                        verifyingPersonRole: data.verifyingPersonRole || '',
                    };
                    break;
                 case 'Investment':
                     finalVoucherData = {
                         ...baseVoucherData,
                        paidFromAccountId: data.paidFromAccountId,
                        paidFromAccountName: receiverAccounts.find(acc => acc.id === data.paidFromAccountId)?.id || data.paidFromAccountId,
                        investmentType: data.investmentType,
                        companyPaymentMethod: data.companyPaymentMethod,
                        bankPaymentMethod: data.bankPaymentMethod,
                        mobileService: data.mobileService,
                        slipNo: data.slipNo,
                        chequeNo: data.chequeNo,
                        dbNumber: data.dbNumber,
                        payOrderNo: data.payOrderNo,
                        bankName: data.bankName,
                        transactionId: data.transactionId,
                        cashHandingOverPersonName: data.cashHandingOverPersonCnic,
                        cashHandedOverToPersonName: data.cashHandedOverToPersonCnic,
                        verifyingPersonName: data.verifyingPersonName,
                        verifyingPersonRole: data.verifyingPersonRole,
                        vehicleMake: data.vehicleMake,
                        vehicleModel: data.vehicleModel,
                        vehicleCapacity: data.vehicleCapacity,
                        vehicleInvestmentType: data.vehicleInvestmentType,
                     };
                    break;
                case 'Taxation':
                     finalVoucherData = {
                        ...baseVoucherData,
                        paidFromAccountId: data.paidFromAccountId,
                        paidFromAccountName: receiverAccounts.find(acc => acc.id === data.paidFromAccountId)?.id || data.paidFromAccountId,
                        taxationType: data.taxationType,
                        taxName: data.taxName,
                        companyPaymentMethod: data.companyPaymentMethod,
                        bankPaymentMethod: data.bankPaymentMethod,
                        mobileService: data.mobileService,
                        slipNo: data.slipNo,
                        chequeNo: data.chequeNo,
                        dbNumber: data.dbNumber,
                        payOrderNo: data.payOrderNo,
                        bankName: data.bankName,
                        transactionId: data.transactionId,
                        cashHandingOverPersonName: data.cashHandingOverPersonCnic,
                        cashHandedOverToPersonName: data.cashHandedOverToPersonCnic,
                        verifyingPersonName: data.verifyingPersonName,
                        verifyingPersonRole: data.verifyingPersonRole,
                     };
                    break;
                case 'Miscellaneous Expense':
                     finalVoucherData = {
                        ...baseVoucherData,
                        payeeName: data.payeeName, purpose: data.purpose, description: data.description, miscPaymentMethod: data.miscPaymentMethod, transactionId: data.transactionId, chequeNo: data.chequeNo, bankName: data.bankName, paidFromAccountId: data.paidFromAccountId, paidFromAccountName: data.paidFromAccountId
                     };
                    break;

                case 'Fuel Payment':
                    const fuelEmployee = employeesForFuel.find(e => e.id === data.employeeId);
                    finalVoucherData = {
                        ...baseVoucherData,
                        valueUnit: data.valueUnit, fuelType: data.fuelType, employeeId: data.employeeId, employeeName: fuelEmployee?.name, vehicleNumber: fuelEmployee?.vehicleNumber, redemptionDate: data.redemptionDate?.toISOString(), fuelStationName: data.fuelStationName, paidFromAccountId: data.paidFromAccountId, paidFromAccountName: data.paidFromAccountId
                    };
                    break;
                case 'Employee Salary':
                    const salaryEmployee = employeesForSalary.find(e => e.id === data.employeeId);
                    finalVoucherData = {
                        ...baseVoucherData,
                         employeeId: data.employeeId, employeeName: salaryEmployee?.name, payPeriodStartDate: data.payPeriodStartDate?.toISOString(), payPeriodEndDate: data.payPeriodEndDate?.toISOString(), basicSalary: data.basicSalary, allowances: data.allowances, deductions: data.deductions, deductionDetails: data.deductionDetails, netSalary: netSalary, salaryPaymentMethod: data.salaryPaymentMethod, transactionId: data.transactionId, chequeNo: data.chequeNo, bankName: data.bankName, paidFromAccountId: data.paidFromAccountId, paidFromAccountName: data.paidFromAccountId
                    };
                    break;
                case 'Utility Bill':
                    finalVoucherData = {
                        ...baseVoucherData,
                        utilityType: data.utilityType, billDueDate: data.billDueDate?.toISOString(), billPaymentDate: data.billPaymentDate?.toISOString(), billSubmittingPerson: data.billSubmittingPerson, billPaymentMethod: data.billPaymentMethod, transactionId: data.transactionId, chequeNo: data.chequeNo, bankName: data.bankName, paidFromAccountId: data.paidFromAccountId, paidFromAccountName: data.paidFromAccountId
                    };
                    break;
                case 'Maintenance':
                    finalVoucherData = {
                        ...baseVoucherData,
                        assetName: data.assetName, serviceDescription: data.serviceDescription, serviceVendorName: data.serviceVendorName, vendorContact: data.vendorContact, vendorInvoiceNumber: data.vendorInvoiceNumber, invoiceDate: data.invoiceDate?.toISOString(), partsCost: data.partsCost, laborCost: data.laborCost, otherCharges: data.otherCharges, subtotal: maintenanceSubtotal, maintenancePaymentMethod: data.maintenancePaymentMethod, transactionId: data.transactionId, chequeNo: data.chequeNo, bankName: data.bankName, paidFromAccountId: data.paidFromAccountId, paidFromAccountName: data.paidFromAccountId
                    };
                    break;
                case 'SD Loan Repayment':
                    const loanSd = sds.find(s => s.id === data.sdId);
                    const loanDm = deliveryMen.find(d => d.id === data.deliveryManId);
                    finalVoucherData = {
                        ...baseVoucherData,
                        sdId: data.sdId, sdName: loanSd?.name, deliveryManId: data.deliveryManId, deliveryManName: loanDm?.name, loanDate: data.loanDate?.toISOString(), paidFromAccountId: data.paidFromAccountId, paidFromAccountName: data.paidFromAccountId
                    };
                    break;
                default:
                    finalVoucherData = baseVoucherData;
            }
            
            if (editingVoucher) {
                const voucherRef = doc(db, "vouchers", editingVoucher.id);
                transaction.update(voucherRef, finalVoucherData);
            } else {
                const voucherDocRef = doc(collection(db, "vouchers"));
                const completeVoucherData = { ...finalVoucherData, voucherId: `VCH-${voucherDocRef.id.substring(0, 6).toUpperCase()}` };
                transaction.set(voucherDocRef, completeVoucherData);
            }
        });

        toast({ title: 'Success', description: `Voucher ${editingVoucher ? 'updated' : 'recorded'} successfully.` });
        fetchData();
        resetVoucherForm();
        setIsVoucherFormOpen(false);
        setIsInternalLoanDialogOpen(false);
        setEditingVoucher(null);

    } catch (error: any) {
        toast({ title: 'Error', description: `Failed to save voucher: ${error.message}`, variant: 'destructive' });
    }
    setIsSubmitting(false);
};


  const handleOpenVoucherForm = (voucher?: Voucher) => {
    if (voucher) {
        setEditingVoucher(voucher);
        resetVoucherForm({
            ...voucher,
            redemptionDate: voucher.redemptionDate ? new Date(voucher.redemptionDate) : undefined,
            payPeriodStartDate: voucher.payPeriodStartDate ? new Date(voucher.payPeriodStartDate) : undefined,
            payPeriodEndDate: voucher.payPeriodEndDate ? new Date(voucher.payPeriodEndDate) : undefined,
            billDueDate: voucher.billDueDate ? new Date(voucher.billDueDate) : undefined,
            billPaymentDate: voucher.billPaymentDate ? new Date(voucher.billPaymentDate) : undefined,
            invoiceDate: voucher.invoiceDate ? new Date(voucher.invoiceDate) : undefined,
            loanDate: voucher.loanDate ? new Date(voucher.loanDate) : undefined,
        });
    } else {
        setEditingVoucher(null);
        resetVoucherForm();
    }
    
    if (voucher?.type === 'Internal Loan') {
      setIsInternalLoanDialogOpen(true);
    } else {
      setIsVoucherFormOpen(true);
    }
  };
  
  const handleViewVoucher = (voucher: Voucher) => {
    setViewingVoucher(voucher);
    setIsVoucherViewOpen(true);
  };
  
  const handleDeleteVoucher = async () => {
    if (!voucherToDelete) return;
    setIsSubmitting(true);
    try {
        await deleteDoc(doc(db, "vouchers", voucherToDelete.id));
        toast({ title: "Success", description: "Voucher deleted. Note: Account balance was not automatically adjusted." });
        fetchData();
        setIsVoucherDeleteOpen(false);
    } catch(error: any) {
        toast({ title: "Error", description: `Could not delete voucher: ${error.message}`, variant: "destructive" });
    }
    setIsSubmitting(false);
  };


  const summary = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());

    const dailyVouchers = vouchers.filter(v => isWithinInterval(new Date(v.date), { start: todayStart, end: todayEnd }) && v.type !== 'Credit Notes');
    const monthlyVouchers = vouchers.filter(v => isWithinInterval(new Date(v.date), { start: startOfMonth(new Date()), end: endOfMonth(new Date()) }) && v.type !== 'Credit Notes');

    const dailyExpenses = dailyVouchers.reduce((acc, v) => acc + (v.amount || 0), 0);
    const monthlyExpenses = monthlyVouchers.reduce((acc, v) => acc + (v.amount || 0), 0);
    
    // Daily Income per account
    const dailyIncomeByAccount: Record<string, number> = {};
    const paymentsToday = ledgerEntries.filter(p => isWithinInterval(new Date(p.date), {start: todayStart, end: todayEnd}) && p.type === 'Amount Received');
    
    paymentsToday.forEach(p => {
        const account = p.receiverAccount || 'Unknown';
        dailyIncomeByAccount[account] = (dailyIncomeByAccount[account] || 0) + (p.amount || 0);
    });

    const totalDailyIncome = Object.values(dailyIncomeByAccount).reduce((sum, amount) => sum + amount, 0);

    return {
      totalOutstanding: sds.reduce((acc, sd) => acc + (sd.outstandingAmount || 0), 0),
      dailyIncomeByAccount,
      totalDailyIncome,
      dailyExpenses,
      monthlyExpenses,
    };
  }, [sds, ledgerEntries, vouchers]);

  const filteredSds = sds.filter(sd => 
    (sd.outstandingAmount || 0) > 0 &&
    (sd.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
     (sd.contactPerson || '').toLowerCase().includes(searchTerm.toLowerCase()))
  );
  
  const filteredVouchers = useMemo(() => {
    return vouchers
      .filter(v => voucherTypeFilter === 'all' || v.type === voucherTypeFilter)
      .filter(v => {
        const matchesDate = voucherDateRange?.from && voucherDateRange?.to ? isWithinInterval(new Date(v.date), { start: startOfDay(voucherDateRange.from), end: endOfDay(voucherDateRange.to) }) : true;
        return matchesDate;
    });
  }, [vouchers, voucherTypeFilter, voucherDateRange]);

  const filteredOrderPayments = useMemo(() => {
    return orders.filter(o => {
      const matchesDate = orderPaymentDateRange?.from && orderPaymentDateRange?.to ? isWithinInterval(new Date(o.date), { start: startOfDay(orderPaymentDateRange.from), end: endOfDay(orderPaymentDateRange.to) }) : true;
      return matchesDate;
    });
  }, [orders, orderPaymentDateRange]);

  
  const handleDownloadVouchers = () => {
    const doc = new jsPDF();
    const dataToExport = filteredVouchers.filter(v => v.type !== 'Credit Notes');
    addReportHeader(doc, "Recent Vouchers / Expenses");
    
    (doc as any).autoTable({
        head: [['Date', 'Type', 'Details', 'Amount (Rs.)']],
        body: dataToExport.map(v => [
            new Date(v.date).toLocaleString(),
            v.type,
            v.details,
            (v.amount || 0).toFixed(2)
        ]),
        startY: 32,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        didDrawPage: () => addReportFooter(doc)
    });
    addReportFooter(doc);
    doc.save(`vouchers_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleDownloadOrderPayments = () => {
    const doc = new jsPDF();
    addReportHeader(doc, "Recent Payments from Orders");

    (doc as any).autoTable({
        head: [['Date', 'SD Name', 'Order ID', 'Order Total (Rs.)', 'Amount Paid (Rs.)']],
        body: filteredOrderPayments.map(o => [
            new Date(o.date).toLocaleString(),
            o.sdName,
            o.orderId,
            (o.totalAmount || 0).toFixed(2),
            (o.amountPaid || 0).toFixed(2)
        ]),
        startY: 32,
        headStyles: { ...getHeadStyles(), halign: 'center' },
        bodyStyles: { halign: 'center' },
        didDrawPage: () => addReportFooter(doc)
    });
    addReportFooter(doc);
    doc.save(`order_payments_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };
  
  const VoucherDetailRow = ({ label, value }: { label: string, value?: string | number | null }) => {
    if (!value && value !== 0) return null;
    return (
        <div className="grid grid-cols-2 text-sm py-1 border-b">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium text-right">{value}</dd>
        </div>
    );
  };
  
  const handleDownloadVoucherPdf = () => {
    if (!viewingVoucher) return;
    const v = viewingVoucher;
    const doc = new jsPDF();
    addReportHeader(doc, `${v.type} Voucher`);
    let yPos = 40;

    if (v.type === 'SD Loan Repayment') {
        doc.setFontSize(10);
        const addLine = (label: string, value: string) => {
            doc.text(`${label}:`, 14, yPos);
            doc.text(value, 60, yPos);
            yPos += 7;
        };

        addLine("Voucher Id", v.voucherId || 'N/A');
        addLine("Paid to", v.sdName || 'N/A');
        addLine("KM Paid Account", v.paidFromAccountName || 'N/A');
        addLine("Amount Paid", `Rs. ${v.amount.toFixed(2)}`);
        addLine("In favor of Person", v.deliveryManName || 'N/A');
        addLine("Loan Date", v.loanDate ? format(new Date(v.loanDate), 'PPP') : 'N/A');
        addLine("Recorded By", v.recordedByName || 'N/A');
        addLine("Payment Verified By", v.verifyingPersonName || 'N/A');

    } else {
        const details: (string | number)[][] = [];
        const commonDetails = [
            ["Voucher ID", v.voucherId],
            ["Date", new Date(v.date).toLocaleString()],
            ["Amount", `Rs. ${v.amount.toFixed(2)}`],
            ["Paid From", v.paidFromAccountName || 'N/A'],
            ["Recorded By", v.recordedByName],
        ];
        details.push(...commonDetails as any);

        if (v.type === 'Company Payment' || v.type === 'Investment') {
            if (v.type === 'Company Payment') details.push(["Company", v.companyName || 'N/A']);
            if (v.type === 'Investment') {
                details.push(["Investment Type", v.investmentType || 'N/A']);
                if(v.investmentType === 'Vehicles Investment') {
                    details.push(["Vehicle Make", v.vehicleMake || 'N/A']);
                    details.push(["Vehicle Model", v.vehicleModel || 'N/A']);
                    details.push(["Vehicle Capacity", v.vehicleCapacity || 'N/A']);
                    details.push(["Vehicle Type", v.vehicleInvestmentType || 'N/A']);
                }
            }
            if(v.slipNo) details.push(["Slip No.", v.slipNo]);
            if(v.payOrderNo) details.push(["Pay Order No.", v.payOrderNo]);
            if(v.chequeNo) details.push(["Cheque No.", v.chequeNo]);
            if(v.bankName) details.push(["Bank", v.bankName]);
        } else if (v.type === 'Fuel Payment') {
            details.push(["Employee", v.employeeName || 'N/A']);
            details.push(["Vehicle", v.vehicleNumber || 'N/A']);
            details.push(["Fuel Type", v.fuelType || 'N/A']);
            details.push(["Value/Unit", v.valueUnit || 'N/A']);
            details.push(["Redemption Date", v.redemptionDate ? new Date(v.redemptionDate).toLocaleDateString() : 'N/A']);
            details.push(["Fuel Station", v.fuelStationName || 'N/A']);
        } else if (v.type === 'Employee Salary') {
            details.push(["Employee", v.employeeName || 'N/A']);
            details.push(["Pay Period", `${v.payPeriodStartDate ? new Date(v.payPeriodStartDate).toLocaleDateString() : 'N/A'} - ${v.payPeriodEndDate ? new Date(v.payPeriodEndDate).toLocaleDateString() : 'N/A'}`]);
            details.push(["Gross Salary", `Rs. ${((v.basicSalary || 0) + (v.allowances || 0)).toFixed(2)}`]);
            details.push(["Deductions", `- Rs. ${(v.deductions || 0).toFixed(2)}`]);
            if(v.deductionDetails) details.push(["Deduction Reasons", v.deductionDetails]);
            details.push(["Net Salary Paid", `Rs. ${(v.netSalary || 0).toFixed(2)}`]);
            details.push(["Payment Method", v.salaryPaymentMethod || 'N/A']);
            if(v.transactionId) details.push(["Transaction ID", v.transactionId]);
        } else if (v.type === 'Utility Bill') {
            details.push(["Utility Type", v.utilityType || 'N/A']);
            details.push(["Due Date", v.billDueDate ? new Date(v.billDueDate).toLocaleDateString() : 'N/A']);
            details.push(["Payment Date", v.billPaymentDate ? new Date(v.billPaymentDate).toLocaleDateString() : 'N/A']);
            details.push(["Submitted By", v.billSubmittingPerson || 'N/A']);
            details.push(["Payment Method", v.billPaymentMethod || 'N/A']);
            if(v.transactionId) details.push(["Transaction ID", v.transactionId]);
        } else if (v.type === 'Maintenance') {
            details.push(["Asset", v.assetName || 'N/A']);
            if(v.serviceVendorName) details.push(["Vendor", v.serviceVendorName]);
            if(v.vendorInvoiceNumber) details.push(["Invoice #", v.vendorInvoiceNumber]);
            details.push(["Subtotal", `Rs. ${(v.subtotal || 0).toFixed(2)}`]);
            details.push(["Payment Method", v.maintenancePaymentMethod || 'N/A']);
            if(v.transactionId) details.push(["Transaction ID", v.transactionId]);
        } else { // Miscellaneous Expense
            details.push(["Payee", v.payeeName || 'N/A']);
            details.push(["Purpose", v.purpose || 'N/A']);
            details.push(["Payment Method", v.miscPaymentMethod || 'N/A']);
            details.push(["Details", v.description || 'N/A']);
        }
        
        (doc as any).autoTable({
            startY: 35,
            body: details,
            theme: 'grid',
            styles: { fontSize: 10 },
            columnStyles: { 0: { fontStyle: 'bold' } },
        });
        if (v.type === 'Maintenance' && v.serviceDescription) {
            let finalY = (doc as any).lastAutoTable.finalY + 10;
            doc.setFont('helvetica', 'bold');
            doc.text('Service Description:', 14, finalY);
            doc.setFont('helvetica', 'normal');
            const splitDescription = doc.splitTextToSize(v.serviceDescription, 180);
            doc.text(splitDescription, 14, finalY + 5);
        }
    }
    
    addReportFooter(doc);
    doc.save(`Voucher_${v.voucherId}.pdf`);
  };
  
  const accountColors = [
    'bg-blue-100 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800',
    'bg-teal-100 dark:bg-teal-900/30 border-teal-200 dark:border-teal-800',
    'bg-green-100 dark:bg-green-900/30 border-green-200 dark:border-green-800',
    'bg-lime-100 dark:bg-lime-900/30 border-lime-200 dark:border-lime-800',
    'bg-yellow-100 dark:bg-yellow-900/30 border-yellow-200 dark:border-yellow-800',
    'bg-purple-100 dark:bg-purple-900/30 border-purple-200 dark:border-purple-800',
    'bg-pink-100 dark:bg-pink-900/30 border-pink-200 dark:border-pink-800',
    'bg-stone-100 dark:bg-stone-900/30 border-stone-200 dark:border-stone-800',
];
  
   const AccountCard = ({ title, accountId, icon: Icon, colorClass }: { title: string; accountId: string; icon: React.ElementType; colorClass: string; }) => {
    const account = receiverAccounts.find(a => a.id === accountId);
    const dailyIncome = summary.dailyIncomeByAccount[accountId] || 0;
    return (
        <Card className={cn("cursor-pointer hover:shadow-lg", colorClass)} onClick={() => setActiveView('reports', { accountId })}>
            <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium flex items-center"><Icon className="text-primary mr-2"/>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                <p className="text-2xl font-bold">Rs. {(account?.balance || 0).toFixed(2)}</p>
                <p className="text-sm text-green-600">Daily Income: Rs. {dailyIncome.toFixed(2)}</p>
            </CardContent>
        </Card>
    );
  };
  
   const handleEmployeeSelect = (employeeId: string) => {
    const selected = employeesForSalary.find(e => e.id === employeeId);
    if (selected) {
        setValue('employeeId', employeeId);
        setValue('basicSalary', selected.salary);
    }
  };

    const handleManualTransactionSubmit = async () => {
        if (!currentUser) return;

        const { target, sdId, companyId, debitOrCredit, amount, paidFromAccountId, notes, paymentChannel, bankPaymentMethod, mobileService, slipNo, chequeNo, dbNumber, transactionId, payOrderNo, cashHandingOverPersonName, cashHandingOverPersonCnic, cashHandedOverToPersonName, cashHandedOverToPersonCnic, bankName } = manualVoucherData;

        if (amount <= 0) {
            toast({ title: "Validation Error", description: "Amount must be positive.", variant: "destructive" });
            return;
        }

        setIsSubmitting(true);
        try {
            await runTransaction(db, async (transaction) => {
                if (target === 'SD') {
                    if (!sdId) throw new Error("Please select a Sub Distributor.");
                    const sdRef = doc(db, 'sds', sdId);
                    const sdDoc = await transaction.get(sdRef);
                    if (!sdDoc.exists()) throw new Error("Sub Distributor not found.");
                    const sdData = sdDoc.data() as SubDistributor;

                    if (debitOrCredit === 'Debit') {
                        const currentWallet = sdData.walletBalance || 0;
                        if(currentWallet < amount) throw new Error("Insufficient SD wallet balance for this debit.");
                        if (!paidFromAccountId) throw new Error("Please select a destination KM Account.");
                        const kmAccountRef = doc(db, "receiverAccounts", paidFromAccountId);
                        const kmAccountDoc = await transaction.get(kmAccountRef);
                        if (!kmAccountDoc.exists()) throw new Error("KM destination account not found.");
                        
                        transaction.update(sdRef, { walletBalance: currentWallet - amount });
                        transaction.update(kmAccountRef, { balance: (kmAccountDoc.data().balance || 0) + amount });

                        const ledgerEntryRef = doc(collection(db, 'ledgerEntries'));
                        transaction.set(ledgerEntryRef, {
                            sdId, sdName: sdData.name, date: new Date().toISOString(), type: 'Invoice',
                            invoiceValue: amount, notes: `Manual Debit from Wallet: ${notes}`,
                            recordedById: currentUser.uid, recordedByName: currentUser.displayName,
                        });
                    } else { // Credit to SD
                        if (!paidFromAccountId) throw new Error("Please select a KM Account to pay from.");
                        const kmAccountRef = doc(db, "receiverAccounts", paidFromAccountId);
                        const kmAccountDoc = await transaction.get(kmAccountRef);
                        if (!kmAccountDoc.exists()) throw new Error("KM payment account not found.");
                        
                        const kmAccountData = kmAccountDoc.data() as ReceiverAccount;
                        if ((kmAccountData.balance || 0) < amount) throw new Error(`Insufficient KM account balance in ${paidFromAccountId}.`);
                        
                        transaction.update(kmAccountRef, { balance: (kmAccountData.balance || 0) - amount });

                        let outstanding = sdData.outstandingAmount || 0;
                        let wallet = sdData.walletBalance || 0;
                        let amountToCredit = amount;

                        if (outstanding > 0) {
                            const amountForDebt = Math.min(amountToCredit, outstanding);
                            outstanding -= amountForDebt;
                            amountToCredit -= amountForDebt;
                        }
                        
                        wallet += amountToCredit;
                        
                        transaction.update(sdRef, { outstandingAmount: outstanding, walletBalance: wallet });

                        const ledgerEntryRef = doc(collection(db, 'ledgerEntries'));
                        transaction.set(ledgerEntryRef, {
                            sdId, sdName: sdData.name, date: new Date().toISOString(), type: 'Amount Received', amount, notes: `Manual Credit to Wallet: ${notes}`,
                            recordedById: currentUser.uid, recordedByName: currentUser.displayName,
                            paymentChannel, receiverAccount: paidFromAccountId, bankName, bankPaymentMethod, mobileService, slipNo, chequeNo, dbNumber, transactionId, payOrderNo,
                            cashHandingOverPersonName, cashHandingOverPersonCnic, cashHandedOverToPersonName, cashHandedOverToPersonCnic
                        });
                    }
                } else { // Company
                    if (!companyId) throw new Error("Please select a Company.");
                    
                    const voucherRef = doc(collection(db, 'vouchers'));
                    transaction.set(voucherRef, {
                        voucherId: `VCH-${voucherRef.id.substring(0, 6).toUpperCase()}`,
                        companyId, companyName: companies.find(c => c.id === companyId)?.name || '',
                        date: new Date().toISOString(),
                        amount, type: 'Company Payment',
                        details: `Manual Credit Voucher: ${notes}`,
                        // A credit for a company increases what they owe us, so no money moves from KM accounts.
                        // It's like a manual invoice. We'll record it as a voucher.
                        paidFromAccountId: 'N/A', 
                        recordedById: currentUser.uid, recordedByName: currentUser.displayName,
                    });
                }
            });
            toast({ title: "Success", description: "Manual voucher created and balances updated." });
            setIsDebitCreditDialogOpen(false);
            fetchData();
        } catch (error: any) {
            toast({ title: 'Error', description: `Failed to create voucher: ${error.message}`, variant: 'destructive' });
        }
        setIsSubmitting(false);
    };


  return (
    <div className="space-y-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="receivables">SD Receivables</TabsTrigger>
                <TabsTrigger value="vouchers">Vouchers</TabsTrigger>
                <TabsTrigger value="balance-sheet">Balance Sheet</TabsTrigger>
            </TabsList>
            
            <TabsContent value="summary" className="mt-4">
                 <Card>
                    <CardHeader><CardTitle className="text-xl font-headline flex items-center"><DollarSign className="mr-2 h-5 w-5 text-primary" /> Financials at a Glance</CardTitle><CardDescription>Key metrics for financial activities and overall debt.</CardDescription></CardHeader>
                    <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        {receiverAccountConstants.map((accId, index) => {
                            if (accId === 'Credit Notes') return null;
                            const Icon = accId.toLowerCase().includes('bank') ? Banknote : Wallet;
                            const colorClass = accountColors[index % accountColors.length];
                            return <AccountCard key={accId} title={accId} accountId={accId} icon={Icon} colorClass={colorClass} />;
                        })}
                        <Card className="bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-900/20 col-span-1 lg:col-span-2 cursor-pointer hover:shadow-lg" onClick={() => setActiveTab('receivables')}><CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><CreditCard className="text-red-500 mr-2"/>Total Outstanding Debt</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-red-600">Rs. {summary.totalOutstanding.toFixed(2)}</p></CardContent></Card>
                         <Card className={cn("cursor-pointer hover:shadow-lg", accountColors[7])} onClick={() => { setVoucherTypeFilter('Credit Notes'); setActiveTab('vouchers'); }}>
                            <CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><CreditCard className="text-primary mr-2"/>Credit Notes</CardTitle></CardHeader>
                            <CardContent><p className="text-2xl font-bold">Rs. {(receiverAccounts.find(a => a.id === 'Credit Notes')?.balance || 0).toFixed(2)}</p></CardContent>
                        </Card>
                    </CardContent>
                    <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-2 pt-4">
                        <Card className="bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-900/20">
                            <CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><TrendingUp className="text-green-500 mr-2"/>Total Income</CardTitle></CardHeader>
                            <CardContent>
                                <p className="text-2xl font-bold text-green-600">Rs. {(receiverAccounts.filter(a => a.id !== 'Credit Notes').reduce((sum, acc) => sum + (acc.balance || 0), 0)).toFixed(2)}</p>
                                <p className="text-sm text-green-600">Daily Income: Rs. {summary.totalDailyIncome.toFixed(2)}</p>
                            </CardContent>
                        </Card>
                        <Card className="bg-orange-50 dark:bg-orange-900/10 border-orange-200 dark:border-orange-900/20 cursor-pointer hover:shadow-lg" onClick={() => setActiveTab('vouchers')}>
                            <CardHeader className="pb-2"><CardTitle className="text-base font-medium flex items-center"><TrendingDown className="text-orange-500 mr-2"/>Total Expenses</CardTitle></CardHeader>
                            <CardContent>
                                <p className="text-2xl font-bold text-orange-600">Rs. {summary.monthlyExpenses.toFixed(2)}</p>
                                <p className="text-sm text-orange-600">Daily Expense: Rs. {summary.dailyExpenses.toFixed(2)}</p>
                            </CardContent>
                        </Card>
                    </CardContent>
                </Card>
            </TabsContent>
            
            <TabsContent value="receivables" className="mt-4">
                 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card>
                        <CardHeader><CardTitle className="text-xl font-headline">SD Receivables</CardTitle><CardDescription>Record payments from Sub Distributors against their balances.</CardDescription><div className="relative pt-4"><Search className="absolute left-2.5 top-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search for an SD..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-8 w-full" /></div></CardHeader>
                        <CardContent><Table><TableHeader><TableRow><TableHead>SD Name</TableHead><TableHead className="text-right">Outstanding</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{filteredSds.map(sd => (<TableRow key={sd.id}><TableCell className="font-medium">{sd.name}</TableCell><TableCell className="text-right font-semibold text-red-600">Rs. {(sd.outstandingAmount || 0).toFixed(2)}</TableCell><TableCell className="text-right"><Button onClick={() => handleOpenPaymentDialog(sd)} size="sm"><CreditCard className="mr-2 h-4 w-4" /> Record</Button></TableCell></TableRow>))}</TableBody></Table></CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                        <div className="flex justify-between items-center">
                            <div className="flex-1">
                            <CardTitle className="text-xl font-headline flex items-center"><ShoppingBag className="mr-2 h-5 w-5" /> Recent Payments from Orders</CardTitle>
                            <CardDescription>A log of the most recent payments collected as part of an order.</CardDescription>
                            </div>
                            <Button variant="outline" size="sm" onClick={handleDownloadOrderPayments}><Download className="mr-2 h-4 w-4"/>Download</Button>
                        </div>
                        <div className="pt-4">
                            <UnifiedDateFilter dateRange={orderPaymentDateRange} setDateRange={setOrderPaymentDateRange} />
                        </div>
                        </CardHeader>
                        <CardContent>
                        {filteredOrderPayments.length === 0 ? <p className="text-center text-muted-foreground py-4">No payments from orders found for the selected date range.</p> :
                        <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>SD Name</TableHead><TableHead>Order ID</TableHead><TableHead className="text-right">Order Total</TableHead><TableHead className="text-right">Amount Paid</TableHead></TableRow></TableHeader><TableBody>{filteredOrderPayments.map(o => (<TableRow key={o.id}><TableCell>{new Date(o.date).toLocaleString()}</TableCell><TableCell>{o.sdName}</TableCell><TableCell className="font-mono text-xs">{o.orderId}</TableCell><TableCell className="text-right">Rs. {(o.totalAmount || 0).toFixed(2)}</TableCell><TableCell className="text-right font-medium text-green-600">Rs. {(o.amountPaid || 0).toFixed(2)}</TableCell></TableRow>))}</TableBody></Table>}
                        </CardContent>
                    </Card>
                </div>
            </TabsContent>

            <TabsContent value="vouchers" className="mt-4">
                <Card>
                    <CardHeader>
                    <div className="flex justify-between items-start">
                        <div className="flex-1">
                            <CardTitle className="text-xl font-headline flex items-center"><HandCoins className="mr-2 h-5 w-5" /> Vouchers & Expenses</CardTitle>
                            <CardDescription>A log of all company payments and other expenses.</CardDescription>
                        </div>
                        <div className="flex gap-2">
                            <Button onClick={() => handleOpenVoucherForm()}><FilePenLine className="mr-2 h-4 w-4"/>Create Voucher</Button>
                            <Button onClick={() => setIsDebitCreditDialogOpen(true)} variant="secondary"><BookOpen className="mr-2 h-4 w-4"/>Debit/Credit</Button>
                            <Button onClick={() => { resetVoucherForm({ type: 'Internal Loan' }); setIsInternalLoanDialogOpen(true); }}><Repeat className="mr-2 h-4 w-4"/>Loan</Button>
                            <Button variant="outline" size="sm" onClick={handleDownloadVouchers}><Download className="mr-2 h-4 w-4"/>Download</Button>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                        <Select value={voucherTypeFilter} onValueChange={setVoucherTypeFilter}>
                        <SelectTrigger><Filter className="mr-2 h-4 w-4 text-muted-foreground"/><SelectValue/></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Voucher Types</SelectItem>
                            <SelectItem value="Company Payment">Company Payment</SelectItem>
                            <SelectItem value="Miscellaneous Expense">Miscellaneous Expense</SelectItem>
                            <SelectItem value="Fuel Payment">Fuel Payment</SelectItem>
                            <SelectItem value="Employee Salary">Employee Salary</SelectItem>
                            <SelectItem value="Utility Bill">Utility Bill</SelectItem>
                            <SelectItem value="Maintenance">Maintenance</SelectItem>
                            <SelectItem value="SD Loan Repayment">SD Loan Repayment</SelectItem>
                            <SelectItem value="Internal Loan">Internal Loan</SelectItem>
                            <SelectItem value="Investment">Investment</SelectItem>
                            <SelectItem value="Taxation">Taxation</SelectItem>
                             <SelectItem value="Credit Notes">Credit Notes</SelectItem>
                        </SelectContent>
                        </Select>
                        <UnifiedDateFilter dateRange={voucherDateRange} setDateRange={setVoucherDateRange} />
                    </div>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            {filteredVouchers.length === 0 ? <p className="text-center text-muted-foreground py-4">No vouchers found for the selected filters.</p> :
                            <Table><TableHeader><TableRow><TableHead className="w-48">Date</TableHead><TableHead>Voucher ID</TableHead><TableHead>Type</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                            <TableBody>{filteredVouchers.map(v => (<TableRow key={v.id}><TableCell>{new Date(v.date).toLocaleString()}</TableCell><TableCell className="font-mono text-xs">{v.voucherId}</TableCell><TableCell>{v.type}</TableCell><TableCell>{v.type === 'Company Payment' ? v.companyName : (v.type === 'Fuel Payment' ? `${v.employeeName} - ${v.fuelType}`: (v.type === 'Employee Salary' ? v.employeeName : (v.type === 'Utility Bill' ? v.utilityType : (v.type === 'Maintenance' ? v.assetName : (v.type === 'Miscellaneous Expense' ? v.purpose : v.type === 'SD Loan Repayment' ? `${v.sdName} -> ${v.deliveryManName}` : v.details)))))}</TableCell><TableCell className="text-right font-medium">Rs. {(v.amount || 0).toFixed(2)}</TableCell><TableCell className="text-right space-x-1"><Button variant="ghost" size="icon" onClick={() => handleViewVoucher(v)}><View className="h-4 w-4"/></Button><Button variant="ghost" size="icon" onClick={() => handleOpenVoucherForm(v)}><Edit className="h-4 w-4"/></Button><Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => { setVoucherToDelete(v); setIsVoucherDeleteOpen(true); }}><Trash2 className="h-4 w-4"/></Button></TableCell></TableRow>))}</TableBody></Table>}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>
            
            <TabsContent value="balance-sheet" className="mt-4">
                <BalanceSheetTab />
            </TabsContent>
        </Tabs>

      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent><DialogHeader><DialogTitle>Record Payment for {selectedSd?.name}</DialogTitle></DialogHeader><form onSubmit={paymentForm.handleSubmit(onPaymentSubmit)} className="space-y-4 py-2"><div><Label htmlFor="amount">Amount (Rs.)</Label><Input id="amount" type="number" {...paymentForm.register("amount")} placeholder="0.00" />{paymentForm.formState.errors.amount && <p className="text-sm text-destructive">{paymentForm.formState.errors.amount.message}</p>}</div><div><Label htmlFor="paymentMethod">Payment Method</Label><Controller name="paymentMethod" control={paymentForm.control} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger id="paymentMethod"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Online">Online</SelectItem><SelectItem value="Cheque">Cheque</SelectItem></SelectContent></Select>)} /></div><div><Label htmlFor="notes">Notes (Optional)</Label><Textarea id="notes" {...paymentForm.register("notes")} placeholder="e.g., Cheque #12345" /></div><DialogFooter><DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin mr-2" /> : <DollarSign className="mr-2 h-4 w-4" />}Confirm Payment</Button></DialogFooter></form></DialogContent>
      </Dialog>
      
      <Dialog open={isVoucherFormOpen} onOpenChange={setIsVoucherFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{editingVoucher ? 'Edit' : 'Create'} Expense Voucher</DialogTitle></DialogHeader>
          <form onSubmit={handleVoucherSubmit(onVoucherSubmit)} className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
            <Controller name="type" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>
                <SelectItem value="Company Payment"><Building className="mr-2 h-4 w-4 inline-block"/>Company Payment</SelectItem>
                <SelectItem value="Miscellaneous Expense"><HandCoins className="mr-2 h-4 w-4 inline-block"/>Miscellaneous Expense</SelectItem>
                <SelectItem value="Fuel Payment"><Fuel className="mr-2 h-4 w-4 inline-block"/>Fuel Payment</SelectItem>
                <SelectItem value="Employee Salary"><WalletCards className="mr-2 h-4 w-4 inline-block" />Employee Salary</SelectItem>
                <SelectItem value="Utility Bill"><Zap className="mr-2 h-4 w-4 inline-block" />Utility Bill</SelectItem>
                <SelectItem value="Maintenance"><Wrench className="mr-2 h-4 w-4 inline-block" />Maintenance</SelectItem>
                <SelectItem value="SD Loan Repayment"><ReceiptText className="mr-2 h-4 w-4 inline-block" />SD Loan Repayment</SelectItem>
                <SelectItem value="Investment"><TrendingUp className="mr-2 h-4 w-4 inline-block" />Investment</SelectItem>
                <SelectItem value="Taxation"><TaxationIcon className="mr-2 h-4 w-4 inline-block" />Taxation</SelectItem>
                <SelectItem value="Credit Notes"><CreditCard className="mr-2 h-4 w-4 inline-block" />Credit Notes</SelectItem>
            </SelectContent></Select>)} />
            
            <div className="space-y-1"><Label htmlFor="amount">Amount (Rs.)</Label><Input id="amount" type="number" {...registerVoucher("amount")} placeholder="0.00" disabled={voucherType === 'Employee Salary' || voucherType === 'Maintenance'}/>{voucherErrors.amount && <p className="text-sm text-destructive">{voucherErrors.amount.message}</p>}</div>
            
            {voucherType !== 'Credit Notes' && <div className="space-y-1"><Label>Paid From Account</Label><Controller name="paidFromAccountId" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Wallet className="mr-2 h-4 w-4"/><SelectValue placeholder="Select source account..."/></SelectTrigger><SelectContent>{receiverAccountConstants.map(acc => <SelectItem key={acc} value={acc}>{acc}</SelectItem>)}</SelectContent></Select>)} />{voucherErrors.paidFromAccountId && <p className="text-sm text-destructive">{voucherErrors.paidFromAccountId.message}</p>}</div>}

            {voucherType === 'Company Payment' && (
              <div className="space-y-4 border-t pt-4">
                <div className="space-y-1"><Label htmlFor="companyId">Company</Label><Controller name="companyId" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger id="companyId"><Building className="mr-2 h-4 w-4 inline-block"/><SelectValue placeholder="Select a company..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>)} />{voucherErrors.companyId && <p className="text-sm text-destructive">{voucherErrors.companyId.message}</p>}</div>
                <div><Label>Payment Channel</Label><Controller name="companyPaymentMethod" control={voucherControl} render={({ field }) => (<RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Bank" id="bank"/><Label htmlFor="bank">Bank</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Mobile" id="mobile" /><Label htmlFor="mobile">Mobile</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Cash" id="cash" /><Label htmlFor="cash">Cash</Label></div></RadioGroup>)} /></div>
                
                {watchedCompanyPaymentMethod === 'Bank' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Bank Details</h4><Controller name="bankPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select bank method..."/></SelectTrigger><SelectContent><SelectItem value="Online Transfer">Online Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Bank Draft">Bank Draft</SelectItem><SelectItem value="Pay Order">Pay Order</SelectItem></SelectContent></Select>)} /><Controller name="bankName" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Banknote className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Bank..."/></SelectTrigger><SelectContent>{banks.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select>)} />
                  {watchedBankPaymentMethod === 'Online Transfer' && <div><Label className="text-xs">Slip No.</Label><Input {...registerVoucher('slipNo')}/></div>}
                  {watchedBankPaymentMethod === 'Cheque' && <div><Label className="text-xs">Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div>}
                  {watchedBankPaymentMethod === 'Bank Draft' && <div><Label className="text-xs">DB No.</Label><Input {...registerVoucher('dbNumber')}/></div>}
                  {watchedBankPaymentMethod === 'Pay Order' && <div><Label className="text-xs">Pay Order No.</Label><Input {...registerVoucher('payOrderNo')}/></div>}
                </div>)}
                {watchedCompanyPaymentMethod === 'Mobile' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Mobile Payment Details</h4><Controller name="mobileService" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select mobile service..."/></SelectTrigger><SelectContent>{mobileServices.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>)} /><div><Label className="text-xs">Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div></div>)}
                {watchedCompanyPaymentMethod === 'Cash' && (
                  <div className="space-y-3 border-t pt-3">
                    <h4 className="font-semibold text-sm">Cash Handover Details</h4>
                    <div><Label>Handing Over Person Name</Label><Input {...registerVoucher("cashHandingOverPersonName")} /></div>
                    <div><Label>Handing Over Person CNIC</Label><Input {...registerVoucher("cashHandingOverPersonCnic")} /></div>
                    <div><Label>Handed Over To Person Name</Label><Input {...registerVoucher("cashHandedOverToPersonName")} /></div>
                    <div><Label>Handed Over To Person CNIC</Label><Input {...registerVoucher("cashHandedOverToPersonCnic")} /></div>
                  </div>
                )}
                
                <div className="pt-2"><Label>Description / Details</Label><Textarea {...registerVoucher("details")} placeholder="Payment details..."/></div>
              </div>
            )}
            
            {voucherType === 'Credit Notes' && (
              <div className="space-y-2 border-t pt-4">
                <Label htmlFor="description">Notes / Description</Label>
                <Textarea id="description" {...registerVoucher("description")} placeholder="Add notes for this credit entry..."/>
              </div>
            )}


            {voucherType === 'Investment' && (
              <div className="space-y-4 border-t pt-4">
                <div className="space-y-1">
                  <Label>Investment Type</Label>
                  <Controller name="investmentType" control={voucherControl} render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger><SelectValue placeholder="Select investment type..."/></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Vehicles Investment">Vehicles Investment</SelectItem>
                        <SelectItem value="Fixed Investment">Fixed Investment</SelectItem>
                        <SelectItem value="Property Investment">Property Investment</SelectItem>
                        <SelectItem value="Business Expansion">Business Expansion</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  )} />
                </div>

                {watchedInvestmentType === 'Vehicles Investment' && (
                  <div className="space-y-3 border-t pt-3">
                      <h4 className="font-semibold text-sm">Vehicle Specifications</h4>
                      <div className="grid grid-cols-2 gap-4">
                          <div><Label>Make</Label><Input {...registerVoucher("vehicleMake")} /></div>
                          <div><Label>Model</Label><Input {...registerVoucher("vehicleModel")} /></div>
                          <div><Label>Capacity</Label><Input {...registerVoucher("vehicleCapacity")} /></div>
                          <div><Label>Vehicle Type</Label><Input {...registerVoucher("vehicleInvestmentType")} /></div>
                      </div>
                  </div>
                )}

                <div><Label>Payment Channel</Label><Controller name="companyPaymentMethod" control={voucherControl} render={({ field }) => (<RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Bank" id="inv-bank"/><Label htmlFor="inv-bank">Bank</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Mobile" id="inv-mobile" /><Label htmlFor="inv-mobile">Mobile</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Cash" id="inv-cash" /><Label htmlFor="inv-cash">Cash</Label></div></RadioGroup>)} /></div>
                
                {watchedCompanyPaymentMethod === 'Bank' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Bank Details</h4><Controller name="bankPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select bank method..."/></SelectTrigger><SelectContent><SelectItem value="Online Transfer">Online Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Bank Draft">Bank Draft</SelectItem><SelectItem value="Pay Order">Pay Order</SelectItem></SelectContent></Select>)} /><Controller name="bankName" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Banknote className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Bank..."/></SelectTrigger><SelectContent>{banks.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select>)} />
                  {watchedBankPaymentMethod === 'Online Transfer' && <div><Label className="text-xs">Slip No.</Label><Input {...registerVoucher('slipNo')}/></div>}
                  {watchedBankPaymentMethod === 'Cheque' && <div><Label className="text-xs">Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div>}
                  {watchedBankPaymentMethod === 'Bank Draft' && <div><Label className="text-xs">DB No.</Label><Input {...registerVoucher('dbNumber')}/></div>}
                  {watchedBankPaymentMethod === 'Pay Order' && <div><Label className="text-xs">Pay Order No.</Label><Input {...registerVoucher('payOrderNo')}/></div>}
                </div>)}
                {watchedCompanyPaymentMethod === 'Mobile' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Mobile Payment Details</h4><Controller name="mobileService" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select mobile service..."/></SelectTrigger><SelectContent>{mobileServices.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>)} /><div><Label className="text-xs">Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div></div>)}
                {watchedCompanyPaymentMethod === 'Cash' && (
                  <div className="space-y-3 border-t pt-3">
                    <h4 className="font-semibold text-sm">Cash Handover Details</h4>
                    <div><Label>Handing Over Person Name</Label><Input {...registerVoucher("cashHandingOverPersonName")} /></div>
                    <div><Label>Handing Over Person CNIC</Label><Input {...registerVoucher("cashHandingOverPersonCnic")} /></div>
                    <div><Label>Handed Over To Person Name</Label><Input {...registerVoucher("cashHandedOverToPersonName")} /></div>
                    <div><Label>Handed Over To Person CNIC</Label><Input {...registerVoucher("cashHandedOverToPersonCnic")} /></div>
                  </div>
                )}
                
                <div className="pt-2"><Label>Description / Details</Label><Textarea {...registerVoucher("details")} placeholder="Investment details..."/></div>
                
                <div className="space-y-3 border-t pt-3">
                  <h4 className="font-semibold text-sm">Verification</h4>
                  <div><Label>Verifying Person Name</Label><Input {...registerVoucher("verifyingPersonName")} /></div>
                  <div><Label>Verifying Person Role in KM</Label><Input {...registerVoucher("verifyingPersonRole")} /></div>
                </div>
              </div>
            )}

            {voucherType === 'Taxation' && (
              <div className="space-y-4 border-t pt-4">
                <div className="space-y-1">
                  <Label>Taxation Type</Label>
                  <Controller name="taxationType" control={voucherControl} render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger><SelectValue placeholder="Select taxation type..."/></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Income Tax">Income Tax</SelectItem>
                        <SelectItem value="Sales Tax">Sales Tax</SelectItem>
                        <SelectItem value="Federal Excise Duty">Federal Excise Duty</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  )} />
                </div>

                {watchedTaxationType === 'Other' && (
                  <div><Label>Tax Name</Label><Input {...registerVoucher("taxName")} /></div>
                )}
                
                <div><Label>Payment Channel</Label><Controller name="companyPaymentMethod" control={voucherControl} render={({ field }) => (<RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Bank" id="tax-bank"/><Label htmlFor="tax-bank">Bank</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Mobile" id="tax-mobile" /><Label htmlFor="tax-mobile">Mobile</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Cash" id="tax-cash" /><Label htmlFor="tax-cash">Cash</Label></div></RadioGroup>)} /></div>
                
                {watchedCompanyPaymentMethod === 'Bank' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Bank Details</h4><Controller name="bankPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select bank method..."/></SelectTrigger><SelectContent><SelectItem value="Online Transfer">Online Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Bank Draft">Bank Draft</SelectItem><SelectItem value="Pay Order">Pay Order</SelectItem></SelectContent></Select>)} /><Controller name="bankName" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Banknote className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Bank..."/></SelectTrigger><SelectContent>{banks.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select>)} />
                  {watchedBankPaymentMethod === 'Online Transfer' && <div><Label className="text-xs">Slip No.</Label><Input {...registerVoucher('slipNo')}/></div>}
                  {watchedBankPaymentMethod === 'Cheque' && <div><Label className="text-xs">Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div>}
                  {watchedBankPaymentMethod === 'Bank Draft' && <div><Label className="text-xs">DB No.</Label><Input {...registerVoucher('dbNumber')}/></div>}
                  {watchedBankPaymentMethod === 'Pay Order' && <div><Label className="text-xs">Pay Order No.</Label><Input {...registerVoucher('payOrderNo')}/></div>}
                </div>)}
                {watchedCompanyPaymentMethod === 'Mobile' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Mobile Payment Details</h4><Controller name="mobileService" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select mobile service..."/></SelectTrigger><SelectContent>{mobileServices.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>)} /><div><Label className="text-xs">Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div></div>)}
                {watchedCompanyPaymentMethod === 'Cash' && (
                  <div className="space-y-3 border-t pt-3">
                    <h4 className="font-semibold text-sm">Cash Handover Details</h4>
                    <div><Label>Handing Over Person Name</Label><Input {...registerVoucher("cashHandingOverPersonName")} /></div>
                    <div><Label>Handing Over Person CNIC</Label><Input {...registerVoucher("cashHandingOverPersonCnic")} /></div>
                    <div><Label>Handed Over To Person Name</Label><Input {...registerVoucher("cashHandedOverToPersonName")} /></div>
                    <div><Label>Handed Over To Person CNIC</Label><Input {...registerVoucher("cashHandedOverToPersonCnic")} /></div>
                  </div>
                )}
                
                <div className="pt-2"><Label>Description / Details</Label><Textarea {...registerVoucher("details")} placeholder="Taxation details..."/></div>
                
                <div className="space-y-3 border-t pt-3">
                  <h4 className="font-semibold text-sm">Verification</h4>
                  <div><Label>Verifying Person Name</Label><Input {...registerVoucher("verifyingPersonName")} /></div>
                  <div><Label>Verifying Person Role in KM</Label><Input {...registerVoucher("verifyingPersonRole")} /></div>
                </div>
              </div>
            )}

             {voucherType === 'Miscellaneous Expense' && (
              <>
                <div><Label>Payee Name</Label><Input {...registerVoucher("payeeName")} placeholder="e.g., John Doe, ABC Services"/></div>
                <div><Label>Expense Type / Purpose</Label><Input {...registerVoucher("purpose")} placeholder="e.g., Travel Expense, Marketing"/></div>
                <div><Label>Detailed Description</Label><Textarea {...registerVoucher("description")} placeholder="Add a detailed breakdown of costs or services"/></div>
                <div><Label>Payment Method</Label><Controller name="miscPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select method..."/></SelectTrigger><SelectContent><SelectItem value="Bank Transfer">Bank Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Cash">Cash</SelectItem></SelectContent></Select>)} /></div>
                {watchedMiscPaymentMethod === 'Bank Transfer' && <div><Label>Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div>}
                {watchedMiscPaymentMethod === 'Cheque' && <div className="grid grid-cols-2 gap-4"><div><Label>Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div><div><Label>Bank Name</Label><Input {...registerVoucher('bankName')}/></div></div>}
              </>
            )}
            
            {voucherType === 'Fuel Payment' && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Value Unit</Label><Input {...registerVoucher('valueUnit')} placeholder="e.g., Liters, PKR" /></div>
                  <div><Label>Fuel Type</Label><Input {...registerVoucher('fuelType')} placeholder="e.g., Petrol, Diesel" /></div>
                </div>
                <div><Label>Employee Name</Label><Controller name="employeeId" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><User className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Employee..."/></SelectTrigger><SelectContent>{employeesForFuel.map(dm => <SelectItem key={dm.id} value={dm.id}>{dm.name} ({dm.type})</SelectItem>)}</SelectContent></Select>)} /></div>
                <div><Label>Vehicle Number</Label><Input value={selectedVehicleNumber} disabled /></div>
                <div><Label>Redemption Date</Label><Controller name="redemptionDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                <div><Label>Fuel Station Name</Label><Input {...registerVoucher('fuelStationName')} /></div>
              </>
            )}
            
            {voucherType === 'Employee Salary' && (
                <>
                    <div>
                        <Label>Employee Name</Label>
                        <Controller 
                            name="employeeId" 
                            control={voucherControl} 
                            render={({ field }) => (
                                <Select onValueChange={(value) => handleEmployeeSelect(value)} value={field.value}>
                                    <SelectTrigger><User className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Employee..."/></SelectTrigger>
                                    <SelectContent>{employeesForSalary.map(e => <SelectItem key={e.id} value={e.id}>{e.name} ({e.designation})</SelectItem>)}</SelectContent>
                                </Select>
                            )} 
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div><Label>Pay Period Start</Label><Controller name="payPeriodStartDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                        <div><Label>Pay Period End</Label><Controller name="payPeriodEndDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div><Label>Basic Salary</Label><Input type="number" {...registerVoucher("basicSalary")} placeholder="e.g., 50000"/></div>
                        <div><Label>Allowances</Label><Input type="number" {...registerVoucher("allowances")} placeholder="e.g., 5000"/></div>
                    </div>
                    <div><Label>Deductions</Label><Input type="number" {...registerVoucher("deductions")} placeholder="e.g., 5000" /></div>
                    <div><Label>Reasons for Deductions</Label><Textarea {...registerVoucher("deductionDetails")} placeholder="e.g., Advance Loan, Leaves, Damage"/></div>
                    <div className="p-2 border rounded-md text-center">
                        <Label className="text-muted-foreground">Net Salary (Calculated)</Label>
                        <p className="font-bold text-lg">Rs. {netSalary.toFixed(2)}</p>
                        <Input type="hidden" {...registerVoucher("amount")} value={netSalary} />
                    </div>
                    <div><Label>Payment Method</Label><Controller name="salaryPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Bank Transfer">Bank Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Cash">Cash</SelectItem></SelectContent></Select>)} /></div>
                    {watchedSalaryPaymentMethod === 'Bank Transfer' && <div><Label>Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div>}
                    {watchedSalaryPaymentMethod === 'Cheque' && <div className="grid grid-cols-2 gap-4"><div><Label>Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div><div><Label>Bank Name</Label><Input {...registerVoucher('bankName')}/></div></div>}
                </>
            )}

            {voucherType === 'Utility Bill' && (
              <>
                <div><Label>Utility Type</Label><Input {...registerVoucher('utilityType')} placeholder="e.g., Electricity, Gas, Water"/></div>
                <div className="grid grid-cols-2 gap-4">
                    <div><Label>Due Date</Label><Controller name="billDueDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                    <div><Label>Payment Date</Label><Controller name="billPaymentDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                </div>
                <div><Label>Bill Submitting Person</Label><Input {...registerVoucher('billSubmittingPerson')}/></div>
                <div><Label>Payment Method</Label><Controller name="billPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Bank Transfer">Bank Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Cash">Cash</SelectItem></SelectContent></Select>)} /></div>
                {watchedUtilityPaymentMethod === 'Bank Transfer' && <div><Label>Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div>}
                {watchedUtilityPaymentMethod === 'Cheque' && <div className="grid grid-cols-2 gap-4"><div><Label>Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div><div><Label>Bank Name</Label><Input {...registerVoucher('bankName')}/></div></div>}
              </>
            )}

            {voucherType === 'Maintenance' && (
                <>
                    <div><Label>Asset Name</Label><Input {...registerVoucher('assetName')} placeholder="e.g., Delivery Van, Office AC"/></div>
                    <div><Label>Service Description</Label><Textarea {...registerVoucher('serviceDescription')} placeholder="Describe the maintenance work"/></div>
                    <div className="grid grid-cols-2 gap-4">
                        <div><Label>Service Vendor Name</Label><Input {...registerVoucher('serviceVendorName')} /></div>
                        <div><Label>Vendor Contact</Label><Input {...registerVoucher('vendorContact')} /></div>
                    </div>
                     <div className="grid grid-cols-2 gap-4">
                        <div><Label>Vendor Invoice #</Label><Input {...registerVoucher('vendorInvoiceNumber')} /></div>
                        <div><Label>Invoice Date</Label><Controller name="invoiceDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div><Label>Parts Cost</Label><Input type="number" {...registerVoucher("partsCost")} placeholder="0.00"/></div>
                        <div><Label>Labor Cost</Label><Input type="number" {...registerVoucher("laborCost")} placeholder="0.00" /></div>
                    </div>
                    <div><Label>Other Charges</Label><Input type="number" {...registerVoucher("otherCharges")} placeholder="0.00" /></div>
                    <div className="p-2 border rounded-md text-center">
                        <Label className="text-muted-foreground">Subtotal (Calculated)</Label>
                        <p className="font-bold text-lg">Rs. {maintenanceSubtotal.toFixed(2)}</p>
                        <Input type="hidden" {...registerVoucher("amount")} value={maintenanceSubtotal} />
                    </div>
                    <div><Label>Payment Method</Label><Controller name="maintenancePaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Bank Transfer">Bank Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Cash">Cash</SelectItem></SelectContent></Select>)} /></div>
                    {watchedMaintenancePaymentMethod === 'Bank Transfer' && <div><Label>Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div>}
                    {watchedMaintenancePaymentMethod === 'Cheque' && <div className="grid grid-cols-2 gap-4"><div><Label>Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div><div><Label>Bank Name</Label><Input {...registerVoucher('bankName')}/></div></div>}
                </>
            )}
            
            {voucherType === 'SD Loan Repayment' && (
                <>
                    <div><Label>Sub Distributor</Label><Controller name="sdId" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><ShoppingCart className="mr-2 h-4 w-4"/><SelectValue placeholder="Select SD..."/></SelectTrigger><SelectContent>{sds.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>)} /></div>
                    <div><Label>In Favor of (Delivery Man)</Label><Controller name="deliveryManId" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><User className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Delivery Man..."/></SelectTrigger><SelectContent>{deliveryMen.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select>)} /></div>
                    <div><Label>Loan Date</Label><Controller name="loanDate" control={voucherControl} render={({ field }) => (<Popover><PopoverTrigger asChild><Button variant={"outline"} className="w-full justify-start text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover>)} /></div>
                    <div><Label>Details</Label><Textarea {...registerVoucher("details")} placeholder="Details about the loan repayment"/></div>
                </>
            )}
             <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <FilePenLine className="mr-2 h-4 w-4"/>}{editingVoucher ? 'Update Voucher' : 'Record Voucher'}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isInternalLoanDialogOpen} onOpenChange={setIsInternalLoanDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Internal Loan / Repayment</DialogTitle></DialogHeader>
          <form onSubmit={handleVoucherSubmit(onVoucherSubmit)} className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
            <Controller name="loanDirection" control={voucherControl} render={({ field }) => (<RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Loan Received by KM" id="loan-received"/><Label htmlFor="loan-received">Loan Received by KM</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Loan Repaid by KM" id="loan-repaid" /><Label htmlFor="loan-repaid">Loan Repaid by KM</Label></div></RadioGroup>)} />
            
            <div className="space-y-1"><Label htmlFor="amount">Amount (Rs.)</Label><Input id="amount" type="number" {...registerVoucher("amount")} placeholder="0.00" />{voucherErrors.amount && <p className="text-sm text-destructive">{voucherErrors.amount.message}</p>}</div>
            
            {watchedLoanDirection === 'Loan Received by KM' && (
              <>
                <div><Label>Lender's Name</Label><Input {...registerVoucher("lenderName")} placeholder="Person giving loan to KM"/></div>
                <div><Label>Receiving KM Account</Label><Controller name="receivingKmAccount" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Wallet className="mr-2 h-4 w-4"/><SelectValue placeholder="Select receiving account..."/></SelectTrigger><SelectContent>{receiverAccountConstants.map(acc => <SelectItem key={acc} value={acc}>{acc}</SelectItem>)}</SelectContent></Select>)} /></div>
              </>
            )}

            {watchedLoanDirection === 'Loan Repaid by KM' && (
               <>
                <div><Label>Paying KM Account</Label><Controller name="paidFromAccountId" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Wallet className="mr-2 h-4 w-4"/><SelectValue placeholder="Select paying account..."/></SelectTrigger><SelectContent>{receiverAccountConstants.map(acc => <SelectItem key={acc} value={acc}>{acc}</SelectItem>)}</SelectContent></Select>)} /></div>
                <div><Label>Receiving Person (Lender)</Label><Input {...registerVoucher("lenderName")} placeholder="Person who gave the loan"/></div>
              </>
            )}

            <div><Label>Channel</Label><Controller name="companyPaymentMethod" control={voucherControl} render={({ field }) => (<RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Bank" id="loan-bank"/><Label htmlFor="loan-bank">Bank</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Mobile" id="loan-mobile" /><Label htmlFor="loan-mobile">Mobile</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Cash" id="loan-cash" /><Label htmlFor="loan-cash">Cash</Label></div></RadioGroup>)} /></div>
            
            {watchedCompanyPaymentMethod === 'Bank' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Bank Details</h4><Controller name="bankPaymentMethod" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select bank method..."/></SelectTrigger><SelectContent><SelectItem value="Online Transfer">Online Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Bank Draft">Bank Draft</SelectItem><SelectItem value="Pay Order">Pay Order</SelectItem></SelectContent></Select>)} /><Controller name="bankName" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><Banknote className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Bank..."/></SelectTrigger><SelectContent>{banks.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select>)} />
              {watchedBankPaymentMethod === 'Online Transfer' && <div><Label className="text-xs">Slip No.</Label><Input {...registerVoucher('slipNo')}/></div>}
              {watchedBankPaymentMethod === 'Cheque' && <div><Label className="text-xs">Cheque No.</Label><Input {...registerVoucher('chequeNo')}/></div>}
              {watchedBankPaymentMethod === 'Bank Draft' && <div><Label className="text-xs">DB No.</Label><Input {...registerVoucher('dbNumber')}/></div>}
              {watchedBankPaymentMethod === 'Pay Order' && <div><Label className="text-xs">Pay Order No.</Label><Input {...registerVoucher('payOrderNo')}/></div>}
            </div>)}
            {watchedCompanyPaymentMethod === 'Mobile' && (<div className="space-y-2 border-t pt-2"><h4 className="font-semibold text-sm">Mobile Payment Details</h4><Controller name="mobileService" control={voucherControl} render={({ field }) => (<Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Select mobile service..."/></SelectTrigger><SelectContent>{mobileServices.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>)} /><div><Label className="text-xs">Transaction ID</Label><Input {...registerVoucher('transactionId')}/></div></div>)}
            {watchedCompanyPaymentMethod === 'Cash' && (
              <div className="space-y-3 border-t pt-3">
                <h4 className="font-semibold text-sm">Cash Handover Details</h4>
                <div><Label>Handing Over Person Name & CNIC</Label><div className="flex gap-2"><Input {...registerVoucher("cashHandingOverPersonName")} placeholder="Name"/><Input {...registerVoucher("cashHandingOverPersonCnic")} placeholder="CNIC"/></div></div>
                <div><Label>Handed Over To Person Name & CNIC</Label><div className="flex gap-2"><Input {...registerVoucher("cashHandedOverToPersonName")} placeholder="Name"/><Input {...registerVoucher("cashHandedOverToPersonCnic")} placeholder="CNIC"/></div></div>
              </div>
            )}
            
             <div className="space-y-3 border-t pt-3">
                <h4 className="font-semibold text-sm">Verification</h4>
                <div><Label>Verifying Person Name</Label><Input {...registerVoucher("verifyingPersonName")} /></div>
                <div><Label>Verifying Person Role in KM</Label><Input {...registerVoucher("verifyingPersonRole")} /></div>
            </div>

            <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Save Voucher"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isVoucherViewOpen} onOpenChange={setIsVoucherViewOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Voucher Details</DialogTitle>
                <DialogDescription>Voucher ID: {viewingVoucher?.voucherId}</DialogDescription>
            </DialogHeader>
            {viewingVoucher && (
                <div className="space-y-3">
                    <VoucherDetailRow label="Date" value={new Date(viewingVoucher.date).toLocaleString()} />
                    <VoucherDetailRow label="Type" value={viewingVoucher.type} />
                    <VoucherDetailRow label="Amount" value={`Rs. ${viewingVoucher.amount.toFixed(2)}`} />
                    <VoucherDetailRow label="Paid From" value={viewingVoucher.paidFromAccountName} />
                    <VoucherDetailRow label="Recorded By" value={viewingVoucher.recordedByName} />
                    
                    {viewingVoucher.type === 'Company Payment' && (
                        <>
                            <VoucherDetailRow label="Company" value={viewingVoucher.companyName} />
                            <VoucherDetailRow label="Slip No." value={viewingVoucher.slipNo} />
                            <VoucherDetailRow label="Pay Order No." value={viewingVoucher.payOrderNo} />
                            <VoucherDetailRow label="Cheque No." value={viewingVoucher.chequeNo} />
                            <VoucherDetailRow label="Bank" value={viewingVoucher.bankName} />
                        </>
                    )}
                     {viewingVoucher.type === 'Investment' && (
                        <>
                            <VoucherDetailRow label="Investment Type" value={viewingVoucher.investmentType} />
                            <VoucherDetailRow label="Payment Channel" value={viewingVoucher.companyPaymentMethod} />
                            <VoucherDetailRow label="Bank Name" value={viewingVoucher.bankName} />
                            <VoucherDetailRow label="Cheque/Slip/DD/PO No" value={viewingVoucher.chequeNo || viewingVoucher.slipNo || viewingVoucher.dbNumber || viewingVoucher.payOrderNo} />
                            <VoucherDetailRow label="Transaction ID" value={viewingVoucher.transactionId} />
                            {viewingVoucher.investmentType === 'Vehicles Investment' && (
                                <>
                                  <VoucherDetailRow label="Vehicle Make" value={viewingVoucher.vehicleMake} />
                                  <VoucherDetailRow label="Vehicle Model" value={viewingVoucher.vehicleModel} />
                                  <VoucherDetailRow label="Vehicle Capacity" value={viewingVoucher.vehicleCapacity} />
                                  <VoucherDetailRow label="Vehicle Type" value={viewingVoucher.vehicleInvestmentType} />
                                </>
                            )}
                            <VoucherDetailRow label="Verified By" value={`${viewingVoucher.verifyingPersonName} (${viewingVoucher.verifyingPersonRole})`} />
                        </>
                    )}
                    {viewingVoucher.type === 'Taxation' && (
                        <>
                            <VoucherDetailRow label="Taxation Type" value={viewingVoucher.taxationType} />
                            {viewingVoucher.taxationType === 'Other' && <VoucherDetailRow label="Tax Name" value={viewingVoucher.taxName} />}
                            <VoucherDetailRow label="Payment Channel" value={viewingVoucher.companyPaymentMethod} />
                            <VoucherDetailRow label="Bank Name" value={viewingVoucher.bankName} />
                            <VoucherDetailRow label="Cheque/Slip/DD/PO No" value={viewingVoucher.chequeNo || viewingVoucher.slipNo || viewingVoucher.dbNumber || viewingVoucher.payOrderNo} />
                            <VoucherDetailRow label="Transaction ID" value={viewingVoucher.transactionId} />
                             <VoucherDetailRow label="Verified By" value={`${viewingVoucher.verifyingPersonName} (${viewingVoucher.verifyingPersonRole})`} />
                        </>
                    )}
                    {viewingVoucher.type === 'Fuel Payment' && (
                         <>
                            <VoucherDetailRow label="Employee" value={viewingVoucher.employeeName} />
                            <VoucherDetailRow label="Vehicle" value={viewingVoucher.vehicleNumber} />
                            <VoucherDetailRow label="Fuel Type" value={viewingVoucher.fuelType} />
                            <VoucherDetailRow label="Value/Unit" value={viewingVoucher.valueUnit} />
                            <VoucherDetailRow label="Redemption Date" value={viewingVoucher.redemptionDate ? new Date(viewingVoucher.redemptionDate).toLocaleDateString() : 'N/A'} />
                            <VoucherDetailRow label="Fuel Station" value={viewingVoucher.fuelStationName} />
                        </>
                    )}
                     {viewingVoucher.type === 'Employee Salary' && (
                         <>
                            <VoucherDetailRow label="Employee" value={viewingVoucher.employeeName} />
                            <VoucherDetailRow label="Pay Period" value={`${viewingVoucher.payPeriodStartDate ? new Date(viewingVoucher.payPeriodStartDate).toLocaleDateString() : 'N/A'} - ${viewingVoucher.payPeriodEndDate ? new Date(viewingVoucher.payPeriodEndDate).toLocaleDateString() : 'N/A'}`} />
                            <VoucherDetailRow label="Gross Salary" value={`Rs. ${((viewingVoucher.basicSalary || 0) + (viewingVoucher.allowances || 0)).toFixed(2)}`} />
                            <VoucherDetailRow label="Deductions" value={`- Rs. ${(viewingVoucher.deductions || 0).toFixed(2)}`} />
                            {viewingVoucher.deductionDetails && <div className="text-sm py-1 border-b"><dt className="text-muted-foreground">Deduction Reasons:</dt><dd className="font-medium whitespace-pre-wrap">{viewingVoucher.deductionDetails}</dd></div>}
                            <VoucherDetailRow label="Net Salary Paid" value={`Rs. ${(viewingVoucher.netSalary || 0).toFixed(2)}`} />
                            <VoucherDetailRow label="Payment Method" value={viewingVoucher.salaryPaymentMethod} />
                             <VoucherDetailRow label="Transaction ID" value={viewingVoucher.transactionId} />
                             <VoucherDetailRow label="Cheque No." value={viewingVoucher.chequeNo} />
                             <VoucherDetailRow label="Bank Name" value={viewingVoucher.bankName} />
                        </>
                    )}
                    {viewingVoucher.type === 'Utility Bill' && (
                        <>
                            <VoucherDetailRow label="Utility Type" value={viewingVoucher.utilityType} />
                            <VoucherDetailRow label="Due Date" value={viewingVoucher.billDueDate ? new Date(viewingVoucher.billDueDate).toLocaleDateString() : 'N/A'} />
                            <VoucherDetailRow label="Payment Date" value={viewingVoucher.billPaymentDate ? new Date(viewingVoucher.billPaymentDate).toLocaleDateString() : 'N/A'} />
                            <VoucherDetailRow label="Submitted By" value={viewingVoucher.billSubmittingPerson} />
                            <VoucherDetailRow label="Payment Method" value={viewingVoucher.billPaymentMethod} />
                            <VoucherDetailRow label="Transaction ID" value={viewingVoucher.transactionId} />
                            <VoucherDetailRow label="Cheque No." value={viewingVoucher.chequeNo} />
                            <VoucherDetailRow label="Bank Name" value={viewingVoucher.bankName} />
                        </>
                    )}
                    {viewingVoucher.type === 'Maintenance' && (
                         <>
                            <VoucherDetailRow label="Asset" value={viewingVoucher.assetName} />
                            <VoucherDetailRow label="Vendor" value={viewingVoucher.serviceVendorName} />
                            <VoucherDetailRow label="Vendor Contact" value={viewingVoucher.vendorContact} />
                            <VoucherDetailRow label="Invoice #" value={viewingVoucher.vendorInvoiceNumber} />
                            <VoucherDetailRow label="Invoice Date" value={viewingVoucher.invoiceDate ? new Date(viewingVoucher.invoiceDate).toLocaleDateString() : 'N/A'} />
                            <VoucherDetailRow label="Parts Cost" value={`Rs. ${(viewingVoucher.partsCost || 0).toFixed(2)}`} />
                            <VoucherDetailRow label="Labor Cost" value={`Rs. ${(viewingVoucher.laborCost || 0).toFixed(2)}`} />
                            <VoucherDetailRow label="Other Charges" value={`Rs. ${(viewingVoucher.otherCharges || 0).toFixed(2)}`} />
                            <VoucherDetailRow label="Subtotal" value={`Rs. ${(viewingVoucher.subtotal || 0).toFixed(2)}`} />
                            <VoucherDetailRow label="Payment Method" value={viewingVoucher.maintenancePaymentMethod} />
                            <VoucherDetailRow label="Transaction ID" value={viewingVoucher.transactionId} />
                            <VoucherDetailRow label="Cheque No." value={viewingVoucher.chequeNo} />
                            <VoucherDetailRow label="Bank Name" value={viewingVoucher.bankName} />
                            {viewingVoucher.serviceDescription && <div className="text-sm py-1 border-b"><dt className="text-muted-foreground">Service Description:</dt><dd className="font-medium whitespace-pre-wrap">{viewingVoucher.serviceDescription}</dd></div>}
                        </>
                    )}
                    {viewingVoucher.type === 'SD Loan Repayment' && (
                        <>
                            <VoucherDetailRow label="Paid to (SD)" value={viewingVoucher.sdName} />
                            <VoucherDetailRow label="In favor of (Delivery Man)" value={viewingVoucher.deliveryManName} />
                            <VoucherDetailRow label="Original Loan Date" value={viewingVoucher.loanDate ? new Date(viewingVoucher.loanDate).toLocaleDateString() : 'N/A'} />
                            <VoucherDetailRow label="Payment Verified By" value={viewingVoucher.verifyingPersonName} />
                        </>
                    )}
                </div>
            )}
            <DialogFooter className="gap-2 sm:justify-between">
                <Button variant="outline" onClick={handleDownloadVoucherPdf} disabled={!viewingVoucher}><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
                <DialogClose asChild>
                    <Button type="button" variant="outline">Close</Button>
                </DialogClose>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
       <AlertDialog open={isVoucherDeleteOpen} onOpenChange={setIsVoucherDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will permanently delete voucher {voucherToDelete?.voucherId}. This cannot be undone.
              <br/><br/>
              <strong className="text-destructive">IMPORTANT:</strong> This will NOT automatically adjust the source account balance. You may need to create a new transaction to correct the balance.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteVoucher} className={cn(buttonVariants({ variant: "destructive" }))} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

        <Dialog open={isDebitCreditDialogOpen} onOpenChange={setIsDebitCreditDialogOpen}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader><DialogTitle>Create Debit/Credit Voucher</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4 max-h-[75vh] overflow-y-auto pr-2">
                    <div>
                        <Label>Transaction For</Label>
                        <RadioGroup value={manualVoucherData.target} onValueChange={(v) => { setManualVoucherData(p => ({...p, target: v, sdId: '', companyId: '', debitOrCredit: v === 'Company' ? 'Credit' : 'Credit'})) }} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="SD" id="sd"/><Label htmlFor="sd">Sub Distributor</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Company" id="company" /><Label htmlFor="company">Company</Label></div></RadioGroup>
                    </div>

                    {manualVoucherData.target === 'SD' ? (
                        <Select onValueChange={(v) => setManualVoucherData(p => ({...p, sdId: v}))}><SelectTrigger><Wallet className="mr-2 h-4 w-4"/><SelectValue placeholder="Select SD..."/></SelectTrigger><SelectContent>{sds.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
                    ) : (
                        <Select onValueChange={(v) => setManualVoucherData(p => ({...p, companyId: v}))}><SelectTrigger><Building className="mr-2 h-4 w-4"/><SelectValue placeholder="Select Company..."/></SelectTrigger><SelectContent>{companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                    )}

                    {manualVoucherData.target === 'SD' && (
                        <div>
                            <Label>Transaction Type</Label>
                            <RadioGroup value={manualVoucherData.debitOrCredit} onValueChange={(v) => setManualVoucherData(p => ({...p, debitOrCredit: v}))} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Debit" id="debit"/><Label htmlFor="debit">Debit</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Credit" id="credit" /><Label htmlFor="credit">Credit</Label></div></RadioGroup>
                            <p className="text-xs text-muted-foreground mt-1">
                            {manualVoucherData.debitOrCredit === 'Debit' ? 'Debit FROM SD Wallet TO a KM Account.' : 'Credit TO SD Wallet FROM a KM Account.'}
                            </p>
                        </div>
                    )}
                    

                    <div><Label>Amount (Rs.)</Label><Input type="number" value={manualVoucherData.amount} onChange={e => setManualVoucherData(p => ({...p, amount: Number(e.target.value)}))} /></div>

                    {manualVoucherData.target === 'SD' && (
                        <div>
                            <Label>KM Account</Label>
                            <Select value={manualVoucherData.paidFromAccountId} onValueChange={(v) => setManualVoucherData(p => ({...p, paidFromAccountId: v}))}>
                                <SelectTrigger>
                                <Wallet className="mr-2 h-4 w-4"/>
                                <SelectValue placeholder="Select KM Account..."/></SelectTrigger>
                                <SelectContent>{receiverAccounts.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.id} (Rs. {acc.balance.toFixed(2)})</SelectItem>)}</SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground mt-1">
                                For Credit, this is the SOURCE. For Debit, this is the DESTINATION.
                            </p>
                        </div>
                    )}
                    
                    {manualVoucherData.target === 'SD' && manualVoucherData.debitOrCredit === 'Credit' && (
                        <div className="space-y-4 border rounded-md p-4">
                            <Label>Payment Channel Details</Label>
                            <RadioGroup value={manualVoucherData.paymentChannel} onValueChange={(v) => setManualVoucherData(p => ({...p, paymentChannel: v}))} className="flex space-x-4"><div className="flex items-center space-x-2"><RadioGroupItem value="Bank" id="p-bank"/><Label htmlFor="p-bank">Bank</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Mobile" id="p-mobile" /><Label htmlFor="p-mobile">Mobile</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Cash" id="p-cash" /><Label htmlFor="p-cash">Cash</Label></div></RadioGroup>
                            
                            {manualVoucherData.paymentChannel === 'Bank' && (<div className="space-y-2 pt-2"><Select value={manualVoucherData.bankPaymentMethod} onValueChange={(v) => setManualVoucherData(p => ({...p, bankPaymentMethod: v}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Online Transfer">Online Transfer</SelectItem><SelectItem value="Cheque">Cheque</SelectItem><SelectItem value="Bank Draft">Bank Draft</SelectItem><SelectItem value="Pay Order">Pay Order</SelectItem></SelectContent></Select>
                            {manualVoucherData.bankPaymentMethod === 'Online Transfer' && <div><Label className="text-xs">Slip No.</Label><Input value={manualVoucherData.slipNo} onChange={e => setManualVoucherData(p => ({...p, slipNo: e.target.value}))}/></div>}
                            {manualVoucherData.bankPaymentMethod === 'Cheque' && <div className="grid grid-cols-2 gap-2"><div><Label className="text-xs">Cheque No.</Label><Input value={manualVoucherData.chequeNo} onChange={e => setManualVoucherData(p => ({...p, chequeNo: e.target.value}))}/></div><div><Label className="text-xs">Bank Name</Label><Input value={manualVoucherData.bankName} onChange={e => setManualVoucherData(p => ({...p, bankName: e.target.value}))}/></div></div>}
                            {manualVoucherData.bankPaymentMethod === 'Bank Draft' && <div className="grid grid-cols-2 gap-2"><div><Label className="text-xs">DB No.</Label><Input value={manualVoucherData.dbNumber} onChange={e => setManualVoucherData(p => ({...p, dbNumber: e.target.value}))}/></div><div><Label className="text-xs">Bank Name</Label><Input value={manualVoucherData.bankName} onChange={e => setManualVoucherData(p => ({...p, bankName: e.target.value}))}/></div></div>}
                            {manualVoucherData.bankPaymentMethod === 'Pay Order' && <div className="grid grid-cols-2 gap-2"><div><Label className="text-xs">Pay Order No.</Label><Input value={manualVoucherData.payOrderNo} onChange={e => setManualVoucherData(p => ({...p, payOrderNo: e.target.value}))}/></div><div><Label className="text-xs">Bank Name</Label><Input value={manualVoucherData.bankName} onChange={e => setManualVoucherData(p => ({...p, bankName: e.target.value}))}/></div></div>}
                            </div>)}
                            {manualVoucherData.paymentChannel === 'Mobile' && (<div className="space-y-2 pt-2"><Select value={manualVoucherData.mobileService} onValueChange={(v) => setManualVoucherData(p => ({...p, mobileService: v}))}><SelectTrigger><SelectValue placeholder="Select service..."/></SelectTrigger><SelectContent>{mobileServices.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select><div><Label className="text-xs">Transaction ID</Label><Input value={manualVoucherData.transactionId} onChange={e => setManualVoucherData(p => ({...p, transactionId: e.target.value}))}/></div></div>)}
                            {manualVoucherData.paymentChannel === 'Cash' && (<div className="space-y-2 pt-2"><div><Label>Handing Over Person Name/CNIC</Label><div className="grid grid-cols-2 gap-2"><Input placeholder="Name" value={manualVoucherData.cashHandingOverPersonName} onChange={e => setManualVoucherData(p => ({...p, cashHandingOverPersonName: e.target.value}))}/><Input placeholder="CNIC" value={manualVoucherData.cashHandingOverPersonCnic} onChange={e => setManualVoucherData(p => ({...p, cashHandedOverPersonCnic: e.target.value}))}/></div></div><div><Label>Handed Over To Person Name/CNIC</Label><div className="grid grid-cols-2 gap-2"><Input placeholder="Name" value={manualVoucherData.cashHandedOverToPersonName} onChange={e => setManualVoucherData(p => ({...p, cashHandedOverToPersonName: e.target.value}))}/><Input placeholder="CNIC" value={manualVoucherData.cashHandedOverToPersonCnic} onChange={e => setManualVoucherData(p => ({...p, cashHandedOverToPersonCnic: e.target.value}))}/></div></div></div>)}
                        </div>
                    )}
                    
                    <div><Label>Notes / Details</Label><Textarea value={manualVoucherData.notes} onChange={e => setManualVoucherData(p => ({...p, notes: e.target.value}))}/></div>

                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                    <Button onClick={handleManualTransactionSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin"/> : "Create Voucher"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  );
}

    

    