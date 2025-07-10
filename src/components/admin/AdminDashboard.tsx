
"use client";
import React from 'react';
import ProductManagement from './ProductManagement';
import ShopManagement from './ShopManagement';
import StoreManagement from './StoreManagement';
import AreaManagement from './AreaManagement';
import DailyAssignmentManagement from './DailyAssignmentManagement';
import AllOrdersView from './AllOrdersView';
import AdminReportsView from './AdminReportsView';
import AdminOverview from './AdminOverview'; 
import SalesmanManagement from './SalesmanManagement';
import OrderBookerManagement from './OrderBookerManagement';
import ReturnManagement from './ReturnManagement';
import PaymentManagement from './PaymentManagement';
import PerformanceManagement from './PerformanceManagement';
import OperatingManual from './OperatingManual';

interface AdminDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
  onEditOrder: (orderId: string) => void;
}

export default function AdminDashboard({ activeView, setActiveView, onEditOrder }: AdminDashboardProps) {

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <AdminOverview setActiveView={setActiveView} />;
      case 'products':
        return <ProductManagement />;
      case 'salesmen':
        return <SalesmanManagement />;
      case 'bookers':
        return <OrderBookerManagement />;
      case 'shops':
        return <ShopManagement />;
      case 'stores':
        return <StoreManagement />;
      case 'areas':
        return <AreaManagement />;
      case 'assignments':
        return <DailyAssignmentManagement />;
      case 'orders':
        return <AllOrdersView onEditOrder={onEditOrder} />;
      case 'payments':
        return <PaymentManagement />;
      case 'reports':
        return <AdminReportsView />;
      case 'returns':
        return <ReturnManagement />;
      case 'performance':
        return <PerformanceManagement />;
      case 'manual':
        return <OperatingManual />;
      default:
        return <AdminOverview setActiveView={setActiveView} />; 
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
