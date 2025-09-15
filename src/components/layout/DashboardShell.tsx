
"use client";
import React from 'react';
import AppHeader from './AppHeader';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { LayoutDashboard, Package, ShoppingCart, MapPin, ShoppingBag, FileText, CreditCard, TrendingUp, UserSquare, ArrowLeftRight, Landmark, Route, PlusCircle, BookUser, Building2, UserCheck, HelpCircle, BookOpen } from 'lucide-react'; 
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { ColoredIcon } from '../shared/ColoredIcon';

interface DashboardShellProps {
  children: React.ReactNode;
  activeView: string;
  setActiveView: (view: string) => void;
}

const KaabaIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="M4 14h15.24a1 1 0 0 1 .97.75l.58 2.5a1 1 0 0 1-.97 1.25H4a1 1 0 0 1-1-1v-2.5a1 1 0 0 1 1-1Z"/>
    <path d="M5.24 14 8 2.5a1 1 0 0 1 1-.5h6a1 1 0 0 1 1 .5L18.76 14"/>
    <path d="M12 2v20"/>
  </svg>
);


const adminNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'purple' },
  { id: 'companies', label: 'Companies', icon: Building2, color: 'blue' },
  { id: 'products', label: 'Products', icon: Package, color: 'green' },
  { id: 'delivery-men', label: 'Delivery Men', icon: UserSquare, color: 'teal' },
  { id: 'tsos', label: 'TSOs', icon: UserCheck, color: 'orange' },
  { id: 'sds', label: 'Sub-Distributors', icon: ShoppingCart, color: 'indigo' },
  { id: 'stores', label: 'Stores', icon: Landmark, color: 'red' },
  { id: 'areas', label: 'Areas', icon: MapPin, color: 'cyan' },
  { id: 'assignments', label: 'Daily Assignments', icon: Route, color: 'pink' },
  { id: 'orders', label: 'All Orders', icon: ShoppingBag, color: 'yellow' },
  { id: 'payments', label: 'Payments', icon: CreditCard, color: 'lime' },
  { id: 'sd-ledger', label: 'SD Payments', icon: BookOpen, color: 'blue' },
  { id: 'reports', label: 'Reports', icon: FileText, color: 'blue-gray' },
  { id: 'returns', label: 'Returns', icon: ArrowLeftRight, color: 'purple' },
  { id: 'performance', label: 'Performance', icon: TrendingUp, color: 'green' },
  { id: 'info', label: 'System Info', icon: HelpCircle, color: 'indigo' },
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
        <SidebarHeader className="p-4 flex justify-center">
          <div className="text-center p-2 rounded-lg shadow-neumorphic-out w-full">
            <div className="flex items-center justify-center gap-2 text-foreground group-data-[collapsible=icon]:hidden">
                <KaabaIcon className="w-7 h-7 text-primary" />
                <span className="font-bold text-xl">بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ</span>
            </div>
            <div className="hidden group-data-[collapsible=icon]:flex items-center justify-center">
                 <KaabaIcon className="w-8 h-8 text-primary" />
            </div>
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
