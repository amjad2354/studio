
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from '@/components/auth/AuthProvider';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

export const metadata: Metadata = {
  title: 'KM Company Pvt Ltd Islamabad',
  description: 'Manage your stock and sales effortlessly with KM-Company.',
  icons: {
    shortcut: '/icon.svg',
  },
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#6d9eeb',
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
          <FirebaseErrorListener />
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
