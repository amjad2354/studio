
"use client";
import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/hooks/useAuth';
import { AppLoading } from '@/components/shared/AppLoading';
import type { UserProfile } from '@/types';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

const LoginPage = dynamic(() => import('@/components/auth/LoginPage'));
const AdminDashboard = dynamic(() => import('@/components/admin/AdminDashboard'), { loading: () => <AppLoading /> });
const TSODashboard = dynamic(() => import('@/components/tso/TSODashboard'), { loading: () => <AppLoading /> });
const WMDashboard = dynamic(() => import('@/components/wm/WMDashboard'), { loading: () => <AppLoading /> });
const DashboardShell = dynamic(() => import('@/components/layout/DashboardShell'));
const NewOrderView = dynamic(() => import('@/components/new-order/NewOrderView'), { loading: () => <AppLoading /> });

export default function HomePage() {
  const { currentUser, loading } = useAuth();
  const [activeView, setActiveView] = useState('dashboard');
  const [adminEditingOrderId, setAdminEditingOrderId] = useState<string | null>(null);
  const [impersonatedUser, setImpersonatedUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (currentUser) {
      setActiveView('dashboard');
      setImpersonatedUser(null);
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

  const handleImpersonate = (user: UserProfile) => {
    setImpersonatedUser(user);
    setActiveView('dashboard'); // Reset view when switching
  };
  
  const handleStopImpersonating = () => {
    setImpersonatedUser(null);
    setActiveView('user-accounts'); // Go back to user list
  };


  if (loading) {
    return <AppLoading />;
  }

  if (!currentUser) {
    return <LoginPage />;
  }
  
  const effectiveUser = impersonatedUser || currentUser;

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
      {impersonatedUser && (
        <div className="mb-4">
          <Button onClick={handleStopImpersonating} variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Return to Admin Dashboard
          </Button>
        </div>
      )}

      {effectiveUser.role === 'admin' && <AdminDashboard activeView={activeView} setActiveView={(view, data) => {
          if (data?.impersonateUser) {
              handleImpersonate(data.impersonateUser);
          } else {
              setActiveView(view, data as any);
          }
      }} onEditOrder={handleAdminEditOrder} />}
      
      {effectiveUser.role === 'tso' && <TSODashboard activeView={activeView} setActiveView={setActiveView} />}
      
      {effectiveUser.role === 'wm' && <WMDashboard activeView={activeView} setActiveView={setActiveView} />}

      {effectiveUser.role === null && (
         <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            <h2 className="text-2xl font-semibold mb-4">Role Not Assigned</h2>
            <p className="text-muted-foreground">Your user account does not have a role assigned. Please contact support.</p>
         </div>
      )}
    </DashboardShell>
  );
}
