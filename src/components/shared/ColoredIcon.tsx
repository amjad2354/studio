"use client";
import React from 'react';
import { type LucideIcon } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const iconContainerVariants = cva(
  'flex items-center justify-center rounded-lg',
  {
    variants: {
      color: {
        blue: 'bg-blue-100 text-blue-600',
        green: 'bg-green-100 text-green-600',
        teal: 'bg-teal-100 text-teal-600',
        orange: 'bg-orange-100 text-orange-600',
        indigo: 'bg-indigo-100 text-indigo-600',
        red: 'bg-red-100 text-red-600',
        cyan: 'bg-cyan-100 text-cyan-600',
        pink: 'bg-pink-100 text-pink-600',
        yellow: 'bg-yellow-100 text-yellow-600',
        lime: 'bg-lime-100 text-lime-600',
        'blue-gray': 'bg-slate-100 text-slate-600',
        purple: 'bg-purple-100 text-purple-600',
      },
      size: {
        default: 'w-10 h-10',
        lg: 'w-12 h-12',
      },
    },
    defaultVariants: {
      color: 'blue',
      size: 'default',
    },
  }
);

const iconVariants = cva(
    '',
    {
        variants: {
            size: {
                default: 'w-5 h-5',
                lg: 'w-6 h-6'
            }
        },
        defaultVariants: {
            size: 'default'
        }
    }
);

interface ColoredIconProps extends VariantProps<typeof iconContainerVariants> {
  icon: LucideIcon;
  className?: string;
}

export function ColoredIcon({ icon: Icon, color, size, className }: ColoredIconProps) {
  return (
    <div className={cn(iconContainerVariants({ color, size }), className)}>
      <Icon className={cn(iconVariants({size}))} />
    </div>
  );
}
