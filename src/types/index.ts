

export type UserRole = 'admin' | 'tso' | 'wm';

export interface Company {
  id: string;
  name: string;
  category: string;
  managerContact: string;
  contactNumber: string;
  headOfficeEmail: string;
  managerEmail?: string;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  role: UserRole | null;
  password?: string; 
  assignedStoreIds?: string[]; 
  assignedStoreNames?: string[];
  assignedCompanyIds?: string[];
  assignedCompanyNames?: string[];
  assignedAreaIds?: string[];
  assignedAreaNames?: string[];
}

export interface Product {
  id: string;
  name: string;
  tradePrice: number;
  basePrice: number;
  purchasePricePerCarton?: number;
  purchasePrice: number;
  salePricePercentage: number;
  retailPrice: number;
  pricePerCarton: number; 
  pricePerBox: number;
  pricePerPiece: number;
  description?: string;
  currentStock: number; 
  stock: {
    fresh: number;
    damage: number;
    expire: number;
  };
  category?: string;
  sku?: string;
  unitOfMeasure?: string;
  boxesPerCarton: number;
  piecesPerBox: number;
  assignedStoreId: string; 
  assignedStoreName?: string;
  companyId: string;
  companyName: string;
  productType?: 'TS' | 'Non-TS';
  batchCode?: string;
  mfgDate?: string;
  expDate?: string;
}

export interface Store {
  id:string;
  name: string;
  location: string;
}

export interface Region {
  id: string;
  name: string;
}

export interface Zone {
  id: string;
  name: string;
  regionId: string;
  regionName?: string;
}

export interface Area {
  id: string;
  name: string;
  zoneId?: string;
  zoneName?: string;
}

export interface Territory {
  id: string;
  name: string;
  areaId: string;
  areaName?: string;
}

export interface Town {
  id: string;
  name: string;
  territoryId: string;
  territoryName?: string;
}

export interface SubDistributor {
  id: string;
  sdCode?: string;
  name: string;
  location: string;
  tsoId: string;
  tsoName?: string;
  outstandingAmount: number;
  walletBalance?: number;
  contactPerson?: string;
  contactPhone?: string;
  sdType?: string;
  regionId?: string;
  regionName?: string;
  zoneId?: string;
  zoneName?: string;
  areaId?: string;
  areaName?: string;
  territoryId?: string;
  territoryName?: string;
  townId?: string;
  townName?: string;
  townType?: 'Primary' | 'Secondary';
  ntnNumber?: string;
  salesTaxNumber?: string;
  customerStatus?: 'Registered' | 'Unregistered';
  cnic?: string;
  strnStatus?: 'STRN' | 'NON STRN';
  strnNumber?: string;
  assignedCompanyIds?: string[];
  assignedCompanyNames?: string[];
}

export interface DailyAssignment {
  id: string;
  date: string; // ISO string
  deliveryManId: string;
  deliveryManName: string;
  assignedTsoIds: string[];
  assignedTsoNames: string[];
  assignedAreaIds: string[];
  assignedAreaNames: string[];
}

export interface OrderItem {
  productId: string;
  productName: string;
  productType?: 'TS' | 'Non-TS';
  batchCode?: string;
  
  boxQuantity: number; 
  pieceQuantity: number;

  appliedOfferId?: string;
  appliedOfferType?: 'none' | 'fixed' | 'percentage';
  appliedOfferValue?: number;
  
  // Input fields for compatibility, may be deprecated
  focQuantity?: number; 
  applyFurtherTax?: boolean; 
  

  // Calculated fields stored with the order
  packSize?: number;
  totalCartons?: number; 
  distPriceExclGst?: number;
  gst18?: number;
  furtherTax4?: number;
  totalGst?: number;
  grossValue?: number;
  advanceTax?: number;
  netAmount: number;
  retailPrice?: number;
  
  // Legacy/Compatibility fields that might still be useful
  cartonQuantity?: number; 
  pricePerCarton?: number;
  pricePerBox: number;
  pricePerPiece: number;
  totalPrice?: number;
  taxAmount?: number; 
  itemSubtotal: number;
  itemDiscount: number; 
  discountType?: string;
  discountValue?: number;
  quantity?: number;
  pricingUnit?: 'carton' | 'box';
  
  // For UI display, not stored in DB necessarily
  totalBoxes?: number; 
}

export interface CompanyInvoiceItem {
    productId: string;
    productName: string;
    cartonQuantity: number;
    totalBoxes: number;
    pricePerCarton: number;
    grossValue: number;
    totalAmount: number;
}

export interface CompanyInvoice {
  id: string;
  invoiceNumber: string;
  date: string; // ISO String
  companyId: string;
  companyName: string;
  storeId: string;
  storeName: string;
  items: CompanyInvoiceItem[];
  totalAmount: number;
  recordedById: string;
  recordedByName: string;
  purchaseOrderId?: string;
}

export interface CompanyReturnItem {
  productId: string;
  productName: string;
  cartonQuantity: number;
  boxQuantity: number;
  totalBoxes: number;
  stockType: 'Damage' | 'Expire' | 'Fresh';
}

