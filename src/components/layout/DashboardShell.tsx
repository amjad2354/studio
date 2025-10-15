

"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, ShoppingCart, MapPin, ShoppingBag, FileText, CreditCard, TrendingUp, UserSquare, ArrowLeftRight, Landmark, Route, PlusCircle, BookUser, Building2, UserCheck, HelpCircle, BookOpen, BarChart, Target, Undo2, Users, Archive, ArrowDownToDot, Users2 } from 'lucide-react'; 
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { ColoredIcon } from '../shared/ColoredIcon';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string, data?: any) => void;
}

const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'bold-purple' },
  { id: 'km-insights', label: 'KM Insights', icon: BarChart, color: 'royal-blue' },
  { id: 'companies', label: 'Companies', icon: Building2, color: 'bright-orange' },
  { id: 'products', label: 'Products', icon: Package, color: 'soft-pink' },
  { id: 'employees', label: 'Employees', icon: Users, color: 'vivid-magenta' },
  { id: 'delivery-men', label: 'Delivery Men', icon: UserSquare, color: 'sky-blue' },
  { id: 'user-accounts', label: 'User Accounts', icon: Users2, color: 'lime-green' },
  { id: 'sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'gentle-peach' },
  { id: 'stores', label: 'Stores', icon: Landmark, color: 'lavender-mist' },
  { id: 'assignments', label: 'Daily Assignments', icon: Route, color: 'deep-teal' },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag, color: 'sunny-yellow' },
  { id: 'payments', label: 'Payments', icon: CreditCard, color: 'mint-cream' },
  { id: 'returns', label: 'Returns', icon: Undo2, color: 'gentle-peach' },
  { id: 'sd-ledger', label: 'SD Payments', icon: BookOpen, color: 'royal-blue' },
  { id: 'reports', label: 'Reports', icon: FileText, color: 'soft-pink' },
  { id: 'sales-summary', label: 'Sales Summary', icon: BarChart, color: 'bright-orange' },
  { id: 'targets', label: 'Targets', icon: Target, color: 'lime-green' },
];

const tsoNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'bold-purple' },
  { id: 'new-order', label: 'New Order', icon: PlusCircle, color: 'lime-green' },
  { id: 'my-sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'bright-orange' },
  { id: 'my-orders', label: 'My Orders', icon: FileText, color: 'sky-blue' },
];

const wmNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'bold-purple' },
  { id: 'total-stock', label: 'Total Stock', icon: Archive, color: 'teal' },
  { id: 'dispatched-stock', label: 'Dispatched Stock', icon: ShoppingCart, color: 'orange' },
  { id: 'received-stock', label: 'Received Stock', icon: ArrowDownToDot, color: 'blue' },
  { id: 'closing-stock', label: 'Closing Stock', icon: Package, color: 'rose' },
  { id: 'cumulative-sales', label: 'Cumulative Sales', icon: TrendingUp, color: 'lime' },
  { id: 'returns', label: 'Returns', icon: Undo2, color: 'gentle-peach' },
];


export default function DashboardShell({ children, activeView, setActiveView }: DashboardShellProps) {
  const { currentUser } = useAuth();
  
  let navItems = [];
  if (currentUser?.role === 'admin') {
    navItems = adminNavItems;
  } else if (currentUser?.role === 'tso') {
    navItems = tsoNavItems;
  } else if (currentUser?.role === 'wm') {
    navItems = wmNavItems;
  }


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
      <div className="flex-1 flex flex-col">
        <AppHeader />
        <main className="flex-1 overflow-auto p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}
