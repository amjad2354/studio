
"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, ShoppingCart, MapPin, ShoppingBag, FileText, CreditCard, TrendingUp, UserSquare, ArrowLeftRight, Landmark, Route, PlusCircle, BookUser, Building2, UserCheck, HelpCircle } from 'lucide-react'; 
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string) => void;
}

const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'delivery-men', label: 'Delivery Men', icon: UserSquare },
  { id: 'tsos', label: 'Order Bookers', icon: UserCheck },
  { id: 'sds', label: 'Sub-Distributors', icon: ShoppingCart },
  { id: 'stores', label: 'Stores', icon: Landmark },
  { id: 'areas', label: 'Areas', icon: MapPin },
  { id: 'assignments', label: 'Daily Assignments', icon: Route },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'returns', label: 'Returns', icon: ArrowLeftRight },
  { id: 'performance', label: 'Performance', icon: TrendingUp },
];

const tsoNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new-order', label: 'New Order', icon: PlusCircle },
  { id: 'my-sds', label: 'Sub-Distributors', icon: ShoppingCart },
  { id: 'my-orders', label: 'My Orders', icon: FileText },
  { id: 'performance', label: 'Performance', icon: TrendingUp },
];


export default function DashboardShell({ children, activeView, setActiveView }: DashboardShellProps) {
  const { currentUser } = useAuth();
  const navItems = currentUser?.role === 'admin' ? adminNavItems : tsoNavItems;

  return (
    <SidebarProvider defaultOpen={true}>
      <Sidebar variant="inset" collapsible="icon">
        <SidebarHeader className="p-4 flex items-center justify-center">
            <div className="bg-background w-10 h-10 rounded-full"/>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="px-2">
            {navItems.map((item) => (
              <SidebarMenuItem key={item.id}>
                <SidebarMenuButton
                  onClick={() => setActiveView(item.id)}
                  isActive={activeView === item.id}
                  tooltip={{ children: item.label, side: 'right' }}
                  className="data-[active=true]:bg-accent data-[active=true]:text-accent-foreground data-[active=true]:shadow-lg data-[active=true]:shadow-accent/30 hover:bg-muted font-semibold"
                >
                  <item.icon className="h-5 w-5" />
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
