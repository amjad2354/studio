import React from 'react';
import { AppLogo } from './AppLogo';

export const AppLoading = () => {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
        <div className="animate-blink">
            <AppLogo className="h-24 w-24" />
        </div>
        <p className="mt-4 text-lg font-semibold text-foreground tracking-widest">
            Loading KM-Company...
        </p>
    </div>
  );
};
