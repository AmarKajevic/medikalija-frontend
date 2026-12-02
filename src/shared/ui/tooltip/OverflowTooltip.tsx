import { ElementType, ReactNode } from "react";
import { useOverflowTooltip } from "./useOverflowTooltip";

interface Props {
  /** Pun tekst (prikazuje se i u oblačiću kad je skraćen) */
  text: string;
  /** Broj redova pre skraćivanja: 1 = jedan red sa "…", 2+ = više redova pa "…" */
  lines?: 1 | 2 | 3;
  className?: string;
  as?: ElementType;
  children?: ReactNode;
}

/** Tekst koji se skraćuje na `lines` redova; pun naziv u oblačiću samo kad je skraćen. */
export default function OverflowText({ text, lines = 1, className = "", as: Tag = "span", children }: Props) {
  const { ref, handlers, tooltip } = useOverflowTooltip<HTMLElement>(text);
  const clamp = lines === 1 ? "truncate" : lines === 2 ? "line-clamp-2 break-words" : "line-clamp-3 break-words";
  return (
    <>
      <Tag ref={ref} className={`${clamp} ${className}`} {...handlers}>
        {children ?? text}
      </Tag>
      {tooltip}
    </>
  );
}
