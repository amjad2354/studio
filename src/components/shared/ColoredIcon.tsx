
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
        'bright-orange': 'bg-[#ff9900]/20 text-[#ff9900]',
        'soft-pink': 'bg-[#f8bbd0]/40 text-[#f8bbd0]',
        'sky-blue': 'bg-[#00e5ff]/20 text-[#00e5ff]',
        'lime-green': 'bg-[#a7c74f]/20 text-[#a7c74f]',
        'gentle-peach': 'bg-[#ffadad]/20 text-[#ffadad]',
        'lavender-mist': 'bg-[#e1bee7]/40 text-[#e1bee7]',
        'sunny-yellow': 'bg-[#fef9c3]/50 text-[#cdca9f]',
        'deep-teal': 'bg-[#00796b]/20 text-[#00796b]',
        'vivid-magenta': 'bg-[#ff0090]/20 text-[#ff0090]',
        'royal-blue': 'bg-[#0f52ba]/20 text-[#0f52ba]',
        'mint-cream': 'bg-[#e5f4d5]/50 text-[#a7c74f]',
        'bold-purple': 'bg-[#bc13fe]/20 text-[#bc13fe]',
        'maroon': 'bg-[#960018]/20 text-[#960018]',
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
        'hot-pink': 'bg-[#cf2d71]/20 text-[#cf2d71]',
        gold: 'bg-[#ffaa33]/20 text-[#ffaa33]',
        khaki: 'bg-[#cdca9f]/20 text-[#cdca9f]',
      },
      size: {
        default: 'w-8 h-8',
        lg: 'w-10 h-10',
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
                default: 'w-4 h-4',
                lg: 'w-5 h-5'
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
