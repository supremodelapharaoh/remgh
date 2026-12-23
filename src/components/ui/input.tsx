import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn("flex h-11 w-full rounded-xl border border-white/10 bg-[linear-gradient(180deg,rgba(0,0,0,.32),rgba(255,255,255,.025))] px-4 py-2 text-sm text-foreground shadow-[0_2px_7px_rgba(0,0,0,.28)_inset,0_1px_0_rgba(255,255,255,.04)] ring-offset-background transition-[border-color,box-shadow] placeholder:text-muted-foreground/75 hover:border-white/20 focus-visible:border-[#d8b66f]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c59a4c]/25 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground md:text-sm", className)}
    ref={ref}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
