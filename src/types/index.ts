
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
  assignedStoreId?: string | null; 
  assignedStoreName?: string;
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

export interface DailyAssignment {
  id: string;
  date: string; // ISO string
  tsoId: string; 
  tsoName?: string; 
  areaIds: string[];
  areaNames?: string[]; 
  storeId: string;
  storeName?: string;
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
  totalPrice: number; // This is the final price for the item after discount
  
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
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountPaid: number;
  outstandingAmountForThisOrder: number;
  previousSDBalance?: number;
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

// Legacy Shop type, will be fully replaced by SubDistributor
export interface Shop extends SubDistributor {}

    