
'use client';

import { useEffect } from 'react';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useAuth } from '@/hooks/useAuth';

export function FirebaseErrorListener() {
  const { currentUser } = useAuth();

  useEffect(() => {
    const handleError = (error: FirestorePermissionError) => {
      if (currentUser) {
        // Augment the error with auth information before throwing
        error.request.auth = {
          uid: currentUser.uid,
          token: {
            name: currentUser.displayName,
            email: currentUser.email,
            // Add other relevant token fields if available
          } as any,
        };
      }
      
      // Throwing the error will trigger Next.js's development error overlay
      // with the rich, contextual information.
      throw error;
    };

    errorEmitter.on('permission-error', handleError);

    return () => {
      errorEmitter.off('permission-error', handleError);
    };
  }, [currentUser]);

  // This component does not render anything
  return null;
}
