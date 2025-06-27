
"use client";
import React from 'react';
import OrderInterface from './OrderInterface';
import MyAreasView from './MyAreasView';
import MyOrdersLogView from './MyOrdersLogView';
import OrderBookerOverview from './DistributorOverview';
import AddShopView from './AddShopView';

interface OrderBookerDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

// This component orchestrates the views for the "Order Booker" role.
export default function OrderBookerDashboard({ activeView, setActiveView }: OrderBookerDashboardProps) {
  
  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <OrderBookerOverview setActiveView={setActiveView} />;
      case 'newOrder':
        return <OrderInterface />;
      case 'myAreas':
        return <MyAreasView />;
      case 'addShop':
        return <AddShopView setActiveView={setActiveView} />;
      case 'myOrders':
        return <MyOrdersLogView />;
      default:
        // Default to the overview dashboard for safety.
        return <OrderBookerOverview setActiveView={setActiveView} />;
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
