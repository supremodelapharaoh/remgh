import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold tracking-[0.01em] transition-[transform,box-shadow,background,border-color,color] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border border-[#f2d89b]/70 bg-[linear-gradient(180deg,#fff1c9_0%,#e4c27b_20%,#b8893e_54%,#8d642c_100%)] text-[#241a0d] shadow-[0_1px_0_rgba(255,255,255,.55)_inset,0_-2px_0_rgba(76,48,12,.25)_inset,0_5px_0_#63451f,0_9px_18px_rgba(0,0,0,.38)] hover:brightness-110 hover:shadow-[0_1px_0_rgba(255,255,255,.7)_inset,0_-2px_0_rgba(76,48,12,.2)_inset,0_5px_0_#63451f,0_12px_24px_rgba(0,0,0,.48)] active:shadow-[0_1px_0_rgba(255,255,255,.35)_inset,0_1px_0_#63451f,0_3px_8px_rgba(0,0,0,.4)]",
        destructive: "border border-[#ffaaa0]/40 bg-[linear-gradient(180deg,#ff8d80_0%,#d94b43_48%,#922d2b_100%)] text-white shadow-[0_1px_0_rgba(255,255,255,.3)_inset,0_-2px_0_rgba(60,0,0,.22)_inset,0_4px_0_#63201e,0_8px_16px_rgba(0,0,0,.32)] hover:brightness-110 active:shadow-[0_1px_0_#63201e]",
        outline: "border border-[#c7a76b]/55 bg-[linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,.035))] text-[#ead8b3] shadow-[0_1px_0_rgba(255,255,255,.12)_inset,0_4px_12px_rgba(0,0,0,.24)] hover:border-[#e8c77f] hover:bg-[linear-gradient(180deg,rgba(232,199,127,.2),rgba(255,255,255,.04))] hover:text-[#fff0cc] active:shadow-inner",
        secondary: "border border-white/10 bg-[linear-gradient(180deg,#454550_0%,#292933_52%,#202029_100%)] text-[#f0eee9] shadow-[0_1px_0_rgba(255,255,255,.16)_inset,0_-1px_0_rgba(0,0,0,.4)_inset,0_4px_0_#111117,0_8px_15px_rgba(0,0,0,.3)] hover:brightness-125 active:shadow-[0_1px_0_rgba(255,255,255,.1)_inset,0_1px_0_#111117]",
        ghost: "border border-transparent text-foreground/80 hover:border-white/10 hover:bg-white/[0.07] hover:text-[#f4dfb4] active:bg-white/[0.1]",
        link: "h-auto rounded-none border-0 bg-transparent p-0 text-[#e4c27b] shadow-none underline-offset-4 hover:text-[#fff0cc] hover:underline active:translate-y-0",
      },
      size: {
        default: "h-10 px-5",
        sm: "h-9 rounded-lg px-4 text-xs",
        lg: "h-12 rounded-xl px-7 text-base",
        icon: "h-10 w-10 rounded-xl",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
