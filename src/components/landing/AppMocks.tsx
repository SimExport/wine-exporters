/**
 * Illustrations de la page d'accueil : elles reprennent les classes, couleurs et
 * libellés des vrais écrans (tableau de bord, importateurs de la semaine, CRM,
 * résultat de recherche). Données d'exemple, purement décoratives.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  BellRing,
  CheckCircle2,
  Database,
  FileSearch,
  Kanban,
  LayoutDashboard,
  Mail,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { CountryFlag } from "@/components/CountryFlag";
import { cn } from "@/lib/utils";

const useMock = () => {
  const { t } = useTranslation();
  return { t, m: (key: string) => t(`landing.mocks.${key}`) };
};

/** Cadre commun : une illustration, pas une interface à parcourir au clavier. */
const Frame = ({ label, className, children }: { label: string; className?: string; children: ReactNode }) => (
  <div role="img" aria-label={label} className="select-none">
    <div aria-hidden="true" className={className}>{children}</div>
  </div>
);

const Pill = ({ tone, children }: { tone: string; children: ReactNode }) => (
  <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold", tone)}>
    {children}
  </span>
);

const TONE = {
  direct: "bg-[#DDEBFF] text-[#1B4A8A]",
  positive: "bg-[#EEF9C8] text-[#3E5406]",
  warm: "bg-[#FFF1C9] text-[#7A5300]",
  hot: "bg-[#FFE1D6] text-[#9A2A08]",
};

const FakeButton = ({ primary = false, children }: { primary?: boolean; children: ReactNode }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[12px] px-3 py-2 text-[12px] font-bold",
      primary ? "bg-[#C8F031] text-[#2A0D10] shadow-[0_3px_0_#9BBE1A]" : "border border-border bg-white text-primary",
    )}
  >
    {children}
  </span>
);

const Country = ({ flag, code, className }: { flag: string; code: string; className?: string }) => {
  const { m } = useMock();
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-muted-foreground", className)}>
      <CountryFlag emoji={flag} />
      {m(`countries.${code}`)}
    </span>
  );
};

/* ─── Tableau de bord (hero) ─── */
const NAV = [
  { key: "dashboard", icon: LayoutDashboard },
  { key: "importers", icon: Database },
  { key: "campaigns", icon: Mail },
  { key: "sourcing", icon: FileSearch },
  { key: "opportunities", icon: Sparkles },
  { key: "crm", icon: Kanban },
] as const;

