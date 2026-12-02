import type { Locale } from "./dictionary";

export const PETRAITIS_PATIENT_ID = "patient_petraitis";
export const PAVLOVAS_PATIENT_ID = "patient_pavlovas";

/** Patient display names. Demo accounts stay anonymized; Pavlovas is a real profile. */
export function patientDisplayName(
  sex: "male" | "female" | string,
  locale: Locale,
  patientId?: string | null
): string {
  if (patientId === PAVLOVAS_PATIENT_ID) {
    return "Sergejus Pavlovas";
  }
  if (patientId === PETRAITIS_PATIENT_ID) {
    return locale === "en" ? "Peter Peters" : "Petras Petraitis";
  }
  if (sex === "female") {
    return locale === "en" ? "Jane Smith" : "Rasa Rasaitė";
  }
  return locale === "en" ? "John Doe" : "Jonas Jonaitis";
}
