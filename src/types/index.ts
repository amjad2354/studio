
export type UserRole = 'admin' | 'distributor';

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

export interface Distributor extends UserProfile {
  // Inherits from UserProfile, role will be 'distributor'
}


export interface Product {
  id: string;
  name: string;
  price: number;
  description?: string;
  icon?: string; 
  currentStock: number; 
  category?: string;
  sku?: string;
  unitOfMeasure?: string;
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
  distributorId?: string; 
  distributorName?: string; 
  outstandingAmount: number;
  contactPerson?: string;
  contactPhone?: string;
  shopType?: string;
}

export interface Area {
  id: string;
  name: string;
}

export interface DailyAssignment {
  id: string;
  date: string; // ISO string
  distributorId: string; 
  distributorName?: string; 
  areaId: string;
  areaName?: string; 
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
  distributorName?: string; 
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

export interface PendingSignup {
  id: string; // Firestore document ID
  displayName: string;
  email: string;
  role: UserRole;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string; // ISO string
  // For admin approval if role is distributor
  assignedStoreId?: string | null;
  assignedStoreName?: string;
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
