
"use client";
import React, { useState } from 'react';
import NewOrderView from '../new-order/NewOrderView';
import MySDsView from './MyShopsView';
import MyOrdersView from './MyOrdersView';
import MyAssignmentsView from './MyAssignmentsView';
import TSOOverview from './TSOOverview';

interface TSODashboardProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export default function TSODashboard({ activeView, setActiveView }: TSODashboardProps) {
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);

  const handleEditOrder = (orderId: string) => {
    setEditingOrderId(orderId);
    setActiveView('new-order');
  };
  
  const handleOrderProcessed = () => {
    setEditingOrderId(null); 
    // After creating or updating, we can decide where to navigate.
    // Navigating back to the orders list seems sensible.
    setActiveView('my-orders');
  }

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <TSOOverview setActiveView={setActiveView} />;
      case 'new-order':
        // Pass the order ID to edit and a callback for when processing is done
        return <NewOrderView orderIdToEdit={editingOrderId} onOrderProcessed={handleOrderProcessed} />;
      case 'my-sds':
        return <MySDsView />;
      case 'my-orders':
        // Pass the handler to initiate editing
        return <MyOrdersView onEditOrder={handleEditOrder} />;
      case 'my-assignments':
        return <MyAssignmentsView />;
      case 'performance':
        return <TSOOverview setActiveView={setActiveView} />;
      default:
        return <TSOOverview setActiveView={setActiveView} />; 
    }
  };

  return (
    <div className="space-y-6">
      {renderActiveView()}
    </div>
  );
}
