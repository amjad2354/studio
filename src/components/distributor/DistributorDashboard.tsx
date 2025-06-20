
"use client";
import React from 'react';
import DeliveryInterface from './DeliveryInterface';
import MyShopsView from './MyShopsView';
import MyDeliveriesLogView from './MyDeliveriesLogView';
import DistributorOverview from './DistributorOverview'; // New Overview component

interface DistributorDashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export default function DistributorDashboard({ activeView, setActiveView }: DistributorDashboardProps) {
  
  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DistributorOverview />;
      case 'delivery':
        return <DeliveryInterface />;
      case 'myShops':
        return <MyShopsView />;
      case 'myDeliveries':
        return <MyDeliveriesLogView />;
      default:
        return <DistributorOverview />; // Default to overview
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
