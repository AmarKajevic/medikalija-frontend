// Boje za odeljke i velika dugmad koje razlikuju i osobe sa daltonizmom (paleta Okabe-Ito:
// plava, narandžasta, nebo plava, plavkasto zelena, cinober, ljubičasta). Boja nikad nije jedini
// znak: uz nju uvek idu ikonica i tekst. Klase su pune (statične) da bi ih Tailwind prepoznao.
export type Accent = "blue" | "orange" | "sky" | "green" | "vermillion" | "purple";

export interface AccentClasses {
  /** Naslov / ikonica */
  text: string;
  /** Svetla pozadina (ikonica, neaktivno dugme) */
  soft: string;
  /** Leva ivica odeljka */
  border: string;
  /** Puno (aktivno) dugme */
  solid: string;
  /** Okvir neaktivnog dugmeta */
  ring: string;
  /** Pozadina neaktivnog dugmeta pod mišem */
  hover: string;
}

export const ACCENTS: Record<Accent, AccentClasses> = {
  blue: {
    text: "text-[#005A8C] dark:text-[#5CB8F0]",
    soft: "bg-[#0072B2]/10 dark:bg-[#0072B2]/20",
    border: "border-l-[#0072B2]",
    solid: "bg-[#0072B2] text-white hover:bg-[#005F94]",
    ring: "ring-[#0072B2]/40",
    hover: "hover:bg-[#0072B2]/10",
  },
  orange: {
    text: "text-[#8A5A00] dark:text-[#F2B53A]",
    soft: "bg-[#E69F00]/12 dark:bg-[#E69F00]/20",
    border: "border-l-[#E69F00]",
    solid: "bg-[#B97F00] text-white hover:bg-[#9E6C00]",
    ring: "ring-[#E69F00]/50",
    hover: "hover:bg-[#E69F00]/10",
  },
  sky: {
    text: "text-[#1F6F9E] dark:text-[#8ACDF2]",
    soft: "bg-[#56B4E9]/15 dark:bg-[#56B4E9]/20",
    border: "border-l-[#56B4E9]",
    solid: "bg-[#2B8CC4] text-white hover:bg-[#2377A8]",
    ring: "ring-[#56B4E9]/50",
    hover: "hover:bg-[#56B4E9]/10",
  },
  green: {
    text: "text-[#00684D] dark:text-[#4CCBA6]",
    soft: "bg-[#009E73]/10 dark:bg-[#009E73]/20",
    border: "border-l-[#009E73]",
    solid: "bg-[#008060] text-white hover:bg-[#006B50]",
    ring: "ring-[#009E73]/40",
    hover: "hover:bg-[#009E73]/10",
  },
  vermillion: {
    text: "text-[#A34700] dark:text-[#FF8F4D]",
    soft: "bg-[#D55E00]/10 dark:bg-[#D55E00]/20",
    border: "border-l-[#D55E00]",
    solid: "bg-[#C05500] text-white hover:bg-[#A34700]",
    ring: "ring-[#D55E00]/40",
    hover: "hover:bg-[#D55E00]/10",
  },
  purple: {
    text: "text-[#8E3D6B] dark:text-[#E8A3C9]",
    soft: "bg-[#CC79A7]/15 dark:bg-[#CC79A7]/20",
    border: "border-l-[#CC79A7]",
    solid: "bg-[#A8557F] text-white hover:bg-[#8E3D6B]",
    ring: "ring-[#CC79A7]/50",
    hover: "hover:bg-[#CC79A7]/10",
  },
};
