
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
        amber: "data-[state=active]:bg-[#ecca9a] data-[state=active]:text-white",
        teal: "data-[state=active]:bg-[#219ebc] data-[state=active]:text-white",
        orange: "data-[state=active]:bg-[#fdba74] data-[state=active]:text-white",
        pink: "data-[state=active]:bg-[#f8bbd0] data-[state=active]:text-black",
        rose: "data-[state=active]:bg-[#ff80ab] data-[state=active]:text-white",
        lightPink: "data-[state=active]:bg-[#ffadad] data-[state=active]:text-black",
        palePink: "data-[state=active]:bg-[#efcada] data-[state=active]:text-black",
        lavender: "data-[state=active]:bg-[#e1bee7] data-[state=active]:text-black",
        khaki: "data-[state=active]:bg-[#cdca9f] data-[state=active]:text-black",
        darkGreen: "data-[state=active]:bg-[#00796b] data-[state=active]:text-white",
        magenta: "data-[state=active]:bg-[#ff0090] data-[state=active]:text-white",
        royalBlue: "data-[state=active]:bg-[#0f52ba] data-[state=active]:text-white",
        cyan: "data-[state=active]:bg-[#00e5ff] data-[state=active]:text-black",
        mint: "data-[state=active]:bg-[#e5f4d5] data-[state=active]:text-black",
        purple: "data-[state=active]:bg-[#bc13fe] data-[state=active]:text-white",
        hotPink: "data-[state=active]:bg-[#cf2d71] data-[state=active]:text-white",
        gold: "data-[state=active]:bg-[#ffaa33] data-[state=active]:text-black",
        brown: "data-[state=active]:bg-[#5e2912] data-[state=active]:text-white",
        mauve: "data-[state=active]:bg-[#985672] data-[state=active]:text-white",
        lime: "data-[state=active]:bg-[#a7c74f] data-[state=active]:text-black",
        lightGreen: "data-[state=active]:bg-[#bcecac] data-[state=active]:text-black",
        darkOrange: "data-[state=active]:bg-[#ff9500] data-[state=active]:text-black",
        olive: "data-[state=active]:bg-[#dddd9b] data-[state=active]:text-black",
        emerald: "data-[state=active]:bg-[#06d6a0] data-[state=active]:text-black",
        lightHotPink: "data-[state=active]:bg-[#ffb6c1] data-[state=active]:text-black",
        brightOrange: "data-[state=active]:bg-[#ff9900] data-[state=active]:text-black",
        grey: "data-[state=active]:bg-[#b1b1b1] data-[state=active]:text-black",
        darkKhaki: "data-[state=active]:bg-[#c4b49c] data-[state=active]:text-black",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const colorCycle: (keyof typeof tabsTriggerVariants.variants.variant)[] = [
  "amber", "teal", "orange", "pink", "rose", "lightPink", "palePink", "lavender", 
  "khaki", "darkGreen", "magenta", "royalBlue", "cyan", "mint", "purple", 
  "hotPink", "gold", "brown", "mauve", "lime", "lightGreen", "darkOrange", 
  "olive", "emerald", "lightHotPink", "brightOrange", "grey", "darkKhaki"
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

