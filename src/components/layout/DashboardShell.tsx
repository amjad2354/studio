
"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarInset } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, Users, MapPin, ShoppingBag, FileText, CreditCard, TrendingUp, UserSquare, ArrowLeftRight, Landmark, Route, PlusCircle, BookUser, HelpCircle } from 'lucide-react'; 
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string) => void;
}

const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'salesmen', label: 'Salesmen', icon: UserSquare },
  { id: 'bookers', label: 'Order Bookers', icon: BookUser },
  { id: 'shops', label: 'Shops', icon: ShoppingBag },
  { id: 'stores', label: 'Stores', icon: Landmark },
  { id: 'areas', label: 'Areas', icon: MapPin },
  { id: 'assignments', label: 'Daily Assignments', icon: Route },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'returns', label: 'Returns', icon: ArrowLeftRight },
  { id: 'performance', label: 'Performance', icon: TrendingUp },
  { id: 'manual', label: 'Operating Manual', icon: HelpCircle },
];

const orderBookerNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new-order', label: 'New Order', icon: PlusCircle },
  { id: 'my-shops', label: 'My Shops', icon: ShoppingBag },
  { id: 'my-orders', label: 'My Orders', icon: FileText },
  { id: 'my-assignments', label: 'My Assignments', icon: BookUser },
];


export default function DashboardShell({ children, activeView, setActiveView }: DashboardShellProps) {
  const { currentUser } = useAuth();

  const navItems = currentUser?.role === 'admin' ? adminNavItems : orderBookerNavItems;

  return (
    <SidebarProvider defaultOpen={true}>
      <Sidebar>
        <SidebarHeader className="p-4 flex items-center justify-between">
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
