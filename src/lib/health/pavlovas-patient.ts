import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import fs from "fs";
import path from "path";
import { ensureSchema, getDb, getSqlite } from "@/lib/db";
import { markerDefs, markerResults, patients, questionnaire, snpGenotypes, users } from "@/lib/db/schema";
import { patientUploadDir } from "@/lib/health/uploads";
import { PAVLOVAS_PATIENT_ID } from "@/lib/i18n/patient-name";
import {
  normalizeQuestionnaireAnswers,
  type QuestionnaireAnswers,
} from "@/lib/health/questionnaire";

export const PAVLOVAS_ID = PAVLOVAS_PATIENT_ID;
export const PAVLOVAS_USER_ID = "user_patient_pavlovas";
export const PAVLOVAS_EMAIL = "sergejus@lyfora.lt"; // always lowercase for login match

const BLOOD_PATH = path.join(
  process.cwd(),
  "data",
  "parsed",
  "blood_markers_pavlovas.json"
);
const Q_PATH = path.join(
  process.cwd(),
  "data",
  "parsed",
  "general_questionnaire_demo_pavlovas.json"
);
const GENO_PATH = path.join(
  process.cwd(),
  "data",
  "parsed",
  "snp_genotypes_pavlovas.json"
);

const EXTRA_MARKER_DEFS: {
  key: string;
  name: string;
  categories: string[];
  unit?: string;
  lt?: string;
  en?: string;
}[] = [
  {
    key: "ESR",
    name: "Erythrocyte sedimentation rate",
    categories: ["Immune & Inflammation"],
    unit: "mm/h",
    lt: "ENG — eritrocitų nusėdimo greitis, nespecifinis uždegimo žymuo.",
    en: "ESR — erythrocyte sedimentation rate, a nonspecific inflammation marker.",
  },
  {
    key: "RBC",
    name: "Red blood cells",
    categories: ["Immune & Inflammation", "Metabolic Health"],
    unit: "10^12/L",
  },
  {
    key: "HCT",
    name: "Hematocrit",
    categories: ["Immune & Inflammation", "Metabolic Health"],
    unit: "%",
  },
  {
    key: "MCV",
    name: "Mean corpuscular volume",
    categories: ["Immune & Inflammation", "Metabolic Health"],
    unit: "fL",
  },
  {
    key: "MCH",
    name: "Mean corpuscular hemoglobin",
    categories: ["Immune & Inflammation", "Metabolic Health"],
    unit: "pg",
  },
  {
    key: "MCHC",
    name: "Mean corpuscular hemoglobin concentration",
    categories: ["Immune & Inflammation", "Metabolic Health"],
    unit: "g/L",
  },
  {
    key: "RDW_CV",
    name: "RDW-CV",
    categories: ["Immune & Inflammation", "Metabolic Health"],
    unit: "%",
  },
  {
    key: "PLT",
    name: "Platelets",
    categories: ["Immune & Inflammation", "Cardiovascular Health"],
    unit: "10^9/L",
  },
  {
    key: "NEUT_PCT",
    name: "Neutrophils %",
    categories: ["Immune & Inflammation"],
    unit: "%",
  },
  {
    key: "LYMPH_PCT",
    name: "Lymphocytes %",
    categories: ["Immune & Inflammation"],
    unit: "%",
  },
  {
    key: "MONO_PCT",
    name: "Monocytes %",
    categories: ["Immune & Inflammation"],
    unit: "%",
  },
  {
    key: "EOS_PCT",
    name: "Eosinophils %",
    categories: ["Immune & Inflammation"],
    unit: "%",
  },
  {
    key: "BASO_PCT",
    name: "Basophils %",
    categories: ["Immune & Inflammation"],
    unit: "%",
  },
  {
    key: "NEUT_ABS",
    name: "Neutrophils absolute",
    categories: ["Immune & Inflammation"],
    unit: "10^9/L",
  },
  {
    key: "LYMPH_ABS",
    name: "Lymphocytes absolute",
    categories: ["Immune & Inflammation"],
    unit: "10^9/L",
  },
  {
    key: "MONO_ABS",
    name: "Monocytes absolute",
    categories: ["Immune & Inflammation"],
    unit: "10^9/L",
  },
  {
    key: "EOS_ABS",
    name: "Eosinophils absolute",
    categories: ["Immune & Inflammation"],
    unit: "10^9/L",
  },
  {
    key: "BASO_ABS",
    name: "Basophils absolute",
    categories: ["Immune & Inflammation"],
    unit: "10^9/L",
  },
];

function readJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function ensureMarkerDefs() {
  const db = getDb();
  const existing = new Set(db.select().from(markerDefs).all().map((d) => d.key));
  for (const m of EXTRA_MARKER_DEFS) {
    if (existing.has(m.key)) continue;
    db.insert(markerDefs)
      .values({
        key: m.key,
        name: m.name,
        categoriesJson: JSON.stringify(m.categories),
        descriptionLt:
          m.lt ?? `${m.name} — laboratorinis sveikatos žymuo.`,
        descriptionEn: m.en ?? `${m.name} — a laboratory health marker.`,
        unit: m.unit ?? null,
      })
      .run();
  }
}

function seedBloodMarkers() {
  const blood = readJson<{
    markers: {
      markerKey: string;
      value: number;
      unit: string;
      refLow: number | null;
      refHigh: number | null;
      flag: string | null;
      date: string;
      source: string;
    }[];
  }>(BLOOD_PATH);
  if (!blood) return;

  const db = getDb();
  const existing = db
    .select()
    .from(markerResults)
    .where(eq(markerResults.patientId, PAVLOVAS_ID))
    .all();
  if (existing.length > 0) return;

  for (const m of blood.markers) {
    db.insert(markerResults)
      .values({
        patientId: PAVLOVAS_ID,
        markerKey: m.markerKey,
        value: m.value,
        unit: m.unit,
        refLow: m.refLow,
        refHigh: m.refHigh,
        flag: m.flag,
        observedAt: m.date,
        source: m.source,
      })
      .run();
  }
}

