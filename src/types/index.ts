

export type UserRole = 'admin' | 'tso';

export interface Company {
  id: string;
  name: string;
  type: string;
  spokesPerson: string;
  contactNumber: string;
  email: string;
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
  pricePerPiece: number;
  pricePerBox: number;
  description?: string;
  icon?: string; 
  currentStock: number; 
  category?: string;
  sku?: string;
  unitOfMeasure?: string;
  piecesPerBox: number;
  assignedStoreId: string; 
  assignedStoreName?: string;
  companyId: string;
  companyName: string;
}

export interface Store {
  id:string;
  name: string;
  location: string;
}

export interface SubDistributor {
  id: string;
  name: string;
  location: string;
  tsoId: string;
  tsoName?: string;
  outstandingAmount: number;
  walletBalance?: number;
  contactPerson?: string;
  contactPhone?: string;
  sdType?: string;
  areaId?: string;
  areaName?: string;
}

export interface Area {
  id: string;
  name: string;
}

export interface DeliveryManAssignment {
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
  boxQuantity: number;
  pieceQuantity: number;
  pricePerBox: number;
  pricePerPiece: number;
  totalPrice: number; // This is the final price for the item after discount and including tax
  taxAmount: number; // Tax for this item
  
  // new fields for detailed discount info
  itemSubtotal: number; 
  itemDiscount: number;
  discountType: 'none' | 'fixed' | 'per_box';
  discountValue: number;

  // Legacy fields
  pricingUnit?: 'box' | 'piece';
  quantity: number;
}


export interface ReturnedItem {
  productId: string;
  returnedQuantity: number;
  unitPrice: number;
}

export type TaxStatus = 'filer' | 'non-filer' | 'exempted';

export interface Order {
  id: string; 
  orderId?: string; 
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
  subtotal: number;
  discountAmount: number;
  totalTaxAmount: number;
  totalAmount: number; // Grand total including tax
  amountPaid: number;
  outstandingAmountForThisOrder: number;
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

export interface DeliveryMan {
  id: string;
  name: string;
  contactPhone: string;
  address: string;
  cnicNumber?: string;
  vehicleType?: string;
  vehicleNumber?: string;
}

export interface Payment {
  id: string;
  sdId: string;
  sdName: string;
  amount: number;
  paymentMethod: 'Online' | 'Cash' | 'Cheque';
  date: string; // ISO String
  notes?: string;
  recordedById: string; // Admin UID
  recordedByName: string;
}

export interface Voucher {
  id: string;
  date: string; // ISO String
  amount: number;
  type: 'Company Payment' | 'Other Expense';
  details: string;
  recordedById: string;
  recordedByName: string;
  slipNo?: string;
  payOrderNo?: string;
  chequeNo?: string;
  bankName?: string;
}

export interface LedgerEntry {
  id: string;
  sdId: string;
  sdName: string;
  date: string; // ISO
  type: 'Payment' | 'Trade Offer' | 'Claim Adjustment' | 'Invoice' | 'Amount Received';
  amount: number; // General amount for simple entries
  newAmount?: number; // Base amount for invoice calculation
  tradeOfferType?: 'Percentage' | 'Fixed' | 'Per Box';
  tradeOfferValue?: number;
  claimAdjustment?: number;
  invoiceValue?: number;
  companyId?: string;
  companyName?: string;
  productId?: string;
  productName?: string;
  productPrice?: number; // Price per box at time of transaction
  notes: string;
  recordedById: string;
  recordedByName: string;
  balanceAfter: number; // For running balance calculation
  // Payment specific fields
  slipNo?: string;
  easypaisaId?: string;
  chequeNo?: string;
  bankName?: string;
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
  type: 'Order' | 'Payment' | 'Return' | 'Amount Received' | 'Invoice' | 'Trade Offer' | 'Claim Adjustment' | 'Ledger Entry';
  details: string;
  debit: number;
  credit: number;
  balance: number;
  orderObject?: Order;
  ledgerEntryObject?: LedgerEntry;
};
