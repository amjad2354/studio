
"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, ShoppingCart, MapPin, ShoppingBag, FileText, CreditCard, TrendingUp, UserSquare, ArrowLeftRight, Landmark, Route, PlusCircle, BookUser, Building2, UserCheck, HelpCircle } from 'lucide-react'; 
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { ColoredIcon } from '../shared/ColoredIcon';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string) => void;
}

const DatabaseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="hsl(var(--primary))" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
    </svg>
);

const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'purple' },
  { id: 'companies', label: 'Companies', icon: Building2, color: 'blue' },
  { id: 'products', label: 'Products', icon: Package, color: 'green' },
  { id: 'delivery-men', label: 'Delivery Men', icon: UserSquare, color: 'teal' },
  { id: 'tsos', label: 'Order Bookers', icon: UserCheck, color: 'orange' },
  { id: 'sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'indigo' },
  { id: 'stores', label: 'Stores', icon: Landmark, color: 'red' },
  { id: 'areas', label: 'Areas', icon: MapPin, color: 'cyan' },
  { id: 'assignments', label: 'Daily Assignments', icon: Route, color: 'pink' },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag, color: 'yellow' },
  { id: 'payments', label: 'Payments', icon: CreditCard, color: 'lime' },
  { id: 'reports', label: 'Reports', icon: FileText, color: 'blue-gray' },
  { id: 'returns', label: 'Returns', icon: ArrowLeftRight, color: 'purple' },
  { id: 'performance', label: 'Performance', icon: TrendingUp, color: 'green' },
];

const tsoNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'purple' },
  { id: 'new-order', label: 'New Order', icon: PlusCircle, color: 'green' },
  { id: 'my-sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'orange' },
  { id: 'my-orders', label: 'My Orders', icon: FileText, color: 'blue' },
  { id: 'performance', label: 'Performance', icon: TrendingUp, color: 'indigo' },
];


export default function DashboardShell({ children, activeView, setActiveView }: DashboardShellProps) {
  const { currentUser } = useAuth();
  const navItems = currentUser?.role === 'admin' ? adminNavItems : tsoNavItems;

  return (
    <SidebarProvider defaultOpen={true}>
      <Sidebar variant="sidebar" collapsible="icon">
        <SidebarHeader className="p-4 flex items-center justify-center">
            <div className="flex items-center gap-2">
                <DatabaseIcon />
                <span className="font-bold text-lg text-foreground group-data-[collapsible=icon]:hidden">KM Company</span>
            </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="px-2">
            {navItems.map((item) => (
              <SidebarMenuItem key={item.id}>
                <SidebarMenuButton
                  onClick={() => setActiveView(item.id)}
                  isActive={activeView === item.id}
                  tooltip={{ children: item.label, side: 'right' }}
                  className="font-semibold group-data-[collapsible=icon]:justify-center"
                >
                  <ColoredIcon icon={item.icon} color={item.color as any} size="default" className="w-6 h-6 group-data-[collapsible=icon]:w-7 group-data-[collapsible=icon]:h-7" />
                  <span className="tracking-wide">{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>
      <main className="flex-1 flex flex-col">
        <AppHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          {children}
        </div>
      </main>
    </SidebarProvider>
  );
}
