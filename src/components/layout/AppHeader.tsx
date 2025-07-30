
"use client";
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/hooks/useAuth';
import { LogOut, UserCircle, SidebarOpen } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebar } from '@/components/ui/sidebar';
import { format } from 'date-fns';

const DatabaseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="5" rx="9" ry="3" stroke="hsl(var(--primary))"></ellipse>
        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" stroke="hsl(var(--accent))"></path>
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" stroke="hsl(var(--accent))"></path>
    </svg>
);

const DateTimeDisplay = () => {
    const [dateTime, setDateTime] = useState(new Date());

    useEffect(() => {
        const timer = setInterval(() => setDateTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    return (
        <div className="flex items-center gap-2">
            <div className="bg-card px-3 py-1.5 rounded-lg shadow-neumorphic-out text-sm font-semibold text-primary">
                {format(dateTime, 'eeee, dd LLLL, yyyy')}
            </div>
            <div className="bg-card px-3 py-1.5 rounded-lg shadow-neumorphic-out text-sm font-semibold text-destructive">
                {format(dateTime, 'hh:mm:ss a')}
            </div>
        </div>
    );
};


export default function AppHeader() {
  const { currentUser, signOut } = useAuth();
  const { toggleSidebar, isMobile } = useSidebar();

  const getInitials = (name?: string | null) => {
    if (!name) return 'KM';
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between px-4 sm:px-6">
      <div className="flex items-center gap-4">
        {isMobile && (
          <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Toggle sidebar">
            <SidebarOpen />
          </Button>
        )}
        <div className="flex items-center gap-3">
          {!isMobile && <DatabaseIcon />}
          <h1 className="text-xl font-bold text-foreground">KM Company Private Limited (Registered)</h1>
        </div>
      </div>
      <div className="flex items-center gap-4">
        {!isMobile && <DateTimeDisplay />}
        {currentUser && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Avatar className="h-10 w-10 cursor-pointer border-2 border-card shadow-sm">
                  <AvatarImage src={currentUser.photoURL || ''} alt={currentUser.displayName || 'User'} />
                  <AvatarFallback className="font-bold">{getInitials(currentUser.displayName)}</AvatarFallback>
                </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end" forceMount>
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">{currentUser.displayName || 'User'}</p>
                  <p className="text-xs leading-none text-muted-foreground">
                    {currentUser.email}
                  </p>
                  <p className="text-xs leading-none text-muted-foreground capitalize pt-1">
                    Role: {currentUser.role}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut}>
                <LogOut className="mr-2 h-4 w-4" />
                <span>Log out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
