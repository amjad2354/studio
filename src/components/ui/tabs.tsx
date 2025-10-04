
"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-auto items-center justify-center rounded-md bg-muted p-1 text-muted-foreground flex-wrap",
      className
    )}
    {...props}
  />
))
TabsList.displayName = TabsPrimitive.List.displayName

const tabsTriggerVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm",
        blue: "data-[state=active]:bg-blue-500 data-[state=active]:text-white",
        yellow: "data-[state=active]:bg-yellow-400 data-[state=active]:text-black",
        lightGreen: "data-[state=active]:bg-green-300 data-[state=active]:text-black",
        orangeRed: "data-[state=active]:bg-red-500 data-[state=active]:text-white",
        lightBlue: "data-[state=active]:bg-blue-200 data-[state=active]:text-black",
        magenta: "data-[state=active]:bg-pink-500 data-[state=active]:text-white",
        gold: "data-[state=active]:bg-yellow-500 data-[state=active]:text-white",
        hotPink: "data-[state=active]:bg-pink-600 data-[state=active]:text-white",
        purple: "data-[state=active]:bg-purple-600 data-[state=active]:text-white",
        darkGreen: "data-[state=active]:bg-green-700 data-[state=active]:text-white",
        pink: "data-[state=active]:bg-pink-300 data-[state=active]:text-black",
        cyan: "data-[state=active]:bg-cyan-400 data-[state=active]:text-black",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const colorCycle: (keyof typeof tabsTriggerVariants.variants.variant)[] = [
  "blue", "yellow", "lightGreen", "orangeRed", "lightBlue", "magenta", "gold",
  "hotPink", "purple", "darkGreen", "pink", "cyan"
];

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> &
    VariantProps<typeof tabsTriggerVariants> & { index?: number }
>(({ className, index = 0, ...props }, ref) => {
  const variant = colorCycle[index % colorCycle.length];
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(tabsTriggerVariants({ variant }), className)}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
