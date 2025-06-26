"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, Users, MapPin, ShoppingBag, FileText, Settings, LogOut, ShoppingCart, Landmark, Route, Store as StoreIcon, ArrowLeft, UserSquare, ArrowLeftRight, CreditCard, TrendingUp } from 'lucide-react'; 
import Link from 'next/link'; 
import { Button } from '@/components/ui/button';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string) => void;
}

const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'salesmen', label: 'Salesmen', icon: UserSquare },
  { id: 'shops', label: 'Shops', icon: ShoppingCart },
  { id: 'stores', label: 'Stores', icon: Landmark },
  { id: 'areas', label: 'Areas', icon: MapPin },
  { id: 'assignments', label: 'Daily Assignments', icon: Route },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'returns', label: 'Returns', icon: ArrowLeftRight },
  { id: 'performance', label: 'Performance', icon: TrendingUp },
];

const orderBookerNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'newOrder', label: 'New Order', icon: ShoppingBag },
  { id: 'myShops', label: 'My Shops', icon: ShoppingCart },
  { id: 'addShop', label: 'Add New Shop', icon: StoreIcon },
  { id: 'myOrders', label: 'My Orders', icon: FileText },
];


export default function DashboardShell({ children, activeView, setActiveView }: DashboardShellProps) {
  const { currentUser, signOut } = useAuth();

  const navItems = currentUser?.role === 'admin' ? adminNavItems : orderBookerNavItems;

  return (
    <SidebarProvider defaultOpen={true}>
      <Sidebar>
        <SidebarHeader className="p-4 flex items-center justify-between">
          {/* SidebarTrigger is part of ui/sidebar, but header has its own too */}
          {/* <SidebarTrigger className="md:hidden" /> */}
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            {navItems.map((item) => (
              <SidebarMenuItem key={item.id}>
                <SidebarMenuButton
                  onClick={() => setActiveView(item.id)}
                  isActive={activeView === item.id}
                  tooltip={{ children: item.label, side: 'right' }}
                >
                  <item.icon />
                  <span>{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        {/* Optional SidebarFooter if needed */}
      </Sidebar>
      <SidebarInset className="flex flex-col">
        <AppHeader />
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 bg-background">
          {activeView !== 'dashboard' && (
            <Button
              variant="outline"
              onClick={() => setActiveView('dashboard')}
              className="mb-6 flex items-center"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Button>
          )}
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