export interface CompanyReturn {
  id: string;
  returnId: string;
  date: string; // ISO String
  companyId: string;
  companyName: string;
  storeId: string;
  storeName: string;
  items: CompanyReturnItem[];
  totalReturnValue: number;
  recordedById: string;
  recordedByName: string;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  purchasePricePerBox: number;
  boxesPerCarton: number;
  purchasePricePerCarton: number;
  quantityRequiredCartons: number;
  netPrice: number;
  isSelected: boolean;
}

export interface PurchaseOrder {
    id: string;
    poId: string;
    companyId: string;
    companyName: string;
    date: string; // ISO string
    items: PurchaseOrderItem[];
    totalCartons: number;
    totalAmount: number;
    status: 'pending' | 'fulfilled' | 'cancelled';
    createdBy: string;
    createdByName: string;
}

export interface ReturnedItem {
  productId: string;
  returnedQuantity: number;
  unitPrice: number;
  stockType: 'Damage' | 'Expire' | 'Fresh';
}

export type TaxStatus = 'filer' | 'non-filer' | 'exempted';

export interface Order {
  id: string; 
  orderId?: string; 
  orderBookerId: string;
  orderBookerName: string;
  shopId: string;
  shopName: string;
  tsoId: string; 
  tsoName?: string; 
  sdId: string;
  sdName?: string;
  storeId?: string; 
  date: string; // ISO String
  items: OrderItem[];
  returnedItems?: ReturnedItem[];
  paymentType: string;
  taxStatus: TaxStatus;
  subtotal: number; // Represents sum of Dist. Price Excl GST
  discountAmount: number; // Represents sum of all trade offers
  totalTaxAmount: number; // Represents sum of all taxes (GST + Advance)
  totalAmount: number; // Grand total (Net Amount)
  amountPaid: number;
  outstandingAmountForThisOrder: number;
  previousShopBalance: number;
  previousSDBalance?: number;
  walletBalanceAfter?: number; // For reporting
}

export interface PendingSignup {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  requestedAt: string; // ISO String
  status: 'pending' | 'approved' | 'rejected';
}

export interface DailyAssignment {
  id: string;
  date: string; // ISO string
  orderBookerId: string;
  orderBookerName: string;
  storeId: string;
  storeName: string;
  areaIds: string[];
  areaNames: string[];
}


export interface DeliveryMan {
  id: string;
  name: string;
  contactPhone: string;
  address: string;
  cnicNumber?: string;
  vehicleType?: string;
  vehicleNumber?: string;
}

export interface Employee {
  id: string;
  name: string;
  designation: string;
  salary: number;
  contactPhone: string;
  cnic: string;
  dob?: string; // Date of Birth
  age: number;
  address: string;
  joiningDate: string; // ISO string
  status: 'active' | 'inactive';
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}


export interface Payment {
  id: string;
  sdId: string;
  sdName: string;
  shopId?: string;
  shopName?: string;
  amount: number;
  paymentMethod: 'Online' | 'Cash' | 'Cheque';
  date: string; // ISO String
  notes?: string;
  recordedById: string; // Admin UID
  recordedByName: string;
  receiverAccount?: string;
}

export interface Voucher {
  id: string;
  voucherId?: string;
  date: string; // ISO String
  amount: number;
  type: 'Company Payment' | 'Miscellaneous Expense' | 'Fuel Payment' | 'Employee Salary' | 'Utility Bill' | 'Maintenance' | 'SD Loan Repayment' | 'Internal Loan' | 'Investment' | 'Taxation' | 'Credit Notes';
  recordedById: string;
  recordedByName: string;
  
  paidFromAccountId?: string;
  paidFromAccountName?: string;

  // Common payment fields
  chequeNo?: string;
  bankName?: string;
  transactionId?: string;

  // Company Payment & Investment & Taxation Fields
  companyId?: string;
  companyName?: string;
  slipNo?: string;
  payOrderNo?: string;
  dbNumber?: string;
  companyPaymentMethod?: 'Bank' | 'Mobile' | 'Cash';
  bankPaymentMethod?: 'Online Transfer' | 'Cheque' | 'Bank Draft' | 'Pay Order';
  mobileService?: string;
  cashHandingOverPersonName?: string;
  cashHandingOverPersonCnic?: string;
  cashHandedOverToPersonName?: string;
  cashHandedOverToPersonCnic?: string;
  
  // Miscellaneous Expense Fields
  payeeName?: string;
  purpose?: string;
  description?: string;
  miscPaymentMethod?: string;
  
  // Fuel Payment Fields
  valueUnit?: string;
  fuelType?: string;
  employeeId?: string;
  employeeName?: string;
  vehicleNumber?: string;
  redemptionDate?: string;
  fuelStationName?: string;
  odometerReading?: number;
  
  // Salary Fields
  payPeriodStartDate?: string;
  payPeriodEndDate?: string;
  basicSalary?: number;
  allowances?: number;
  deductions?: number;
  deductionDetails?: string;
  netSalary?: number;
  salaryPaymentMethod?: string;

