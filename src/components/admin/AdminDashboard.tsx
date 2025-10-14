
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
import EmployeeManagement from './EmployeeManagement';
import UserAccountManagement from './UserAccountManagement';
import PaymentManagement from './PaymentManagement';
import CompanyManagement from './CompanyManagement';
import SdLedgerGenerator from './SdLedgerGenerator';
import CompanyLedger from './CompanyLedger';
import ReturnsDashboard from './ReturnsDashboard';
import RegionManagement from './RegionManagement';
import ZoneManagement from './ZoneManagement';
import TerritoryManagement from './TerritoryManagement';
import TownManagement from './TownManagement';
import KmInsights from './KmInsights';
import SystemInfo from './SystemInfo';
import SalesSummary from './reports/SalesSummary';
import TargetManagement from './TargetManagement';

interface AdminDashboardProps {
  activeView: string;
  setActiveView: (view: string, data?: any) => void;
  onEditOrder: (orderId: string) => void;
}

export default function AdminDashboard({ activeView, setActiveView, onEditOrder }: AdminDashboardProps) {
  const [viewData, setViewData] = React.useState<any>(null);

  const handleSetActiveView = (view: string, data?: any) => {
    setViewData(data);
    setActiveView(view, data);
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <AdminOverview setActiveView={handleSetActiveView} />;
      case 'km-insights':
        return <KmInsights setActiveView={handleSetActiveView} />;
      case 'companies':
        return <CompanyManagement setActiveView={handleSetActiveView} />;
      case 'products':
        return <ProductManagement />;
      case 'employees':
        return <EmployeeManagement />;
      case 'delivery-men':
        return <DeliveryManManagement />;
      case 'user-accounts':
        return <UserAccountManagement setActiveView={handleSetActiveView} />;
      case 'sds':
        return <SDManagement setActiveView={handleSetActiveView} />;
      case 'stores':
        return <StoreManagement />;
      case 'regions':
        return <RegionManagement />;
      case 'zones':
        return <ZoneManagement />;
      case 'areas':
        return <AreaManagement />;
      case 'territories':
        return <TerritoryManagement />;
      case 'towns':
        return <TownManagement />;
      case 'assignments':
        return <DailyAssignmentManagement />;
      case 'orders':
        return <AllOrdersView onEditOrder={onEditOrder} />;
      case 'payments':
        return <PaymentManagement setActiveView={handleSetActiveView} />;
      case 'sd-ledger':
        return <SdLedgerGenerator preselectedSdId={viewData?.sdId} />;
      case 'company-ledger':
        return <CompanyLedger companyId={viewData?.companyId} companyName={viewData?.companyName} />;
      case 'reports':
        return <AdminReportsView preselectedAccountId={viewData?.accountId} />;
      case 'sales-summary':
        return <SalesSummary />;
      case 'targets':
        return <TargetManagement />;
      case 'returns':
        return <ReturnsDashboard />;
      case 'about-km':
        return <SystemInfo />;
      default:
        return <AdminOverview setActiveView={handleSetActiveView} />; 
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
