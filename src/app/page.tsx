
"use client";
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import LoginPage from '@/components/auth/LoginPage';
import AdminDashboard from '@/components/admin/AdminDashboard';
import OrderBookerDashboard from '@/components/distributor/DistributorDashboard';
import DashboardShell from '@/components/layout/DashboardShell';
import { Loader2 } from 'lucide-react';

export default function HomePage() {
  const { currentUser, loading } = useAuth();
  const [activeView, setActiveView] = useState('dashboard'); // Default view for both roles

  useEffect(() => {
    // Reset activeView if user or role changes, or on initial load
    if (currentUser) {
      setActiveView('dashboard');
    }
  }, [currentUser]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4 text-lg font-semibold">Loading StockFlow...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage />;
  }
  
  return (
    <DashboardShell activeView={activeView} setActiveView={setActiveView}>
      {currentUser.role === 'admin' && <AdminDashboard activeView={activeView} setActiveView={setActiveView} />}
      {currentUser.role === 'order booker' && <OrderBookerDashboard activeView={activeView} setActiveView={setActiveView} />}
      {currentUser.role === null && (
         <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            <h2 className="text-2xl font-semibold mb-4">Role Not Assigned</h2>
            <p className="text-muted-foreground">Your user account does not have a role assigned. Please contact support.</p>
         </div>
      )}
    </DashboardShell>
  );
}
