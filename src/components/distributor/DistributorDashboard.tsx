
"use client";
import React from 'react';
import DeliveryInterface from './DeliveryInterface';
import MyShopsView from './MyShopsView';
import MyDeliveriesLogView from './MyDeliveriesLogView';
import OrderBookerOverview from './DistributorOverview'; // New Overview component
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
      case 'delivery':
        return <DeliveryInterface />;
      case 'myShops':
        return <MyShopsView />;
      case 'addShop':
        return <AddShopView setActiveView={setActiveView} />;
      case 'myDeliveries':
        return <MyDeliveriesLogView />;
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
