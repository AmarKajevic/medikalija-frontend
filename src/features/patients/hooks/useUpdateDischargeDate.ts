import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateDischargeDate } from "@features/patients/api/updateDischargeDate";

// Otpust menja korisnika, specifikacije i dosije: odluka o prestanku smeštaja (i izjava nakon smrti)
// važe tek posle otpusta, pa se osvežavaju i socijalni podaci — bez osvežavanja stranice.
const AFTER_DISCHARGE = [["patient"], ["patients"], ["patientSpecification"], ["specificationHistory"], ["social"], ["socialMergeData"], ["supplies"]];

export const useUpdateDischargeDate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateDischargeDate,
    onSuccess: () => Promise.all(AFTER_DISCHARGE.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
};
