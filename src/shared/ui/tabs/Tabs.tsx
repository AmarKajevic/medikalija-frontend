import { ReactNode } from "react";

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  count?: number;
  /** Dodatak posle naziva (npr. datumi perioda kao oznaka) */
  suffix?: ReactNode;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** "underline" za navigaciju kroz sekcije, "pills" za kompaktan izbor jednakih širina. Obe su trake
   *  obojenih dugmadi: izabrana kartica zelena, ostale plave (uočljivo starijima, razlikuju i daltonisti). */
  variant?: "underline" | "pills";
  /** Horizontalni skrol kad tabovi ne staju u red (podrazumevano); bez njega se samo prelamaju */
  scrollable?: boolean;
  className?: string;
}

export default function Tabs<T extends string>({ items, value, onChange, variant = "underline", scrollable = true, className = "" }: TabsProps<T>) {
  if (variant === "pills") {
    return (
      <div role="tablist" className={`grid gap-1.5 rounded-xl bg-[#0072B2]/10 p-1.5 dark:bg-[#0072B2]/15 ${className}`} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition ${
                active ? "bg-brand-600 text-white shadow-theme-xs" : "bg-white text-[#005A8C] hover:bg-[#0072B2]/15 dark:bg-gray-900 dark:text-[#8CCBF2] dark:hover:bg-[#0072B2]/25"
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div role="tablist" className={`flex gap-2 ${scrollable ? "overflow-x-auto" : "flex-wrap"} rounded-xl bg-[#0072B2]/10 p-1.5 dark:bg-[#0072B2]/15 ${className}`}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              active ? "bg-brand-600 text-white shadow-theme-xs" : "bg-white text-[#005A8C] hover:bg-[#0072B2]/15 dark:bg-gray-900 dark:text-[#8CCBF2] dark:hover:bg-[#0072B2]/25"
            }`}
          >
            {item.icon}
            {item.label}
            {item.suffix}
            {item.count !== undefined && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-white/25 text-white" : "bg-[#0072B2]/15 text-[#005A8C] dark:text-[#8CCBF2]"}`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