export const DashboardMock = () => {
  const { t, m } = useMock();
  return (
    <Frame
      label={m("dashboardLabel")}
      className="overflow-hidden rounded-[24px] border border-border bg-[#F6EFE4] shadow-[0_24px_60px_rgba(89,25,31,.16)] sm:rounded-[28px]"
    >
      <div className="flex text-left">
        <div className="hidden w-[236px] shrink-0 bg-[#59191F] p-4 md:block">
          <BrandLogo variant="whiteTransparent" className="mb-5 h-8 w-auto" />
          <div className="space-y-1">
            {NAV.map(({ key, icon: Icon }, i) => (
              <div
                key={key}
                className={cn(
                  "flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-[13px]",
                  i === 0 ? "bg-[#C8F031] font-bold text-[#2A0D10]" : "font-medium text-[#F6EFE4]",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t(`nav.${key}`)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1 p-4 sm:p-6">
          <p className="font-display mb-4 text-[24px] font-extrabold leading-tight tracking-tight sm:text-[30px]">
            {t("dashboardPage.hub.hello")}, <span className="text-primary">Claire</span>
          </p>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-[20px] bg-[#FF7A3D] p-4 text-[#2A0D10]">
              <BellRing className="h-4 w-4" />
              <p className="font-display mt-2 text-[32px] font-extrabold leading-none">3</p>
              <p className="mt-1.5 text-[13px] font-bold leading-snug">{t("dashboardPage.priority.title")}</p>
            </div>
            <div className="rounded-[20px] bg-[#C8F031] p-4 text-[#2A0D10]">
              <Sparkles className="h-4 w-4" />
              <p className="font-display mt-2 text-[32px] font-extrabold leading-none">5</p>
              <p className="mt-1.5 text-[13px] font-bold leading-snug">{t("dashboardPage.hub.opportunities.title")}</p>
            </div>
            <div className="hidden rounded-[20px] bg-[#59191F] p-4 text-white sm:block">
              <Send className="h-4 w-4" />
              <p className="font-display mt-2 text-[20px] font-bold leading-tight">{m("dashboard.campaignStatus")}</p>
              <p className="mt-1.5 text-[13px] leading-snug text-[#F6EFE4]">{m("campaigns.name")}</p>
            </div>
          </div>

          <div className="rounded-[22px] border border-border bg-white p-4">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#C8F031] text-[#2A0D10]">
                <Sparkles className="h-5 w-5" />
              </span>
              <p className="font-display text-[18px] font-bold leading-tight text-primary sm:text-[20px]">
                {t("dashboardPage.weekly.title")}
              </p>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <WeeklyCard name="Nordic Cellars" flag="🇸🇪" code="se" reason={m("weekly.reason1")} />
              <WeeklyCard name="Berlin Vintage" flag="🇩🇪" code="de" reason={m("weekly.reason2")} className="hidden sm:flex" />
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
};

const WeeklyCard = ({
  name,
  flag,
  code,
  reason,
  contacted = false,
  className,
}: {
  name: string;
  flag: string;
  code: string;
  reason?: string;
  contacted?: boolean;
  className?: string;
}) => {
  const { t } = useMock();
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-[18px] border border-border bg-white p-4", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-display text-[17px] font-bold leading-tight text-primary">{name}</p>
        {contacted && (
          <Pill tone={TONE.positive}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("dashboardPage.weekly.contacted")}
          </Pill>
        )}
      </div>
      <Country flag={flag} code={code} />
      {reason && (
        <div className="rounded-[12px] bg-[#F6EFE4] p-3">
          <p className="mb-0.5 text-[11px] font-bold text-primary">{t("dashboardPage.weekly.why")}</p>
          <p className="text-[13px] leading-snug">{reason}</p>
        </div>
      )}
      {!contacted && (
        <div className="mt-auto">
          <FakeButton primary>
            <Mail className="h-3.5 w-3.5" />
            {t("dashboardPage.weekly.prepare")}
          </FakeButton>
        </div>
      )}
    </div>
  );
};

/* ─── Résultat de la recherche gratuite ─── */
export const FreeSearchMock = () => {
  const { t, m } = useMock();
  const rows = [
    { name: "Nordic Cellars", score: 9, reason: m("weekly.reason1") },
    { name: "Stockholm Vinhus", score: 8, reason: m("free.reason2") },
    { name: "Göteborg Viner", score: 7, reason: m("free.reason3") },
  ];
  return (
    <Frame label={m("freeLabel")} className="rounded-[24px] bg-[#F6EFE4] p-4 text-foreground sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[20px] font-bold leading-tight text-primary">{t("marketAnalysisResult.title")}</p>
        <Country flag="🇸🇪" code="se" className="rounded-full border border-border bg-white px-3 py-1.5 font-semibold text-primary" />
      </div>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.name} className="rounded-[18px] border border-border bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-[17px] font-bold leading-tight">{row.name}</p>
                <p className="mt-2 text-[11px] font-bold text-primary">{t("marketAnalysisResult.shortlist.reasonLabel")}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{row.reason}</p>
              </div>
              <span className="font-display shrink-0 rounded-[14px] bg-[#EEF9C8] px-3 py-2 text-[22px] font-extrabold leading-none text-[#3E5406]">
                {row.score}
                <span className="font-sans text-[12px] font-semibold">/10</span>
              </span>
            </div>
          </div>
        ))}
        <div className="rounded-[18px] border border-border bg-white p-4">
          <p className="font-display text-[17px] font-bold leading-tight">{t("marketAnalysisResult.summary.approachTitle")}</p>
          <div className="mt-3 space-y-2">
            {["approach1", "approach2"].map((key, i) => (
              <p key={key} className="flex items-start gap-2.5 text-[13px] leading-snug text-muted-foreground">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#59191F] text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                {m(`free.${key}`)}
              </p>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
};

/* ─── Base d'importateurs ─── */
export const ImportersMock = () => {
  const { m } = useMock();
  const rows = [
    { name: "Berlin Vintage", flag: "🇩🇪", code: "de", type: "importer" },
    { name: "Tokyo Wine Co.", flag: "🇯🇵", code: "jp", type: "importer" },
    { name: "Atlantic Imports", flag: "🇺🇸", code: "us", type: "distributor" },
    { name: "Vinos del Mundo", flag: "🇪🇸", code: "es", type: "wineShop" },
  ];
  return (
    <Frame label={m("importersLabel")} className="overflow-hidden rounded-[18px] border border-border bg-white">
      <div className="border-b border-border p-3">
        <div className="flex items-center gap-2 rounded-[12px] border border-border bg-[#FBF7F1] px-3 py-2.5 text-[13px] text-muted-foreground">
          <Search className="h-4 w-4 shrink-0" />
          {m("search")}
        </div>
      </div>
      <div className="divide-y divide-border">
        {rows.map((row) => (
          <div key={row.name} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0 truncate text-[14px] font-semibold">{row.name}</span>
            <span className="flex shrink-0 items-center gap-3">
              <Country flag={row.flag} code={row.code} />
              <span className="hidden rounded-[8px] bg-[#F6EFE4] px-2 py-1 text-[11px] font-semibold text-primary sm:inline">
                {m(`importerTypes.${row.type}`)}
              </span>
            </span>
          </div>
        ))}
      </div>
    </Frame>
  );
};

/* ─── Recherche sur-mesure ─── */
export const SourcingMock = () => {
  const { m } = useMock();
  const rows = [
    { name: "Copenhagen Wine House", score: 9 },
    { name: "Aarhus Vin", score: 8 },
    { name: "Nordic Table", score: 8 },
  ];
  return (
    <Frame label={m("sourcingLabel")} className="rounded-[18px] border border-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Country flag="🇩🇰" code="dk" className="font-semibold text-primary" />
        <Pill tone={TONE.positive}>
          <CheckCircle2 className="h-3.5 w-3.5" />
          {m("sourcing.ready")}
        </Pill>
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.name} className="flex items-center justify-between gap-3 rounded-[12px] bg-[#F6EFE4] px-3 py-2.5">
            <span className="min-w-0 truncate text-[14px] font-semibold">{row.name}</span>
            <span className="font-display shrink-0 text-[17px] font-extrabold text-primary">
              {row.score}
              <span className="font-sans text-[11px] font-semibold text-muted-foreground">/10</span>
            </span>
          </div>
        ))}
      </div>
    </Frame>
  );
};

/* ─── Opportunités ─── */
export const OpportunitiesMock = () => {
  const { m } = useMock();
  const rows = [
    { id: "o1", flag: "🇩🇪", code: "de", type: "direct" as const },
    { id: "o2", flag: "🇨🇦", code: "ca", type: "tender" as const },
    { id: "o3", flag: "🇯🇵", code: "jp", type: "direct" as const },
  ];
  return (
    <Frame label={m("opportunitiesLabel")} className="space-y-3">
      {rows.map((row) => (
        <div key={row.id} className="rounded-[20px] bg-white p-4 text-foreground sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Country flag={row.flag} code={row.code} />
            <Pill tone={row.type === "direct" ? TONE.direct : TONE.warm}>{m(`opportunities.${row.type}`)}</Pill>
          </div>
          <p className="font-display mt-2 text-[18px] font-bold leading-tight text-primary">{m(`opportunities.${row.id}Title`)}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{m(`opportunities.${row.id}Detail`)}</p>
        </div>
      ))}
    </Frame>
  );
};

/* ─── Importateurs de la semaine : l'email prêt à envoyer ─── */
export const WeeklyMock = () => {
  const { t, m } = useMock();
  return (
    <Frame label={m("weeklyLabel")} className="space-y-3">
      <div className="rounded-[18px] border border-border bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-[17px] font-bold leading-tight text-primary">Copenhagen Wine House</p>
          <Country flag="🇩🇰" code="dk" />
        </div>
        <div className="mt-3 rounded-[12px] bg-[#FBF7F1] p-3 text-[13px] leading-snug">
          <p className="font-semibold">
            <span className="text-muted-foreground">{t("dashboardPage.weekly.subject")} : </span>
            <span lang="en">Southern French reds for your list</span>
          </p>
          <p lang="en" className="mt-2 text-muted-foreground">
            Hello, I noticed you import organic wines from the South of France. We are a family estate in…
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <FakeButton primary>
            <Mail className="h-3.5 w-3.5" />
            {t("dashboardPage.weekly.openMail")}
          </FakeButton>
          <FakeButton>{t("dashboardPage.weekly.copy")}</FakeButton>
        </div>
      </div>
      <WeeklyCard name="Amsterdam Wijnen" flag="🇳🇱" code="nl" contacted />
    </Frame>
  );
};

/* ─── Campagnes ─── */
export const CampaignMock = () => {
  const { m } = useMock();
  const steps = ["step1", "step2", "step3", "step4"];
  return (
    <Frame label={m("campaignLabel")} className="rounded-[18px] border border-border bg-white p-4 sm:p-5">
      <p className="font-display text-[17px] font-bold leading-tight text-primary">{m("campaigns.name")}</p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        <Country flag="🇸🇪" code="se" />
        <Country flag="🇩🇰" code="dk" />
        <Country flag="🇳🇱" code="nl" />
      </div>
      <div className="mt-5 space-y-2">
        {steps.map((step, i) => (
          <div
            key={step}
            className={cn(
              "flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[13px] font-semibold",
              i < 2 ? "bg-[#EEF9C8] text-[#3E5406]" : i === 2 ? "bg-[#59191F] text-white" : "bg-[#F6EFE4] text-muted-foreground",
            )}
          >
            {i < 2 ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[12px] font-bold">{i + 1}</span>
            )}
            {m(`campaigns.${step}`)}
          </div>
        ))}
      </div>
    </Frame>
  );
};

