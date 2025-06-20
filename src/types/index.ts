
export type UserRole = 'admin' | 'distributor';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null; // Added for avatar
  role: UserRole | null;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  description?: string;
  icon?: string;
  currentStock: number;
}

export interface Store {
  id: string;
  name: string;
  location: string;
}

export interface Shop {
  id: string;
  name: string;
  location: string;
  distributorId?: string;
  distributorName?: string; // For display
  outstandingAmount: number;
}

export interface Distributor {
  id: string;
  name: string;
  email: string;
  password?: string; // For creation, not typically stored/retrieved in plain text
  assignedStoreId: string | null;
  assignedStoreName?: string; // For display
  assignedAreaIds: string[];
  assignedAreaNames?: string[]; // For display
}

export interface Area {
  id: string;
  name: string;
}

export interface DailyAssignment {
  id: string;
  date: string; // ISO string
  distributorId: string;
  distributorName?: string; // For display
  areaId: string;
  areaName?: string; // For display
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
  distributorId: string;
  distributorName?: string; // For display
  shopId: string;
  shopName?: string;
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

    