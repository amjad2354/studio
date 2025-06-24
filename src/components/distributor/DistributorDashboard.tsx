
"use client";
import React from 'react';
import DeliveryInterface from './DeliveryInterface';
import MyShopsView from './MyShopsView';
import MyDeliveriesLogView from './MyDeliveriesLogView';
import DistributorOverview from './DistributorOverview'; // New Overview component
import AddShopView from './AddShopView';

interface DistributorDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export default function DistributorDashboard({ activeView, setActiveView }: DistributorDashboardProps) {
  
  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DistributorOverview setActiveView={setActiveView} />;
      case 'delivery':
        return <DeliveryInterface />;
      case 'myShops':
        return <MyShopsView />;
      case 'addShop':
        return <AddShopView setActiveView={setActiveView} />;
      case 'myDeliveries':
        return <MyDeliveriesLogView />;
      default:
        return <DistributorOverview setActiveView={setActiveView} />; // Default to overview
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
