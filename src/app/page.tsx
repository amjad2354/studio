
"use client";
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import LoginPage from '@/components/auth/LoginPage';
import AdminDashboard from '@/components/admin/AdminDashboard';
import TSODashboard from '@/components/tso/TSODashboard';
import DashboardShell from '@/components/layout/DashboardShell';
import { Loader2 } from 'lucide-react';
import NewOrderView from '@/components/new-order/NewOrderView';

export default function HomePage() {
  const { currentUser, loading } = useAuth();
  const [activeView, setActiveView] = useState('dashboard');
  const [adminEditingOrderId, setAdminEditingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setActiveView('dashboard');
    }
  }, [currentUser]);

  const handleAdminEditOrder = (orderId: string) => {
    setAdminEditingOrderId(orderId);
    setActiveView('admin-edit-order');
  };

  const handleAdminOrderProcessed = (newOrderId?: string, action?: 'edit' | 'view') => {
    if (action === 'edit' && newOrderId) {
        setAdminEditingOrderId(newOrderId);
        setActiveView('admin-edit-order');
    } else {
        setAdminEditingOrderId(null);
        setActiveView('orders');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4 text-lg font-semibold">Loading KM-Company...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage />;
  }
  
  if (activeView === 'admin-edit-order' && currentUser.role === 'admin') {
    return (
      <DashboardShell activeView={activeView} setActiveView={setActiveView}>
        <NewOrderView 
          orderIdToEdit={adminEditingOrderId} 
          onOrderProcessed={handleAdminOrderProcessed} 
          isAdminEdit={true}
        />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell activeView={activeView} setActiveView={setActiveView}>
      {currentUser.role === 'admin' && <AdminDashboard activeView={activeView} setActiveView={setActiveView} onEditOrder={handleAdminEditOrder} />}
      
      {currentUser.role === 'tso' && <TSODashboard activeView={activeView} setActiveView={setActiveView} />}

      {currentUser.role === null && (
         <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            <h2 className="text-2xl font-semibold mb-4">Role Not Assigned</h2>
            <p className="text-muted-foreground">Your user account does not have a role assigned. Please contact support.</p>
         </div>
      )}
    </DashboardShell>
  );
}