/* ─── CRM ─── */
const COLUMNS = [
  { stage: "toSort", head: "#E9DFD2", ink: "#59191F", cards: [{ name: "Vinos del Mundo", flag: "🇪🇸", code: "es", tag: "warm" }, { name: "Berlin Vintage", flag: "🇩🇪", code: "de", tag: "warm" }] },
  { stage: "samplesSent", head: "#8FD3C1", ink: "#2A0D10", cards: [{ name: "Tokyo Wine Co.", flag: "🇯🇵", code: "jp", tag: "hot", today: true }] },
  { stage: "negotiation", head: "#59191F", ink: "#FFFFFF", cards: [{ name: "Atlantic Imports", flag: "🇺🇸", code: "us", tag: "hot" }] },
  { stage: "order", head: "#4F6B0A", ink: "#FFFFFF", cards: [{ name: "London Cellars", flag: "🇬🇧", code: "uk", tag: "hot" }] },
] as const;

export const PipelineMock = () => {
  const { t, m } = useMock();
  return (
    <Frame label={m("pipelineLabel")} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {COLUMNS.map((column, i) => (
        <div key={column.stage} className={cn("overflow-hidden rounded-[20px] border border-border bg-[#EDE3D7]", (i === 0 || i === 3) && "hidden sm:block")}>
          <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ backgroundColor: column.head, color: column.ink }}>
            <span className="font-display text-[17px] font-bold leading-tight">{m(`stages.${column.stage}`)}</span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#59191F]">{column.cards.length}</span>
          </div>
          <div className="space-y-2.5 p-3">
            {column.cards.map((card) => (
              <div key={card.name} className="rounded-[16px] border border-[#EFE3D4] bg-white p-3.5">
                <p className="font-display text-[17px] font-bold leading-tight text-primary">{card.name}</p>
                <Country flag={card.flag} code={card.code} className="mt-1.5" />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Pill tone={card.tag === "hot" ? TONE.hot : TONE.warm}>{t(`crm.tags.${card.tag}`)}</Pill>
                  {"today" in card && (
                    <Pill tone="bg-[#FF7A3D] text-[#2A0D10]">
                      <BellRing className="h-3 w-3" />
                      {t("dashboardPage.priority.today")}
                    </Pill>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </Frame>
  );
};

