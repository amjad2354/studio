
import React from 'react';
import Image from 'next/image';

export const AppLogo = ({ className }: { className?: string }) => (
    <div className={className}>
        <Image
            src="https://firebasestorage.googleapis.com/v0/b/km-company-00786.firebasestorage.app/o/logo.png?alt=media&token=a5c5bbaa-a36b-41e2-8d95-f8cfaf62c594"
            alt="KM Company Logo"
            width={128}
            height={128}
            className="rounded-full"
            unoptimized
        />
    </div>
);
