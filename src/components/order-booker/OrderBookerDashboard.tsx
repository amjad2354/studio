
"use client";
import React, { useState } from 'react';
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
        return <OrderBookerOverview setActiveView={setActiveView} />;
      case 'new-order':
        // Pass the order ID to edit and a callback for when processing is done
        return <NewOrderView orderIdToEdit={editingOrderId} onOrderProcessed={handleOrderProcessed} />;
      case 'my-shops':
        return <MyShopsView />;
      case 'my-orders':
        // Pass the handler to initiate editing
        return <MyOrdersView onEditOrder={handleEditOrder} />;
      case 'my-assignments':
        return <MyAssignmentsView />;
      case 'performance':
        return <OrderBookerOverview setActiveView={setActiveView} />;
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
