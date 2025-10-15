
'use client';

import { AuthProvider } from '@/components/auth/AuthProvider';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <FirebaseErrorListener />
      {children}
    </AuthProvider>
  );
}
