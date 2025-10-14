
import * as React from 'react';

import {cn} from '@/lib/utils';
import { toTitleCase } from '@/lib/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, onChange, ...props }, ref) => {
    const handleInputChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (onChange) {
        event.target.value = toTitleCase(event.target.value);
        onChange(event);
      }
    };
    return (
      <textarea
        className={cn(
          'flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
          'capitalize',
          className
        )}
        ref={ref}
        onChange={handleInputChange}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'Textarea';

export {Textarea};
