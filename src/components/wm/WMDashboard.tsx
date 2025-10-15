
"use client";
import React from 'react';
import WMOverview from './WMOverview';
import TotalStockView from './TotalStockView';
import DispatchedStockView from './DispatchedStockView';
import ReceivedStockView from './ReceivedStockView';
import ClosingStockView from './ClosingStockView';
import CumulativeSalesView from './CumulativeSalesView';
import ReturnsReportView from './ReturnsReportView';

interface WMDashboardProps {
  activeView: string;
  setActiveView: (view: string, data?: any) => void;
}

export default function WMDashboard({ activeView, setActiveView }: WMDashboardProps) {
  const [viewData, setViewData] = React.useState<any>(null);

  const handleSetActiveView = (view: string, data?: any) => {
    setViewData(data);
    setActiveView(view, data);
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <WMOverview setActiveView={handleSetActiveView} />;
      case 'total-stock':
        return <TotalStockView />;
      case 'dispatched-stock':
        return <DispatchedStockView />;
      case 'received-stock':
        return <ReceivedStockView />;
      case 'returns':
        return <ReturnsReportView />;
      case 'closing-stock':
        return <ClosingStockView />;
      case 'cumulative-sales':
        return <CumulativeSalesView />;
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
