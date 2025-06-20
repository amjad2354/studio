
export type UserRole = 'admin' | 'distributor';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  role: UserRole | null;
  // Fields specific to distributor when stored in 'users' collection
  password?: string; // For Firestore record, not for auth. Handled by Firebase Auth.
  assignedStoreId?: string | null; // This is the store the *distributor* might be primarily associated with, if any.
  assignedStoreName?: string;
  assignedAreaIds?: string[];
  assignedAreaNames?: string[];
}

// This can represent the structure in 'users' collection for distributors
export interface Distributor extends UserProfile {
  // Inherits from UserProfile, role will be 'distributor'
  // All distributor-specific fields are now part of UserProfile for simplicity when role is 'distributor'
}


export interface Product {
  id: string;
  name: string;
  price: number;
  description?: string;
  icon?: string; // Currently not used, but available
  currentStock: number; // Stock in the assignedStoreId
  category?: string;
  sku?: string;
  unitOfMeasure?: string;
  assignedStoreId: string; // ID of the store this product's currentStock refers to
  assignedStoreName?: string; // For display convenience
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
  distributorId?: string; // UID of the assigned distributor (from UserProfile)
  distributorName?: string; // For display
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
  distributorId: string; // UID of the assigned distributor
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
  id: string; // Firestore document ID
  deliveryId?: string; // Human-readable/generated ID
  distributorId: string; // UID of the distributor
  distributorName?: string; // For display
  shopId: string;
  shopName?: string;
  storeId?: string; // Added to track source store for this specific delivery
  date: string; // ISO String
  items: DeliveryItem[];
  paymentType: 'full' | 'credit';
  totalAmount: number;
  amountPaid?: number;
  outstandingAmountForThisDelivery: number;
}

// For Reports
export interface InventoryReportItem { // This type might be used if stock is tracked per store
  productId: string;
  productName: string;
  storeId: string;
  storeName: string;
  stock: number;
}

export interface SalesReportItem { // Example, not fully implemented in reports yet
  productId: string;
  productName: string;
  totalQuantitySold: number;
  totalRevenue: number;
}

