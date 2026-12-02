import {
  PAVLOVAS_PATIENT_ID,
  PETRAITIS_PATIENT_ID,
} from "@/lib/i18n/patient-name";

/** Demo accounts that intentionally ship fabricated clinical stories. */
export function isFabricatedDemoPatient(patientId: string | null | undefined) {
  return (
    patientId === "patient_male" ||
    patientId === "patient_female" ||
    patientId === PETRAITIS_PATIENT_ID
  );
}

/**
 * Real-profile patients: only DNA + provided labs (+ questionnaire the user
 * may edit). No invented visits, prescriptions, consults, vaccines, etc.
 */
export function usesOnlyRealClinicalData(patientId: string | null | undefined) {
  return patientId === PAVLOVAS_PATIENT_ID;
}
