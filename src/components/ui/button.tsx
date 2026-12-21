import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cherry focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-cherry text-white hover:bg-cherry-dark hover:-translate-y-0.5 shadow-lg shadow-cherry/25",
        outline:
          "border-2 border-ink bg-transparent text-ink hover:bg-ink hover:text-white hover:-translate-y-0.5",
        outlineLight:
          "border-2 border-butter bg-transparent text-butter hover:bg-butter hover:text-ink hover:-translate-y-0.5",
        butter:
          "bg-butter text-ink border-2 border-ink hover:bg-butter-deep hover:-translate-y-0.5",
        ghost: "hover:bg-butter/40 text-ink",
      },
      size: {
        default: "h-11 px-6 py-2.5",
        sm: "h-9 px-4 text-xs",
        lg: "h-13 px-8 py-3.5 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
