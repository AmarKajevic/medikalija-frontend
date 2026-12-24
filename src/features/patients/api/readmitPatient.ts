import { api } from "@shared/api/api";

/**
 * Reaktivacija otpuštenog korisnika, jednim klikom. Server odlučuje: ako otpust još nije
 * nastupio, poništava ga; inače je ponovni prijem od danas.
 */
export const readmitPatient = async ({ patientId }: { patientId: string }) =>
  (await api.patch<{ message: string }>(`/api/patient/${patientId}/readmit`, {})).data;