function seedQuestionnaire() {
  const db = getDb();
  const hit = db
    .select()
    .from(questionnaire)
    .where(eq(questionnaire.patientId, PAVLOVAS_ID))
    .all()
    .find((r) => r.key === "health_questionnaire_v1");
  if (hit) return;

  const raw = readJson<QuestionnaireAnswers>(Q_PATH);
  if (!raw) return;
  const answers = normalizeQuestionnaireAnswers({
    updatedAt: raw.updatedAt || new Date().toISOString(),
    values: raw.values || {},
    conditionDetails: raw.conditionDetails || {},
    familyMembers: raw.familyMembers || [],
    cancer: raw.cancer || { types: [], treatment: [] },
  });
  db.insert(questionnaire)
    .values({
      patientId: PAVLOVAS_ID,
      key: "health_questionnaire_v1",
      value: JSON.stringify(answers),
    })
    .run();
}

function seedGenotypes() {
  const geno = readJson<{
    genotypes: { snpId: string; allele1: string; allele2: string }[];
    source?: string;
  }>(GENO_PATH);
  if (!geno || !geno.genotypes.length) return;

  const db = getDb();
  const existing = db
    .select()
    .from(snpGenotypes)
    .where(eq(snpGenotypes.patientId, PAVLOVAS_ID))
    .all();
  // Refresh when a new DNA import has more matched SNPs than the DB.
  if (existing.length >= geno.genotypes.length) return;
  if (existing.length > 0) {
    getSqlite()
      .prepare(`DELETE FROM snp_genotypes WHERE patient_id = ?`)
      .run(PAVLOVAS_ID);
  }

  for (const g of geno.genotypes) {
    db.insert(snpGenotypes)
      .values({
        patientId: PAVLOVAS_ID,
        snpId: g.snpId,
        allele1: g.allele1,
        allele2: g.allele2,
        source: geno.source || "myheritage_microarray",
      })
      .run();
  }
}

function seedLabUpload() {
  const sqlite = getSqlite();
  const insert = sqlite.prepare(`
    INSERT OR IGNORE INTO patient_uploads
      (id, patient_id, category, original_name, stored_name, mime_type, size_bytes, note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const dir = patientUploadDir(PAVLOVAS_ID);
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join(
    process.cwd(),
    "data",
    "lyfora-source",
    "labs",
    "pavlovas",
    "laboratoriniu_tyrimu_rezultatai.pdf"
  );
  if (!fs.existsSync(src)) return;
  const bytes = fs.readFileSync(src);
  const storedName = "laboratoriniu_tyrimu_rezultatai.pdf";
  const dest = path.join(dir, storedName);
  fs.writeFileSync(dest, bytes);
  // Drop legacy seeded filename if present, then upsert the real lab PDF.
  sqlite
    .prepare(
      `DELETE FROM patient_uploads WHERE patient_id = ? AND (
         id = 'pavlovas-lab-pdf' OR stored_name LIKE '%laboratoriniu_tyrimu_rezultatai.pdf'
       )`
    )
    .run(PAVLOVAS_ID);
  insert.run(
    "pavlovas-lab-pdf",
    PAVLOVAS_ID,
    "labs",
    "laboratoriniu_tyrimu_rezultatai.pdf",
    storedName,
    "application/pdf",
    bytes.length,
    "Karoliniškių poliklinika · 2026-12-01",
    new Date().toISOString()
  );
}

/** Ensure Sergejus Pavlovas patient + real labs exist (idempotent). */
export function ensurePavlovasPatient() {
  ensureSchema();
  ensureMarkerDefs();
  const db = getDb();
  const existing = db
    .select()
    .from(patients)
    .where(eq(patients.id, PAVLOVAS_ID))
    .get();

  if (!existing) {
    const seedPassword =
      process.env.DEMO_PASSWORD?.trim() ||
      `locked-${randomUUID()}`;
    const hash = bcrypt.hashSync(seedPassword, 10);
    const now = new Date().toISOString();
    const userExists = db
      .select()
      .from(users)
      .where(eq(users.id, PAVLOVAS_USER_ID))
      .get();
    if (!userExists) {
      db.insert(users)
        .values({
          id: PAVLOVAS_USER_ID,
          email: PAVLOVAS_EMAIL,
          passwordHash: hash,
          role: "patient",
          displayName: "Sergejus Pavlovas",
          locale: "lt",
          createdAt: now,
        })
        .run();
    }
    db.insert(patients)
      .values({
        id: PAVLOVAS_ID,
        userId: PAVLOVAS_USER_ID,
        fullName: "Sergejus Pavlovas",
        sex: "male",
        dob: "1985-09-05",
        nationalId: "38509050593",
        hasNgsVcf: false,
        hasSnpArray: true,
        notes:
          "Realūs duomenys: MyHeritage SNP + Karoliniškių poliklinikos kraujo tyrimai (2026-12-01). Be sintetinės ligos istorijos / vizitų.",
      })
      .run();
  }

  seedBloodMarkers();
  seedQuestionnaire();
  seedGenotypes();
  seedLabUpload();
}

export function pavlovasDisplayName(locale: "lt" | "en") {
  return locale === "en" ? "Sergejus Pavlovas" : "Sergejus Pavlovas";
}
