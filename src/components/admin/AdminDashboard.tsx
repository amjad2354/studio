
"use client";
import React from 'react';
import ProductManagement from './ProductManagement';
import DistributorManagement from './DistributorManagement';
import ShopManagement from './ShopManagement';
import StoreManagement from './StoreManagement';
import AreaManagement from './AreaManagement';
import DailyAssignmentManagement from './DailyAssignmentManagement';
import AllDeliveriesView from './AllDeliveriesView';
import AdminReportsView from './AdminReportsView';
import AdminOverview from './AdminOverview'; 
import PendingApprovals from './PendingApprovals'; // Import new component

interface AdminDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export default function AdminDashboard({ activeView, setActiveView }: AdminDashboardProps) {

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <AdminOverview />;
      case 'pendingApprovals': // Add new case
        return <PendingApprovals />;
      case 'products':
        return <ProductManagement />;
      case 'distributors':
        return <DistributorManagement />;
      case 'shops':
        return <ShopManagement />;
      case 'stores':
        return <StoreManagement />;
      case 'areas':
        return <AreaManagement />;
      case 'assignments':
        return <DailyAssignmentManagement />;
      case 'deliveries':
        return <AllDeliveriesView />;
      case 'reports':
        return <AdminReportsView />;
      default:
        return <AdminOverview />; 
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
