// Pun naziv u oblačiću samo kad je tekst skraćen; mišem i tastaturom; Escape ga sklanja.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import OverflowText from "./OverflowTooltip";

// jsdom ne računa raspored: širina sadržaja i polja se zadaju ručno
const setSize = (el: HTMLElement, scroll: number, client: number) => {
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scroll });
  Object.defineProperty(el, "clientWidth", { configurable: true, value: client });
};
const LONG = "Fiziološki rastvor 0,9% natrijum hlorid 1000 ml, kesa sa dva porta";

afterEach(() => vi.useRealTimers());

describe("OverflowText", () => {
  it("skraćen naziv: pun naziv u oblačiću posle kratkog zadržavanja; Escape ga sklanja", () => {
    vi.useFakeTimers();
    render(<OverflowText text={LONG} />);
    const el = screen.getByText(LONG);
    setSize(el, 400, 200);
    fireEvent.mouseEnter(el);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(400));
    expect(screen.getByRole("tooltip")).toHaveTextContent(LONG);
    expect(el).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("kratak naziv koji staje ceo: bez oblačića", () => {
    vi.useFakeTimers();
    render(<OverflowText text="Andol" />);
    const el = screen.getByText("Andol");
    setSize(el, 40, 200);
    fireEvent.mouseEnter(el);
    act(() => vi.advanceTimersByTime(400));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("radi i na fokus tastaturom, a odlazak mišem pre isteka ga ne prikazuje", () => {
    vi.useFakeTimers();
    render(<OverflowText text={LONG} />);
    const el = screen.getByText(LONG);
    setSize(el, 400, 200);
    fireEvent.mouseEnter(el);
    fireEvent.mouseLeave(el);
    act(() => vi.advanceTimersByTime(400));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.focus(el);
    act(() => vi.advanceTimersByTime(400));
    expect(screen.getByRole("tooltip")).toHaveTextContent(LONG);
  });
});
