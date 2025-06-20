export type UserRole = 'admin' | 'distributor';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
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
  outstandingAmount: number;
}

export interface Distributor {
  id: string; 
  name: string;
  email: string;
  assignedStoreId: string | null;
  assignedAreaIds: string[];
}

export interface Area {
  id: string;
  name: string;
}

export interface DailyAssignment {
  id: string;
  date: string; // ISO string
  distributorId: string;
  areaId: string;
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
  shopId: string;
  shopName?: string;
  date: string; // ISO String
  items: DeliveryItem[];
  paymentType: 'full' | 'credit';
  totalAmount: number;
  amountPaid?: number;
  outstandingAmountForThisDelivery: number;
}
