import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { loadDigitalTwin } from "@/lib/health/load-twin";
import { t } from "@/lib/i18n/dictionary";
import { patientDisplayName } from "@/lib/i18n/patient-name";
import { formatDate } from "@/lib/utils";
import { OverviewPanels } from "@/components/patient/overview-panels";
import { collectFlaggedLabs } from "@/lib/health/marker-colour";
import { goalsFromMetrics } from "@/lib/health/goals-from-metrics";
import type { RiskColour } from "@/lib/health/colours";
import {
  formatVisitWhen,
  upcomingVisits,
  visitDoctor,
  visitTitle,
} from "@/lib/health/demo-visits";
import { usesOnlyRealClinicalData } from "@/lib/health/patient-data-mode";

const RANK: Record<RiskColour, number> = {
  grey: 0,
  green: 1,
  badge: 1,
  yellow: 2,
  orange: 3,
  red: 4,
};

function firstName(full: string) {
  return full.split(/\s+/)[0] || full;
}

export default async function DigitalTwinPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const current = await getCurrentUser();
  if (!current?.patient) redirect("/login/patient");
  const locale = (current.user.locale as "lt" | "en") || "lt";
  const labels = t(locale);
  const twin = loadDigitalTwin(current.patient.id, locale);
  if (!twin) redirect("/login/patient");
  const params = (await searchParams) || {};
  const viewRaw = params.view;
  const view = Array.isArray(viewRaw) ? viewRaw[0] : viewRaw;
  const initialTab =
    view === "lab" ? ("lab" as const) : view === "summary" ? ("summary" as const) : undefined;

  const name = patientDisplayName(
    current.patient.sex,
    locale,
    current.patient.id
  );
  const attention = twin.categories.filter((c) => RANK[c.colour] >= 3);
  const today = formatDate(new Date(), locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const mapCategories = twin.categories.map((c) => ({
    id: c.id,
    title: labels.categoryNames[c.id] || c.id,
    colour: c.colour,
    colourLabel: labels.colourLabels[c.colour],
    geneticBadge: c.geneticBadge || c.rare.length > 0,
    geneticMark: labels.geneMarkShort,
  }));

  const flaggedLabs = collectFlaggedLabs(twin.markers);
  const steps = attention.map((c) => ({
    id: c.id,
    title: labels.categoryNames[c.id] || c.id,
    why: c.summary,
    colour: c.colour,
    href: `/patient/digital-twin/${c.id}`,
  }));

  const visits = usesOnlyRealClinicalData(current.patient.id)
    ? []
    : upcomingVisits(3).map((v) => ({
        id: v.id,
        when: formatVisitWhen(v, locale),
        title: visitTitle(v, locale),
        withWhom: visitDoctor(v, locale),
        href: `/patient/visits/${v.id}`,
      }));

  const computedGoals = goalsFromMetrics(twin.markers, locale, 5);
  const goals =
    computedGoals.length > 0
      ? computedGoals.map((g) => ({
          title: g.title,
          detail: g.detail,
          progress: g.progress,
          href: `/patient/marker/${encodeURIComponent(g.markerKey)}`,
        }))
      : locale === "en"
        ? [
            {
              title: "Keep labs and vitals in range",
              detail: "No out-of-range signals right now — maintain the habit.",
              progress: 100,
            },
          ]
        : [
            {
              title: "Išlaikyti rodiklius normoje",
              detail: "Šiuo metu nukrypimų nėra — tęskite gerus įpročius.",
              progress: 100,
            },
          ];

  return (
    <div className="stack overview-page" style={{ gap: 8 }}>
      <section className="hero hero-plain hero-compact rise-in">
        <div className="hero-top">
          <span className="eyebrow">{today}</span>
          <div className="quick quick-top">
            <Link href="/patient/urgent" className="btn">
              {labels.urgentConsult}
            </Link>
            <Link href="/patient/visits" className="btn ghost">
              {labels.bookVisit}
            </Link>
            <Link href="/patient/questions" className="btn ghost">
              {labels.askDoctor247}
            </Link>
          </div>
        </div>
        <div className="stack" style={{ gap: 2, width: "100%" }}>
          <h1 className="overview-hello">
            {labels.goodMorning}, {firstName(name)}
          </h1>
          <p className="diag-line">
            <span className="eyebrow" style={{ marginRight: 8 }}>
              {labels.diagnosisSummary}
            </span>
            {attention.length === 0 ? (
              <span className="muted">{labels.areasStable}</span>
            ) : (
              <>
                <strong>
                  {attention.length}{" "}
                  {attention.length === 1
                    ? labels.areaNeedsAttention
                    : labels.areasNeedAttention}
                </strong>
                <span className="muted">: </span>
                {attention.map((c, i) => (
                  <span key={c.id}>
                    {i > 0 ? <span className="muted">, </span> : null}
                    <Link
                      href={`/patient/digital-twin/${c.id}`}
                      className="diag-link"
                      style={{
                        color:
                          c.colour === "red" ? "var(--r-red)" : "var(--r-orange)",
                      }}
                    >
                      {(labels.categoryNames[c.id] || c.id).toLowerCase()}
                    </Link>
                  </span>
                ))}
                <span className="muted">.</span>
              </>
            )}
          </p>
        </div>
      </section>

      <OverviewPanels
        locale={locale}
        sex={(current.patient.sex as "male" | "female") || "male"}
        initialTab={initialTab}
        labels={{
          healthMapTitle: labels.healthMapTitle,
          cardSummary: labels.cardSummary,
          mapLab: labels.mapLab,
          categoriesTitle: labels.categoriesTitle,
          categoriesHint: labels.categoriesHint,
          geneMarkerHint: labels.geneMarkerHint,
          geneMarkShort: labels.geneMarkShort,
          recommendations: labels.recommendations,
          visits: labels.visits,
          labs: labels.labs,
          outOfRange: locale === "en" ? "Out of range" : "Už normos ribų",
          allInRange:
            locale === "en"
              ? "Latest results are within range"
              : "Visi paskutiniai rezultatai normos ribose",
          keySteps: locale === "en" ? "Key next steps" : "Svarbiausi žingsniai",
          allRecommendations:
            locale === "en" ? "All recommendations" : "Visos rekomendacijos",
          upcomingVisits: locale === "en" ? "Upcoming visits" : "Artimiausi vizitai",
          allVisits: locale === "en" ? "All visits" : "Visi vizitai",
          myGoals: locale === "en" ? "My goals" : "Mano tikslai",
          myPlan: locale === "en" ? "My plan" : "Mano planas",
          changePlan: locale === "en" ? "Change plan" : "Keisti planą",
          noUpcomingVisits:
            locale === "en" ? "No upcoming visits" : "Būsimų vizitų nėra",
          goalsProgressHint:
            locale === "en"
              ? "Percentages show how close you are to the target: achieved vs still remaining."
              : "Procentai rodo, kiek jau esate arti tikslo: pasiekta ir kiek dar liko.",
          goalAchieved: locale === "en" ? "Achieved" : "Pasiekta",
          goalRemaining: locale === "en" ? "Remaining" : "Liko",
          colourLabels: labels.colourLabels,
        }}
        categories={mapCategories}
        flaggedLabs={flaggedLabs}
        steps={steps}
        visits={visits}
        goals={goals}
        planName={locale === "en" ? "Lyfora Care+" : "Lyfora Care+"}
        planPerks={
          locale === "en"
            ? "Unlimited messaging · Priority booking · Twin updates"
            : "Neriboti klausimai · Prioritetinė registracija · Dvynio atnaujinimai"
        }
      />
    </div>
  );
}
