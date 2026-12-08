import { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, LinkProps } from "react-router";
import Spinner from "@shared/ui/feedback/Spinner";

// "dangerSoft": brisanje/odbijanje koje nije glavna radnja (svetla pozadina, crveno-narandžast tekst)
type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dangerSoft" | "orange";
type ButtonSize = "xs" | "sm" | "md";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children?: ReactNode;
  size?: ButtonSize;
  variant?: ButtonVariant;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  loading?: boolean;
}

const sizeClasses: Record<ButtonSize, string> = {
  xs: "h-8 px-2.5 text-xs gap-1.5",
  sm: "h-9 px-3.5 text-sm gap-2",
  md: "h-11 px-5 text-sm gap-2",
};

// Sva dugmad su obojena (lakše ih uočavaju stariji korisnici), u paleti koju razlikuju i daltonisti
// (Okabe-Ito): glavna radnja zelena (boja doma), sporedne plave, brisanje crveno-narandžasto.
// Boja nikad nije jedini znak: uz nju su tekst i ikonica.
const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-brand-600 text-white shadow-theme-xs hover:bg-brand-700 focus-visible:ring-brand-500/30",
  secondary: "bg-[#0072B2] text-white shadow-theme-xs hover:bg-[#005F94] focus-visible:ring-[#0072B2]/30",
  outline:
    "bg-[#0072B2]/10 text-[#005A8C] ring-1 ring-inset ring-[#0072B2]/45 hover:bg-[#0072B2]/20 focus-visible:ring-[#0072B2]/40 dark:bg-[#0072B2]/20 dark:text-[#8CCBF2] dark:ring-[#56B4E9]/50 dark:hover:bg-[#0072B2]/30",
  ghost:
    "bg-[#56B4E9]/15 text-[#1F6F9E] hover:bg-[#56B4E9]/30 focus-visible:ring-[#56B4E9]/40 dark:bg-[#56B4E9]/15 dark:text-[#8ACDF2] dark:hover:bg-[#56B4E9]/25",
  danger: "bg-[#C05500] text-white shadow-theme-xs hover:bg-[#A34700] focus-visible:ring-[#D55E00]/30",
  // Narandžasto (Okabe-Ito), za posebne radnje koje treba da se izdvoje (npr. vanstandardni period)
  orange: "bg-[#E69F00] text-gray-900 shadow-theme-xs hover:bg-[#CC8C00] focus-visible:ring-[#E69F00]/40",
  dangerSoft:
    "bg-[#D55E00]/10 text-[#A34700] ring-1 ring-inset ring-[#D55E00]/40 hover:bg-[#D55E00]/20 focus-visible:ring-[#D55E00]/30 dark:bg-[#D55E00]/20 dark:text-[#FF9A5C] dark:ring-[#D55E00]/50",
};

export const buttonClasses = (variant: ButtonVariant = "primary", size: ButtonSize = "md", className = "") =>
  `inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-semibold transition focus:outline-hidden focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses[size]} ${variantClasses[variant]} ${className}`;

const Button: React.FC<ButtonProps> = ({
  children,
  size = "md",
  variant = "primary",
  startIcon,
  endIcon,
  loading = false,
  className = "",
  disabled,
  type = "button",
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={buttonClasses(variant, size, className)}
    {...rest}
  >
    {loading ? <Spinner size="sm" /> : startIcon && <span className="flex items-center">{startIcon}</span>}
    {children}
    {endIcon && <span className="flex items-center">{endIcon}</span>}
  </button>
);

// Link koji izgleda kao dugme (navigacija ne sme biti <button> unutar <a>)
export function ButtonLink({
  variant = "primary",
  size = "md",
  startIcon,
  className = "",
  children,
  ...rest
}: LinkProps & { variant?: ButtonVariant; size?: ButtonSize; startIcon?: ReactNode }) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...rest}>
      {startIcon && <span className="flex items-center">{startIcon}</span>}
      {children}
    </Link>
  );
}

export default Button;
