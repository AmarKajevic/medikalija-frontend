import { useMutation, useQueryClient } from "@tanstack/react-query";
import { readmitPatient } from "@features/patients/api/readmitPatient";
import { notify } from "@shared/lib/notify";

export const useReadmitPatient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: readmitPatient,
    // Menja se prijem, periodi specifikacija i dokumentacija — osvežava se sve o korisniku
    onSuccess: () => queryClient.invalidateQueries(),
  });
};

/** Reaktivacija bez prozora: klik → odmah, uz poruku o ishodu */
export const useReactivate = () => {
  const { mutate, isPending, variables } = useReadmitPatient();
  const reactivate = (patient: { _id: string; name: string; lastName: string }) =>
    mutate(
      { patientId: patient._id },
      {
        onSuccess: (res) => notify.success(`${patient.name} ${patient.lastName}: ${res?.message ?? "korisnik je reaktiviran."}`),
        onError: (err) => notify.error(err, "Reaktivacija nije uspela."),
      }
    );
  return { reactivate, pendingId: isPending ? variables?.patientId : undefined };
};
