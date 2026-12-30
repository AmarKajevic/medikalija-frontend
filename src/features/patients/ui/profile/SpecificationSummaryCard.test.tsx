import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../../../test/render";
import type { Specification } from "@features/specification/types/types";
import SpecificationSummaryCard from "./SpecificationSummaryCard";

const active: Specification = {
  _id: "s1",
  patientName: "Milica Jovanović",
  startDate: "2026-12-10T00:00:00Z",
  endDate: "2027-01-08T00:00:00Z",
  totalPrice: 3700,
  items: [
    { _id: "i1", name: "Pantoprazol 40 mg", category: "medicine", amount: 2, price: 1200 },
    { _id: "i2", name: "Grupna fizikalna terapija (vanredna)", category: "physio", amount: 1, price: 1500 },
    { _id: "i3", name: "Pelene", category: "articles", amount: 10, price: 1000 },
  ],
};

const nonStandard: Specification = {
  _id: "n1",
  patientName: "Milica Jovanović",
  startDate: "2026-12-01T00:00:00Z",
  endDate: "2026-12-05T00:00:00Z",
  totalPrice: 800,
  nonStandard: true,
  items: [{ _id: "n-i1", name: "Gaze sterilne", category: "articles", amount: 4, price: 800 }],
};

describe("SpecificationSummaryCard: aktivna specifikacija na profilu", () => {
  it("prikazuje sve stavke aktivne specifikacije po kategorijama", () => {
    renderWithProviders(<SpecificationSummaryCard specification={active} isLoading={false} onOpen={vi.fn()} />);
    expect(screen.getByText("Aktivna specifikacija")).toBeInTheDocument();
    expect(screen.getByText(/Ukupno · 3 stavke/)).toBeInTheDocument();
    const list = screen.getByLabelText("Stavke specifikacije");
    expect(within(list).getByText("Pantoprazol 40 mg")).toBeInTheDocument();
    expect(within(list).getByText("Pelene")).toBeInTheDocument();
    expect(within(list).getByText(/Grupna fizikalna terapija/)).toBeInTheDocument();
    expect(within(list).getByText(/Fizikalna terapija \(1\)/)).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("vanstandardni period ima svoju karticu sa svojim stavkama i dugmetom", async () => {
    const onOpenNonStandard = vi.fn();
    const { user } = renderWithProviders(
      <SpecificationSummaryCard specification={active} nonStandard={nonStandard} isLoading={false} onOpen={vi.fn()} onOpenNonStandard={onOpenNonStandard} />,
    );
    await user.click(screen.getByRole("tab", { name: /Vanstandardna/ }));
    expect(screen.getByText("Vanstandardna specifikacija")).toBeInTheDocument();
    expect(screen.getByText("Gaze sterilne")).toBeInTheDocument();
    expect(screen.queryByText("Pantoprazol 40 mg")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Otvori vanstandardni period/ }));
    expect(onOpenNonStandard).toHaveBeenCalled();
  });

  it("stari vanstandardni period (pre više od 30 dana) se ne prikazuje", () => {
    const old = { ...nonStandard, startDate: "2026-06-01T00:00:00Z", endDate: "2026-06-05T00:00:00Z" };
    renderWithProviders(<SpecificationSummaryCard specification={active} nonStandard={old} isLoading={false} onOpen={vi.fn()} />);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText("Gaze sterilne")).toBeNull();
  });
});
