import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../../../test/render";
import type { Patient } from "@entities/patient/hooks/usePatient";
import PatientHeader from "./PatientHeader";

const patient = { _id: "p1", name: "Milica", lastName: "Jovanović", dateOfBirth: "1938-04-12T00:00:00Z", admissionDate: "2026-09-25T00:00:00Z" } as Patient;
const noop = vi.fn();

const buttonsOf = (props: { canManage: boolean; canViewSchedule?: boolean; onDischarge?: () => void; onEdit?: () => void }) => {
  renderWithProviders(<PatientHeader patient={patient} onOpenSpecification={noop} {...props} />);
  const group = screen.queryByRole("group", { name: "Podaci korisnika" });
  return group ? [...group.querySelectorAll("a, button")].map((b) => b.textContent) : [];
};

describe("PatientHeader: sva dugmad su vidljiva (bez menija Više)", () => {
  it("socijalni radnik: izmena, raspored i otpust, bez specifikacija", () => {
    expect(buttonsOf({ canManage: false, canViewSchedule: true, onEdit: noop, onDischarge: noop })).toEqual(["Izmeni podatke", "Raspored perioda (20 godina)", "Otpusti pacijenta"]);
    expect(screen.getByRole("link", { name: /Raspored/ })).toHaveAttribute("href", "/patients/p1/schedule");
    expect(screen.queryByRole("button", { name: /Napravi specifikaciju/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Više/ })).toBeNull();
  });

  it("uprava: istorija specifikacija i raspored odmah vidljivi", () => {
    const items = buttonsOf({ canManage: true, onDischarge: noop });
    expect(items).toContain("Istorija specifikacija");
    expect(items).toContain("Raspored perioda (20 godina)");
    expect(screen.getByRole("link", { name: "Istorija specifikacija" })).toHaveAttribute("href", "/patients/p1/specifications");
  });

  it("bez dozvole nema dugmadi za podatke", () => {
    expect(buttonsOf({ canManage: false })).toEqual([]);
  });
});

describe("PatientHeader: specifikacija", () => {
  it("uprava ima posebno dugme za vanstandardni period, pored Napravi specifikaciju", async () => {
    const onOpenSpecification = vi.fn();
    const onOpenNonStandard = vi.fn();
    const { user } = renderWithProviders(<PatientHeader patient={patient} canManage onOpenSpecification={onOpenSpecification} onOpenNonStandard={onOpenNonStandard} />);
    await user.click(screen.getByRole("button", { name: "Vanstandardni period" }));
    expect(onOpenNonStandard).toHaveBeenCalled();
    expect(onOpenSpecification).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Napravi specifikaciju/ }));
    expect(onOpenSpecification).toHaveBeenCalled();
  });

  it("bez uprave nema dugmeta za vanstandardni period", () => {
    renderWithProviders(<PatientHeader patient={patient} canManage={false} onOpenSpecification={noop} onOpenNonStandard={noop} />);
    expect(screen.queryByRole("button", { name: "Vanstandardni period" })).toBeNull();
  });
});

describe("PatientHeader: boja po statusu", () => {
  it("na smeštaju zeleno, otpušten sivo", () => {
    const active = renderWithProviders(<PatientHeader patient={patient} canManage={false} onOpenSpecification={noop} />);
    const box = active.container.querySelector("[data-status]")!;
    expect(box).toHaveAttribute("data-status", "active");
    expect(box.className).toContain("bg-success-50");
    active.unmount();

    const gone = renderWithProviders(<PatientHeader patient={{ ...patient, dischargeDate: "2026-12-01T00:00:00Z" } as Patient} canManage={false} onOpenSpecification={noop} />);
    const grey = gone.container.querySelector("[data-status]")!;
    expect(grey).toHaveAttribute("data-status", "discharged");
    expect(grey.className).toContain("bg-gray-200");
  });
});

describe("PatientHeader: reaktivacija", () => {
  it("otpušten korisnik ima dugme Reaktivacija; na smeštaju ga nema", async () => {
    const onReadmit = vi.fn();
    const active = renderWithProviders(<PatientHeader patient={patient} canManage={false} onOpenSpecification={noop} onReadmit={onReadmit} />);
    expect(screen.queryByRole("button", { name: "Reaktivacija" })).toBeNull();
    active.unmount();

    const { user } = renderWithProviders(<PatientHeader patient={{ ...patient, dischargeDate: "2026-12-01T00:00:00Z" } as Patient} canManage={false} onOpenSpecification={noop} onReadmit={onReadmit} />);
    await user.click(screen.getByRole("button", { name: "Reaktivacija" }));
    expect(onReadmit).toHaveBeenCalled();
  });
});
