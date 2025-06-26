"use client";
import React from 'react';
import ProductManagement from './ProductManagement';
import OrderBookerManagement from './DistributorManagement';
import ShopManagement from './ShopManagement';
import StoreManagement from './StoreManagement';
import AreaManagement from './AreaManagement';
import DailyAssignmentManagement from './DailyAssignmentManagement';
import AllOrdersView from './AllOrdersView';
import AdminReportsView from './AdminReportsView';
import AdminOverview from './AdminOverview'; 
import SalesmanManagement from './SalesmanManagement';
import ReturnManagement from './ReturnManagement';
import PaymentManagement from './PaymentManagement';
import PerformanceManagement from './PerformanceManagement';

interface AdminDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export default function AdminDashboard({ activeView, setActiveView }: AdminDashboardProps) {

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <AdminOverview setActiveView={setActiveView} />;
      case 'products':
        return <ProductManagement />;
      case 'users':
        return <OrderBookerManagement />;
      case 'salesmen':
        return <SalesmanManagement />;
      case 'shops':
        return <ShopManagement />;
      case 'stores':
        return <StoreManagement />;
      case 'areas':
        return <AreaManagement />;
      case 'assignments':
        return <DailyAssignmentManagement />;
      case 'orders':
        return <AllOrdersView />;
      case 'payments':
        return <PaymentManagement />;
      case 'reports':
        return <AdminReportsView />;
      case 'returns':
        return <ReturnManagement />;
      case 'performance':
        return <PerformanceManagement />;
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
