
"use client";
import React from 'react';
import ProductManagement from './ProductManagement';
import SDManagement from './SDManagement';
import StoreManagement from './StoreManagement';
import AreaManagement from './AreaManagement';
import DailyAssignmentManagement from './DailyAssignmentManagement';
import AllOrdersView from './AllOrdersView';
import AdminReportsView from './AdminReportsView';
import AdminOverview from './AdminOverview'; 
import DeliveryManManagement from './DeliveryManManagement';
import TSOManagement from './TSOManagement';
import ReturnManagement from './ReturnManagement';
import PaymentManagement from './PaymentManagement';
import PerformanceManagement from './PerformanceManagement';
import CompanyManagement from './CompanyManagement';
import SdLedgerGenerator from './SdLedgerGenerator';
import SystemInfo from './SystemInfo';
import SalesSummary from './SalesSummary';
import TargetManagement from './TargetManagement';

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
      case 'companies':
        return <CompanyManagement />;
      case 'products':
        return <ProductManagement />;
      case 'delivery-men':
        return <DeliveryManManagement />;
      case 'tsos':
        return <TSOManagement />;
      case 'sds':
        return <SDManagement setActiveView={setActiveView} />;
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
      case 'sd-ledger':
        return <SdLedgerGenerator />;
      case 'reports':
        return <AdminReportsView />;
      case 'sales-summary':
        return <SalesSummary />;
      case 'returns':
        return <ReturnManagement />;
      case 'performance':
        return <PerformanceManagement />;
      case 'targets':
        return <TargetManagement />;
      case 'info':
        return <SystemInfo />;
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
