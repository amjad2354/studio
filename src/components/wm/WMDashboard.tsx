
"use client";
import React from 'react';
import WMOverview from './WMOverview';

interface WMDashboardProps {
  activeView: string;
  setActiveView: (view: string, data?: any) => void;
}

export default function WMDashboard({ activeView, setActiveView }: WMDashboardProps) {
  const [viewData, setViewData] = React.useState<any>(null);

  const handleSetActiveView = (view: string, data?: any) => {
    setViewData(data);
    setActiveView(view);
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
      case 'total-stock':
      case 'dispatched-stock':
      case 'received-stock':
      case 'closing-stock':
      case 'cumulative-sales':
        return <WMOverview setActiveView={handleSetActiveView} />;
      default:
        return <WMOverview setActiveView={handleSetActiveView} />; 
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
