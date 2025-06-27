
"use client";
import React from 'react';
import OrderInterface from './OrderInterface';
import MyAreasView from './MyAreasView';
import MyOrdersLogView from './MyOrdersLogView';
import OrderBookerOverview from './DistributorOverview'; // The filename is DistributorOverview but component is OrderBookerOverview
import AddShopView from './AddShopView';

interface OrderBookerDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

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
        return <OrderBookerOverview setActiveView={setActiveView} />; // Default to overview
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
