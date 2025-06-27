
"use client";
import React from 'react';
import NewOrderView from './NewOrderView';
import MyShopsView from './MyShopsView';
import MyOrdersView from './MyOrdersView';
import MyAssignmentsView from './MyAssignmentsView';
import OrderBookerOverview from './OrderBookerOverview';

interface OrderBookerDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export default function OrderBookerDashboard({ activeView, setActiveView }: OrderBookerDashboardProps) {

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <OrderBookerOverview setActiveView={setActiveView} />;
      case 'new-order':
        return <NewOrderView />;
      case 'my-shops':
        return <MyShopsView />;
      case 'my-orders':
        return <MyOrdersView />;
      // The 'my-assignments' view is no longer directly used in the main workflow
      // but is kept for historical reference if needed.
      case 'my-assignments':
        return <MyAssignmentsView />;
      default:
        return <OrderBookerOverview setActiveView={setActiveView} />; 
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
