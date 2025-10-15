
"use client";
import React from 'react';
import dynamic from 'next/dynamic';
import { AppLoading } from '@/components/shared/AppLoading';

const ProductManagement = dynamic(() => import('./ProductManagement'), { loading: () => <AppLoading /> });
const SDManagement = dynamic(() => import('./SDManagement'), { loading: () => <AppLoading /> });
const StoreManagement = dynamic(() => import('./StoreManagement'), { loading: () => <AppLoading /> });
const AreaManagement = dynamic(() => import('./AreaManagement'), { loading: () => <AppLoading /> });
const DailyAssignmentManagement = dynamic(() => import('./DailyAssignmentManagement'), { loading: () => <AppLoading /> });
const AllOrdersView = dynamic(() => import('./AllOrdersView'), { loading: () => <AppLoading /> });
const AdminReportsView = dynamic(() => import('./AdminReportsView'), { loading: () => <AppLoading /> });
const AdminOverview = dynamic(() => import('./AdminOverview'), { loading: () => <AppLoading /> });
const DeliveryManManagement = dynamic(() => import('./DeliveryManManagement'), { loading: () => <AppLoading /> });
const EmployeeManagement = dynamic(() => import('./EmployeeManagement'), { loading: () => <AppLoading /> });
const UserAccountManagement = dynamic(() => import('./UserAccountManagement'), { loading: () => <AppLoading /> });
const PaymentManagement = dynamic(() => import('./PaymentManagement'), { loading: () => <AppLoading /> });
const CompanyManagement = dynamic(() => import('./CompanyManagement'), { loading: () => <AppLoading /> });
const SdLedgerGenerator = dynamic(() => import('./SdLedgerGenerator'), { loading: () => <AppLoading /> });
const CompanyLedger = dynamic(() => import('./CompanyLedger'), { loading: () => <AppLoading /> });
const ReturnsDashboard = dynamic(() => import('./ReturnsDashboard'), { loading: () => <AppLoading /> });
const RegionManagement = dynamic(() => import('./RegionManagement'), { loading: () => <AppLoading /> });
const ZoneManagement = dynamic(() => import('./ZoneManagement'), { loading: () => <AppLoading /> });
const TerritoryManagement = dynamic(() => import('./TerritoryManagement'), { loading: () => <AppLoading /> });
const TownManagement = dynamic(() => import('./TownManagement'), { loading: () => <AppLoading /> });
const KmInsights = dynamic(() => import('./KmInsights'), { loading: () => <AppLoading /> });
const SystemInfo = dynamic(() => import('./SystemInfo'), { loading: () => <AppLoading /> });
const SalesSummary = dynamic(() => import('./reports/SalesSummary'), { loading: () => <AppLoading /> });
const TargetManagement = dynamic(() => import('./TargetManagement'), { loading: () => <AppLoading /> });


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