  // Utility Bill Fields
  utilityType?: string;
  billDueDate?: string;
  billPaymentDate?: string;
  billSubmittingPerson?: string;
  billPaymentMethod?: string;

  // Maintenance Fields
  serviceVendorName?: string;
  vendorContact?: string;
  assetName?: string;
  serviceDescription?: string;
  vendorInvoiceNumber?: string;
  invoiceDate?: string;
  partsCost?: number;
  laborCost?: number;
  otherCharges?: number;
  subtotal?: number;
  maintenancePaymentMethod?: string;
  
  // SD Loan Repayment Fields
  sdId?: string;
  sdName?: string;
  deliveryManId?: string;
  deliveryManName?: string;
  loanDate?: string;

  // Internal Loan
  loanDirection?: 'Loan Received by KM' | 'Loan Repaid by KM';
  lenderName?: string;
  receivingKmAccount?: string; // For receiving loans
  
  // Investment
  investmentType?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleCapacity?: string;
  vehicleInvestmentType?: string;
  verifyingPersonName?: string;
  verifyingPersonRole?: string;

  // Taxation
  taxationType?: string;
  taxName?: string;

  // Generic details/notes field
  details?: string;
}

export interface LedgerEntry {
  id: string;
  sdId: string;
  sdName: string;
  date: string; // ISO
  type: 'Invoice' | 'Amount Received';
  amount: number; // Final amount credited or debited
  notes: string;
  recordedById: string;
  recordedByName: string;
  balanceAfter: number; // For reporting, might not be stored

  // Invoice-specific fields
  newAmount?: number;
  tradeOfferType?: 'Percentage' | 'Fixed' | 'Per Carton' | 'Per Box';
  tradeOfferValue?: number;
  claimAdjustment?: number;
  invoiceValue?: number; // newAmount + claimAdjustment
  companyId?: string;
  companyName?: string;
  productId?: string;
  productName?: string;
  productPrice?: number;

  // Amount Received specific fields
  actualAmountReceived?: number;
  paymentChannel?: 'Bank' | 'Mobile' | 'Cash' | 'Credit Notes';
  receiverAccount?: string;
  
  // Bank Payment Details
  bankName?: string;
  bankPaymentMethod?: 'Cheque' | 'Bank Draft' | 'Online Transfer' | 'Pay Order';
  chequeNo?: string;
  dbNumber?: string; // DB for Bank Draft
  payOrderNo?: string;
  
  // Mobile Payment Details
  mobileService?: string;
  transactionId?: string;
  slipNo?: string;
  
  // Cash Payment Details
  cashHandingOverPersonName?: string;
  cashHandingOverPersonCnic?: string;
  cashHandedOverToPersonName?: string;
  cashHandedOverToPersonCnic?: string;

  // Verifying Person Details
  verifyingPersonName?: string;
  verifyingPersonRole?: string;
}

export interface ReceiverAccount {
  id: string; // e.g., 'EasyPaisa Account', 'Bank Acc#1'
  balance: number;
}

export type TargetLevel = 'KM' | 'Region' | 'Zone' | 'Area' | 'Territory' | 'Town' | 'SD';

export interface Target {
  id: string;
  level: TargetLevel;
  entityId: string; // ID of the Region, Zone, Area, SD, etc.
  entityName: string;
  parentTargetId?: string; // To link to the parent level
  companyId?: string; // Optional: scope to a company
  companyName?: string;
  targetAmount?: number;
  targetCartons?: number;
  startDate: Date;
  endDate: Date;
}

export interface TradeOffer {
  id: string;
  targetTownType: 'Primary' | 'Secondary';
  offerType: 'percentage' | 'fixed';
  offerValue: number;
  basis: 'SP' | 'TP'; // Sale Price or Trade Price
  companyId: string;
  companyName?: string;
  productIds: string[]; // Empty array means all products of the company
  extendedDateRange?: { from: string; to: string; };
  createdAt: string; // ISO Date
}


// For Reports
export interface InventoryReportItem { 
  productId: string;
  productName: string;
  storeId: string;
  storeName: string;
  stock: number;
}

export interface SalesReportItem { 
  productId: string;
  productName: string;
  totalQuantitySold: number;
  totalRevenue: number;
}

// Transaction type for ledger
export type Transaction = {
  id: string;
  date: Date;
  type: 'Order' | 'Payment' | 'Return' | 'Invoice' | 'Amount Received' | 'Trade Offer' | 'Claim Adjustment' | 'Ledger Entry';
  details: string;
  debit: number;
  credit: number;
  balance: number;
  orderObject?: Order;
  ledgerEntryObject?: LedgerEntry;
  paymentObject?: Payment;
  returnObject?: {amount: number, orderId: string};
};

export interface Shop {
  id: string;
  name: string;
  location: string;
  outstandingAmount: number;
  orderBookerId: string;
  orderBookerName?: string;
  contactPerson?: string;
  contactPhone?: string;
  shopType?: string;
  areaId?: string;
  areaName?: string;
  townType?: 'Primary' | 'Secondary';
}
