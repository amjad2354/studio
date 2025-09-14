import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from '@/components/auth/AuthProvider';

export const metadata: Metadata = {
  title: 'KM Company Pvt Ltd-Rwp/ISB-Sole',
  description: 'Manage your stock and sales effortlessly with KM-Company.',
  icons: {
    shortcut: '/icon.svg',
  },
  manifest: '/manifest.webmanifest',
  themeColor: '#6d9eeb', // Moved theme-color here
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-body antialiased">
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
