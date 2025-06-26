

export type UserRole = 'admin' | 'order booker';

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

export interface OrderBooker extends UserProfile {
  // Inherits from UserProfile, role will be 'order booker'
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
}

export interface Store {
  id:string;
  name: string;
  location: string;
}

export interface Shop {
  id: string;
  name: string;
  location: string;
  orderBookerId?: string; 
  orderBookerName?: string; 
  outstandingAmount: number;
  contactPerson?: string;
  contactPhone?: string;
  shopType?: string;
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
  orderBookerId: string; 
  orderBookerName?: string; 
  areaId: string;
  areaName?: string; 
}

export interface SalesmanAssignment {
  id: string;
  date: string; // ISO string
  salesmanId: string;
  salesmanName: string;
  assignedOrderBookerIds: string[];
  assignedOrderBookerNames: string[];
  areaId?: string;
  areaName?: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  pricingUnit: 'piece' | 'box';
  totalPrice: number;
}

export interface ReturnedItem {
  productId: string;
  returnedQuantity: number;
  unitPrice: number;
}

export interface Order {
  id: string; 
  orderId?: string; 
  orderBookerId: string; 
  orderBookerName?: string; 
  shopId: string;
  shopName?: string;
  storeId?: string; 
  date: string; // ISO String
  items: OrderItem[];
  returnedItems?: ReturnedItem[];
  paymentType: 'full' | 'credit';
  subtotal: number;
  discount: number;
  discountType: 'fixed' | 'percentage' | 'per_piece' | 'per_box';
  discountValue: number;
  totalAmount: number;
  amountPaid: number;
  outstandingAmountForThisOrder: number;
}

export interface PendingSignup {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  requestedAt: string; // ISO String
  status: 'pending' | 'approved' | 'rejected';
}

export interface Salesman {
  id: string;
  name: string;
  contactPhone: string;
  address: string;
  cnicNumber?: string;
}

export interface Payment {
  id: string;
  shopId: string;
  shopName: string;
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

export interface DeliveryItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Delivery {
  id: string;
  deliveryId?: string;
  orderBookerId: string;
  orderBookerName: string;
  shopId: string;
  shopName?: string;
  storeId?: string;
  date: string; // ISO String
  items: DeliveryItem[];
  paymentType: 'full' | 'credit';
  totalAmount: number;
  amountPaid?: number;
  outstandingAmountForThisDelivery: number;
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
