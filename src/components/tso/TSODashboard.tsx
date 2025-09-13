
"use client";
import React, { useState } from 'react';
import NewOrderView from '../new-order/NewOrderView';
import MySDsView from './MySDsView';
import MyOrdersView from './MyOrdersView';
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
  
  const handleOrderProcessed = (newOrderId?: string, action?: 'edit' | 'view') => {
    if (action === 'edit' && newOrderId) {
        setEditingOrderId(newOrderId);
        setActiveView('new-order');
    } else {
        setEditingOrderId(null); 
        setActiveView('my-orders');
    }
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
