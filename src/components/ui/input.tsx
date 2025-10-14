

import * as React from "react"
import { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { toTitleCase } from "@/lib/utils"

export interface InputProps extends React.ComponentProps<"input"> {
  leftIcon?: LucideIcon
}


const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, leftIcon: LeftIcon, onChange, ...props }, ref) => {
    const hasIcon = LeftIcon != null;
    
    const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      if (onChange) {
        if (type !== 'email' && type !== 'password') {
          event.target.value = toTitleCase(event.target.value);
        }
        onChange(event);
      }
    };

    return (
      <div className="relative flex items-center">
        {hasIcon && (
           <LeftIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        )}
        <input
          type={type}
          className={cn(
            "flex h-10 w-full rounded-lg border-none bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
            "shadow-neumorphic-in",
            type !== 'email' && 'capitalize',
            hasIcon && "pl-9",
            className
          )}
          ref={ref}
          onChange={handleInputChange}
          {...props}
        />
      </div>
    )
  }
)
Input.displayName = "Input"

export { Input }
