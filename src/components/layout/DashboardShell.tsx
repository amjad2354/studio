
"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, ShoppingCart, MapPin, ShoppingBag, FileText, CreditCard, TrendingUp, UserSquare, ArrowLeftRight, Landmark, Route, PlusCircle, BookUser, Building2, UserCheck, HelpCircle, BookOpen, BarChart, Target, Undo2, Users, Globe, Locate, Milestone } from 'lucide-react'; 
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { ColoredIcon } from '../shared/ColoredIcon';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string, data?: any) => void;
}

const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'purple' },
  { id: 'km-insights', label: 'KM Insights', icon: BarChart, color: 'blue' },
  { id: 'companies', label: 'Companies', icon: Building2, color: 'blue' },
  { id: 'products', label: 'Products', icon: Package, color: 'green' },
  { id: 'employees', label: 'Employees', icon: Users, color: 'pink' },
  { id: 'delivery-men', label: 'Delivery Men', icon: UserSquare, color: 'teal' },
  { id: 'tsos', label: 'TSOs', icon: UserCheck, color: 'orange' },
  { id: 'sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'indigo' },
  { id: 'stores', label: 'Stores', icon: Landmark, color: 'red' },
  { id: 'regions', label: 'Regions', icon: Globe, color: 'cyan' },
  { id: 'zones', label: 'Zones', icon: Locate, color: 'pink' },
  { id: 'areas', label: 'Areas', icon: MapPin, color: 'yellow' },
  { id: 'territories', label: 'Territories', icon: Milestone, color: 'lime' },
  { id: 'assignments', label: 'Daily Assignments', icon: Route, color: 'blue' },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag, color: 'green' },
  { id: 'payments', label: 'Payments', icon: CreditCard, color: 'teal' },
  { id: 'returns', label: 'Returns', icon: Undo2, color: 'orange' },
  { id: 'sd-ledger', label: 'SD Payments', icon: BookOpen, color: 'indigo' },
  { id: 'reports', label: 'Reports', icon: FileText, color: 'red' },
  { id: 'sales-summary', label: 'Sales Summary', icon: BarChart, color: 'cyan' },
  { id: 'targets', label: 'Targets', icon: Target, color: 'pink' },
];

const tsoNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'purple' },
  { id: 'new-order', label: 'New Order', icon: PlusCircle, color: 'green' },
  { id: 'my-sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'orange' },
  { id: 'my-orders', label: 'My Orders', icon: FileText, color: 'blue' },
];


export default function DashboardShell({ children, activeView, setActiveView }: DashboardShellProps) {
  const { currentUser } = useAuth();
  const navItems = currentUser?.role === 'admin' ? adminNavItems : tsoNavItems;

  return (
    <SidebarProvider defaultOpen={true}>
      <Sidebar variant="sidebar" collapsible="icon">
        <SidebarHeader className="p-4 flex justify-center">
          <div className="text-center p-2 rounded-lg shadow-neumorphic-out w-full">
            <div className="flex items-center justify-center gap-2 text-foreground group-data-[collapsible=icon]:hidden">
                <span className="font-bold text-xl">بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ</span>
            </div>
            <div className="hidden group-data-[collapsible=icon]:flex items-center justify-center">
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="px-2">
            {navItems.map((item) => (
              <SidebarMenuItem key={item.id}>
                <SidebarMenuButton
                  onClick={() => setActiveView(item.id)}
                  isActive={activeView === item.id || activeView.startsWith(item.id + '-')}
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
