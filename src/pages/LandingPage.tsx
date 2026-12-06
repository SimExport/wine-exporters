import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { CountryFlag } from "@/components/CountryFlag";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SpotVideo, SPOT_VIDEO_ENABLED } from "@/components/landing/SpotVideo";
import { landingTestimonials, type LandingTestimonial } from "@/lib/landing-testimonials";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger } from
"@/components/ui/accordion";
import {
  Search,
  MailQuestion,
  FileSpreadsheet,
  CheckCircle2,
  ArrowRight,
  Filter,
  KanbanSquare,
  List,
  PlayCircle,
  Inbox,
  Bell,
  Megaphone } from
"lucide-react";

/* ─── Animation wrapper ─── */
const FadeIn = ({
  children,
  className = "",
  delay = 0
}: {children: React.ReactNode;className?: string;delay?: number;}) => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, delay, ease: "easeOut" }}
      className={className}>

      {children}
    </motion.div>);

};

/* ─── Static config (icons + visuals) ─── */

/* ─── Editorial building blocks ─── */
const Marquee = ({ items }: { items: string[] }) => {
  const sequence = [...items, ...items, ...items, ...items];
  return (
    <div className="bg-primary text-primary-foreground overflow-hidden py-4 sm:py-5 border-y border-primary">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
            {sequence.map((item, i) => (
              <span key={`${copy}-${i}`} className="flex items-center">
                <span className="px-6 text-xs sm:text-sm font-semibold uppercase tracking-[0.25em] whitespace-nowrap">
                  {item}
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#C8F031] shrink-0" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

const BigStats = ({
  items,
  title,
  text
}: {items: Array<{ value: string; label: string }>;title?: string;text?: string;}) => (
  <section className="py-20 sm:py-28">
    <div className="max-w-5xl mx-auto px-6">
      {title &&
      <FadeIn>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-center mb-4">
            {title}
          </h2>
          <p className="text-center text-muted-foreground text-lg mb-14 max-w-2xl mx-auto leading-relaxed">
            {text}
          </p>
        </FadeIn>
      }
      <div className="we-home-stat-grid grid gap-4 sm:grid-cols-3">
        {items.map((s, i) => (
        <FadeIn key={s.value} delay={i * 0.1}>
          <div className="we-home-stat text-center">
            <div className="we-home-stat-number font-display text-primary text-5xl sm:text-6xl lg:text-7xl leading-none font-extrabold">
              {s.value}
            </div>
            <p className="we-home-stat-label mt-4 text-xs sm:text-sm text-primary font-semibold max-w-xs mx-auto">
              {s.label}
            </p>
          </div>
        </FadeIn>
        ))}
      </div>
    </div>
  </section>
);

const painPointsConfig = [
  { id: "search", icon: Search },
  { id: "silence", icon: MailQuestion },
  { id: "tracking", icon: FileSpreadsheet },
] as const;

const pillarsConfig = [
  { id: "find", bulletKeys: ["bullet1", "bullet2", "bullet3"] },
  { id: "contact", bulletKeys: ["bullet1", "bullet2", "bullet3"] },
  { id: "grow", bulletKeys: ["bullet1", "bullet2", "bullet3", "bullet4"] },
] as const;
type PillarId = (typeof pillarsConfig)[number]["id"];

const TONE = {
  blue: "bg-[#DDEBFF] text-[#1B4A8A]",
  green: "bg-[#EEF9C8] text-[#3E5406]",
  amber: "bg-[#FFF1C9] text-[#7A5300]",
  neutral: "bg-muted text-foreground",
};

/* ─── Pillar mockups (illustrations, example data translated via landing.mocks) ─── */
const MOCK_IMPORTERS = [
  { name: "Vinos del Mundo", country: "es", flag: "🇪🇸", type: "red", status: "new", tone: TONE.blue },
  { name: "Tokyo Wine Co.", country: "jp", flag: "🇯🇵", type: "white", status: "active", tone: TONE.green },
  { name: "Nordic Cellars", country: "se", flag: "🇸🇪", type: "rose", status: "active", tone: TONE.green },
  { name: "Atlantic Imports", country: "us", flag: "🇺🇸", type: "red", status: "new", tone: TONE.blue },
  { name: "Berlin Vintage", country: "de", flag: "🇩🇪", type: "sparkling", status: "contacted", tone: TONE.amber },
];

const ImportersMock = () => {
  const { t } = useTranslation();
  const m = (k: string) => t(`landing.mocks.${k}`);
  return (
  <div className="w-full rounded-2xl border bg-card overflow-hidden">
    <div className="p-4 border-b bg-muted/30 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          value={m("search")}
          className="pl-9 h-9 bg-background pointer-events-none"
        />
      </div>
      <Badge variant="outline" className="gap-1.5 self-start sm:self-auto">
        <Filter className="h-3 w-3" /> {m("marketAll")}
      </Badge>
    </div>
    <div className="divide-y">
      <div className="grid grid-cols-12 gap-2 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground bg-muted/20">
        <div className="col-span-5">{m("colImporter")}</div>
        <div className="col-span-3 hidden sm:block">{m("colCountry")}</div>
        <div className="col-span-2 hidden sm:block">{m("colType")}</div>
        <div className="col-span-7 sm:col-span-2 text-right">{m("colStatus")}</div>
      </div>
      {MOCK_IMPORTERS.map((imp, i) => (
        <div
          key={i}
          className={`grid grid-cols-12 gap-2 px-4 py-3 items-center text-sm ${i >= 2 ? "hidden sm:grid" : ""}`}
        >
          <div className="col-span-5 font-medium truncate">{imp.name}</div>
          <div className="col-span-3 hidden sm:flex items-center gap-1.5 text-muted-foreground">
            <CountryFlag emoji={imp.flag} />
            <span className="truncate">{m(`countries.${imp.country}`)}</span>
          </div>
          <div className="col-span-2 hidden sm:block text-muted-foreground">{m(`wineTypes.${imp.type}`)}</div>
          <div className="col-span-7 sm:col-span-2 text-right">
            <span className={`inline-block text-[10px] font-semibold rounded-full px-2 py-0.5 ${imp.tone}`}>
              {m(`statuses.${imp.status}`)}
            </span>
          </div>
        </div>
      ))}
    </div>
  </div>
  );
};

const MOCK_CAMPAIGNS = [
  { id: "c1", markets: [["🇯🇵", "jp"], ["🇸🇬", "sg"], ["🇰🇷", "kr"]], status: "active", statusTone: TONE.green, progress: 78 },
  { id: "c2", markets: [["🇸🇪", "se"], ["🇩🇰", "dk"], ["🇳🇱", "nl"]], status: "inProgress", statusTone: TONE.amber, progress: 45 },
  { id: "c3", markets: [["🇬🇧", "uk"], ["🇺🇸", "us"]], status: "done", statusTone: TONE.neutral, progress: 100 },
];

const CampaignsMock = () => {
  const { t } = useTranslation();
  const m = (k: string) => t(`landing.mocks.${k}`);
  return (
  <div className="w-full space-y-3">
    {MOCK_CAMPAIGNS.map((c, i) => (
      <div
        key={c.id}
        className={`rounded-xl border bg-card p-4 sm:p-5 space-y-3 ${i >= 2 ? "hidden sm:block" : ""}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Megaphone className="h-4 w-4 text-primary" />
            </div>
            <p className="font-semibold truncate">{m(`campaigns.${c.id}Title`)}</p>
          </div>
          <span className={`shrink-0 text-[10px] font-semibold rounded-full px-2 py-0.5 ${c.statusTone}`}>
            {m(`statuses.${c.status}`)}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {c.markets.map(([flag, code]) => (
            <Badge key={code} variant="outline" className="font-normal gap-1.5"><CountryFlag emoji={flag} />{m(`countries.${code}`)}</Badge>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{m(`campaigns.${c.id}Result`)}</span>
            <span className="tabular-nums">{c.progress}%</span>
          </div>
          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-[#C8F031] rounded-full transition-all"
              style={{ width: `${c.progress}%` }}
            />
          </div>
        </div>
      </div>
    ))}
  </div>
  );
};

const KANBAN_STATUSES = [
  { status: "contacted", tone: TONE.neutral, cards: [{ name: "Vinos del Mundo", flag: "🇪🇸" }, { name: "Berlin Vintage", flag: "🇩🇪" }] },
  { status: "interested", tone: TONE.blue, cards: [{ name: "Tokyo Wine Co.", flag: "🇯🇵" }, { name: "Nordic Cellars", flag: "🇸🇪" }] },
  { status: "negotiation", tone: TONE.amber, cards: [{ name: "Atlantic Imports", flag: "🇺🇸" }] },
  { status: "converted", tone: TONE.green, cards: [{ name: "London Cellars", flag: "🇬🇧" }] },
];

const PipelineMock = () => {
  const { t } = useTranslation();
  const m = (k: string) => t(`landing.mocks.${k}`);
  return (
  <div className="w-full rounded-2xl border bg-card p-4 ">
    <div className="flex items-center gap-2 mb-4 text-xs text-muted-foreground">
      <Badge variant="secondary" className="gap-1.5"><KanbanSquare className="h-3 w-3" />{m("kanban")}</Badge>
      <Badge variant="outline" className="gap-1.5"><List className="h-3 w-3" />{m("list")}</Badge>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {KANBAN_STATUSES.map((s) => (
        <div key={s.status} className="rounded-lg bg-muted/40 p-2 space-y-2 min-w-0">
          <div className={`text-[10px] font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 truncate ${s.tone}`}>
            {m(`statuses.${s.status}`)}
          </div>
          <div className="space-y-1.5">
            {s.cards.map((c, j) => (
              <div key={j} className="rounded-md bg-card border p-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <CountryFlag emoji={c.flag} />
                  <span className="font-medium truncate">{c.name}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
  );
};

const MOCK_OPPORTUNITIES = [
  { id: "o1", country: "de", flag: "🇩🇪", type: "direct", tone: TONE.blue },
  { id: "o2", country: "ca", flag: "🇨🇦", type: "tender", tone: TONE.amber },
  { id: "o3", country: "jp", flag: "🇯🇵", type: "direct", tone: TONE.blue },
];

const OpportunitiesMock = () => {
  const { t } = useTranslation();
  const m = (k: string) => t(`landing.mocks.${k}`);
  return (
  <div className="w-full rounded-2xl border bg-card overflow-hidden">
    <div className="p-4 border-b bg-muted/30 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Inbox className="h-4 w-4 text-primary" />
        {m("opportunities.heading")}
      </div>
      <Badge variant="secondary" className="gap-1.5"><Bell className="h-3 w-3" />{m("opportunities.newCount")}</Badge>
    </div>
    <div className="divide-y">
      {MOCK_OPPORTUNITIES.map((o, i) => (
        <div key={o.id} className={`p-4 space-y-2 ${i >= 2 ? "hidden sm:block" : ""}`}>
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium text-sm leading-snug">{m(`opportunities.${o.id}Title`)}</p>
            <span className={`shrink-0 text-[10px] font-semibold rounded-full px-2 py-0.5 ${o.tone}`}>{m(`opportunities.${o.type}`)}</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><CountryFlag emoji={o.flag} />{m(`countries.${o.country}`)}</span>
            <span>·</span>
            <span className="truncate">{m(`opportunities.${o.id}Detail`)}</span>
          </div>
        </div>
      ))}
    </div>
  </div>
  );
};

const PillarVisual = ({ id }: { id: PillarId }) => {
  if (id === "find") return <div className="space-y-4"><ImportersMock /><OpportunitiesMock /></div>;
  if (id === "contact") return <CampaignsMock />;
  return <PipelineMock />;
};

/* ─── Testimonials with expand ─── */
const testimonials = [
  { name: "Château de France", result: "Ouverture du marché allemand, première commande dès la première campagne." },
  { name: "Maison Kieffer", result: "Ouverture du marché danois." },
  { name: "Potel-Aviron", result: "Ouverture de trois marchés, Pays-Bas, Suisse et Pologne." },
  { name: "Domaine de Naisse", result: "Ouverture du marché finlandais." },
  { name: "Famille Petitjean", result: "Ouverture des marchés autrichien et américain." },
  { name: "Domaine François Cartier", result: "Ouverture du marché polonais." },
  { name: "Champagne Cordeuil Père & Fille", result: "Ouverture du marché estonien." },
  { name: "Domaine Sibille", result: "Ouverture du marché italien." },
  { name: "Domaine Saint-Cels", result: "Première commande aux Pays-Bas." },
];

const TestimonialsGrid = () => {
  return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {testimonials.map((t, i) => (
          <FadeIn key={t.name} delay={(i % 4) * 0.05}>
            <Card className="h-full bg-background border border-border">
              <CardContent className="p-5 flex flex-col gap-1.5">
                <h3 className="text-sm font-bold">{t.name}</h3>
                <p className="text-primary font-medium text-sm leading-relaxed">{t.result}</p>
              </CardContent>
            </Card>
          </FadeIn>
        ))}
      </div>
  );
};


const TestimonialCard = ({ testimonial }: { testimonial: LandingTestimonial }) => {
  const { t } = useTranslation();
  const initials = testimonial.author.split(" ").map((part) => part.charAt(0)).slice(0, 2).join("");
  return (
    <figure className="h-full rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col gap-4">
      <span aria-hidden="true" className="block font-display text-5xl leading-none text-primary/70">“</span>
      <div className="flex-1 space-y-3">
        {testimonial.headline && <p className="font-semibold text-lg text-primary">{testimonial.headline}</p>}
        <blockquote lang="fr" className="text-base leading-relaxed text-card-foreground">{testimonial.quote}</blockquote>
      </div>
      <figcaption className="border-t border-border pt-4 flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-bold">{initials}</span>
        <div className="min-w-0">
          <p className="font-semibold text-primary">{testimonial.author}</p>
          <p className="text-sm text-card-foreground">{testimonial.domain}</p>
          <p className="text-xs text-muted-foreground mt-1">{t("landing.testimonials.customerRole")}</p>
        </div>
      </figcaption>
    </figure>
  );
};

const DEMO_ID = "cmsisxkjk2b9wqmaa2mnkakvr";

const openDemo = () => (window as any).Supademo?.open?.(DEMO_ID);

const VideoCtaButton = ({
  label,
  className = "",
  variant,
}: {
  label: string;
  className?: string;
  variant?: "outline" | "secondary";
}) => (
  <Button size="lg" variant={variant} className={`max-w-full whitespace-normal text-center h-auto py-3 text-base sm:text-lg px-5 sm:px-8 ${className}`} onClick={openDemo}>
    <PlayCircle className="mr-2 h-5 w-5" />
    {label}
  </Button>
);

/* ─── Page ─── */
const LandingPage = () => {
  const { t } = useTranslation();

  useEffect(() => {
    const SRC = "https://script.supademo.com/supademo.js";
    if (document.querySelector(`script[src="${SRC}"]`)) return;
    const script = document.createElement("script");
    script.src = SRC;
    script.async = true;
    document.body.appendChild(script);
  }, []);
  const inclusions = t("landing.pricing.inclusions", { returnObjects: true }) as string[];
  const monthlyActions = t("landing.monthly.actions", { returnObjects: true }) as Array<{ title: string; text: string }>;
  const heroPromises = t("landing.hero.promises", { returnObjects: true }) as string[];
  const faqs = t("landing.faq.items", { returnObjects: true }) as Array<{ q: string; a: string }>;
  const marqueeItems = t("landing.marquee.items", { returnObjects: true }) as string[];
  const bigStats = t("landing.bigStats.items", { returnObjects: true }) as Array<{ value: string; label: string }>;
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: (faqs || []).map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
  return (
    <div className="we-public min-h-screen bg-background text-foreground">
      <SEO title={t("seo.landing.title")} description={t("seo.landing.description")} path="/" jsonLd={faqJsonLd} />
      {/* ── Header ── */}
      <header className="we-home-header sticky top-0 z-50 border-b">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-20 sm:h-24 flex items-center justify-between gap-2">
          <Link to="/" className="flex items-center">
            <BrandLogo variant="whiteTransparent" className="w-[140px] sm:w-[180px] h-auto" />
          </Link>
          <div className="flex items-center gap-3">
            <LanguageSwitcher variant="sidebar" />
            <Button onClick={openDemo} className="hidden sm:inline-flex">
              <PlayCircle className="mr-2 h-4 w-4" />
              {t("landing.hero.demoShort")}
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/auth" className="we-home-signin">{t("landing.nav.signIn")}</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
      {/* ── 1. HERO ── */}
      <section className="relative min-h-[65vh] flex items-center justify-center overflow-hidden bg-[#F6EFE4]">
        {/* grid pattern */}
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg width='60' height='60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h60v60H0z' fill='none'/%3E%3Cpath d='M0 30h60M30 0v60' stroke='%23000' stroke-width='.5'/%3E%3C/svg%3E\")"
          }} />

        <div className={SPOT_VIDEO_ENABLED
          ? "relative max-w-4xl mx-auto px-6 py-16 lg:py-24 flex flex-col gap-12"
          : "relative max-w-3xl mx-auto px-6 text-center py-24"}>
        <div className={"text-center"}>
          <FadeIn>
            <Badge variant="secondary" className="mb-6 text-sm px-4 py-1.5 bg-[#EEF9C8] text-[#3E5406]">
              {t("landing.hero.badge")}
            </Badge>
          </FadeIn>
          <FadeIn delay={0.1}>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[68px] font-extrabold tracking-tight leading-[1.12] mb-6 text-balance">
              {t("landing.hero.titleLead")}{" "}
              <span className="we-home-highlight">
                {t("landing.hero.titleHighlight")}
              </span>
            </h1>
          </FadeIn>
          <FadeIn delay={0.2}>
            <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-6 leading-relaxed">
              {t("landing.hero.subtitle")}
            </p>
            <ul className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-x-6 gap-y-2 mb-10 text-sm sm:text-base font-semibold text-primary">
              {heroPromises.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </FadeIn>
          <FadeIn delay={0.35}>
            <div className={`flex flex-col items-center justify-center gap-4`}>
              <div className={`flex flex-col sm:flex-row items-center justify-center gap-4`}>
                <Button size="lg" asChild className="text-base sm:text-lg px-6 sm:px-8 h-auto py-3 whitespace-normal text-center max-w-full">
                  <Link to="/market-analysis">
                    {t("landing.hero.ctaPrimary")}
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="max-w-full whitespace-normal text-center h-auto py-3 text-base sm:text-lg px-5 sm:px-8">
                  <Link to="/decouvrir">
                    {t("landing.hero.ctaSecondary")}
                  </Link>
                </Button>
              </div>
              <Link to="/auth" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                {t("landing.hero.haveAccount")}
              </Link>
              <a href="#testimonials" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">
                {t("landing.testimonials.readReviews")}<ArrowRight aria-hidden="true" className="h-4 w-4" />
              </a>
            </div>
          </FadeIn>
        </div>
        {SPOT_VIDEO_ENABLED && (
          <FadeIn delay={0.25}>
            <div className="w-full max-w-3xl mx-auto"><SpotVideo /></div>
          </FadeIn>
        )}
        </div>
      </section>

      {/* ── A. BANDEAU MARQUEE ── */}
      <Marquee items={marqueeItems} />

      {/* ── 2. PROBLÉMATIQUES ── */}
      <section className="py-20 sm:py-24 bg-muted/50">
        <div className="max-w-6xl mx-auto px-6">
          <FadeIn>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-center mb-14 text-balance">
              {t("landing.pain.title")}
            </h2>
          </FadeIn>
          <div className="grid md:grid-cols-3 gap-8">
            {painPointsConfig.map((p, i) => <FadeIn key={p.id} delay={i * 0.1}>
                <Card className="h-full border-border bg-card transition-all duration-200 hover:shadow-[0_10px_24px_rgba(89,25,31,.14)] hover:-translate-y-[3px]">
                  <CardContent className="p-8">
                    <div className="h-12 w-12 rounded-xl bg-destructive/10 flex items-center justify-center mb-5">
                      <p.icon className="h-6 w-6 text-destructive" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">{t(`landing.pain.items.${p.id}.title`)}</h3>
                    <p className="text-muted-foreground leading-relaxed">{t(`landing.pain.items.${p.id}.text`)}</p>
                  </CardContent>
                </Card>
              </FadeIn>
            )}
          </div>
        </div>
      </section>

      {/* ── 3. TROIS PILIERS ── */}
      <section id="method" className="py-20 sm:py-24 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-6">
          <FadeIn>
            <p className="text-center text-xs sm:text-sm font-semibold uppercase tracking-[0.25em] text-primary mb-4">
              {t("landing.hero.badge")}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-center mb-4 text-balance">
              {t("landing.pillars.title")}
            </h2>
            <p className="text-center text-muted-foreground text-lg mb-16 max-w-2xl mx-auto leading-relaxed">
              {t("landing.pillars.intro")}
            </p>
          </FadeIn>

          <div className="space-y-24">
            {pillarsConfig.map((p, i) => {
              const reversed = i % 2 === 1;
              return (
                <FadeIn key={p.id}>
                  <div
                    className={`flex flex-col ${
                    reversed ? "lg:flex-row-reverse" : "lg:flex-row"} items-center gap-12 lg:gap-16`
                    }>

                    {/* Text */}
                    <div className="flex-1 min-w-0 w-full space-y-5">
                      <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#C8F031] text-[#2A0D10] font-display text-lg font-extrabold">
                        {i + 1}
                      </span>
                      <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight">
                        {t(`landing.pillars.${p.id}.title`)}
                      </h3>
                      <p className="text-muted-foreground text-lg leading-relaxed">
                        {t(`landing.pillars.${p.id}.text`)}
                      </p>
                      <ul className="space-y-4 pt-2">
                        {p.bulletKeys.map((bk) => (
                          <li key={bk} className="flex items-start gap-3">
                            <CheckCircle2 className="h-5 w-5 text-primary mt-1 shrink-0" />
                            <span className="leading-relaxed">{t(`landing.pillars.${p.id}.${bk}`)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {/* Visual */}
                    <div className="flex-1 min-w-0 w-full max-w-md lg:max-w-none">
                      <PillarVisual id={p.id} />
                    </div>
                  </div>
                </FadeIn>);

            })}
          </div>

          <FadeIn>
            <div className="mt-20 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" asChild className="text-base sm:text-lg px-6 sm:px-8 h-auto py-3 whitespace-normal text-center max-w-full">
                <Link to="/market-analysis">
                  {t("landing.hero.ctaPrimary")}
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              <VideoCtaButton label={t("landing.hero.demoShort")} variant="outline" />
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ── 4. CHIFFRES & ACCOMPAGNEMENT ── */}
      <div className="bg-muted/50">
        <BigStats
          items={bigStats}
          title={t("landing.bigStats.title")}
          text={t("landing.bigStats.text")}
        />
      </div>

      {/* ── 4b. TÉMOIGNAGES ── */}
      <section id="testimonials" aria-labelledby="testimonials-title" className="py-16 sm:py-24 bg-muted/50 scroll-mt-32">
        <div className="max-w-6xl mx-auto px-6">
          <FadeIn>
            <h2 id="testimonials-title" className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-center mb-3">
              {t("landing.testimonials.title")}
            </h2>
            <p className="text-center text-muted-foreground text-lg mb-14">
              {t("landing.testimonials.intro")}
            </p>
          </FadeIn>
          <div className="grid md:grid-cols-2 gap-5">
            {landingTestimonials.map((testimonial, i) => (
              <FadeIn key={testimonial.author} delay={(i % 2) * 0.05} className="h-full">
                <TestimonialCard testimonial={testimonial} />
              </FadeIn>
            ))}
          </div>
          <div className="mt-12">
            <h3 className="font-display text-xl sm:text-2xl font-bold mb-2">{t("landing.testimonials.historicalTitle")}</h3>
            <p className="text-sm text-muted-foreground mb-5">{t("landing.testimonials.subtitle")}</p>
            <TestimonialsGrid />
          </div>
        </div>
      </section>

      {/* ── D. PUNCHLINE PLEIN ÉCRAN (placeholder à valider) ── */}
      <section className="bg-primary text-primary-foreground px-6 py-16 sm:py-24" aria-labelledby="founder-title">
        <div className="max-w-5xl mx-auto">
          <FadeIn>
            <h2 id="founder-title" className="font-display text-3xl sm:text-4xl lg:text-5xl leading-tight font-semibold text-center text-balance mb-10 sm:mb-14">
              {t("landing.punchline.two")}
            </h2>
          </FadeIn>
          <div className="grid md:grid-cols-[220px_1fr] items-center gap-6 sm:gap-10 max-w-3xl mx-auto">
            <img src="/founder-simon.webp" alt="Simon Lemonnier" width={256} height={289} loading="lazy" decoding="async" className="w-full max-w-[220px] mx-auto rounded-xl shadow-md object-cover" />
            <div className="space-y-4 text-center md:text-left">
              <div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold">Simon Lemonnier</h3>
                <p className="text-white/90 text-sm font-medium mt-1">{t("landing.punchline.founderRole")}</p>
              </div>
              <p className="text-base sm:text-lg leading-relaxed opacity-90">{t("landing.punchline.founderBio")}</p>
              <p className="text-base sm:text-lg leading-relaxed opacity-90">{t("landing.punchline.founderMission")}</p>
            </div>
          </div>
        </div>
      </section>
      <div className="bg-primary pb-24 sm:pb-28 -mt-10 flex justify-center px-6">
        <VideoCtaButton label={t("landing.hero.ctaVideo")} />
      </div>

      {/* ── 5. CHAQUE MOIS + OFFRE ── */}
      <section id="pricing" className="py-20 sm:py-24 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-6">
          <FadeIn>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-center mb-4 text-balance">
              {t("landing.pricing.title")}
            </h2>
            <p className="text-center text-muted-foreground text-lg mb-12 max-w-2xl mx-auto leading-relaxed">
              {t("landing.pricing.subtitle")}
            </p>
          </FadeIn>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-14">
            {monthlyActions.map((action, i) => (
              <FadeIn key={action.title} delay={i * 0.05} className={`h-full ${i === monthlyActions.length - 1 ? "sm:col-span-2 lg:col-span-1" : ""}`}>
                <div className="h-full rounded-2xl border border-border bg-card p-5">
                  <span aria-hidden="true" className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold mb-3">
                    {i + 1}
                  </span>
                  <h3 className="font-semibold leading-snug mb-1.5">{action.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{action.text}</p>
                </div>
              </FadeIn>
            ))}
          </div>

          <FadeIn delay={0.15} className="max-w-2xl mx-auto">
            <Card className="border-2 border-primary">
              <CardContent className="p-5 sm:p-10">
                <div className="text-center mb-8">
                  <h3 className="text-2xl font-bold mb-2">{t("landing.pricing.planName")}</h3>
                  <div className="flex flex-wrap items-baseline justify-center gap-1">
                    <span className="font-display text-5xl font-extrabold text-primary">199€</span>
                    <span className="text-muted-foreground text-lg">{t("landing.pricing.priceSuffix")}</span>
                  </div>
                  <Badge variant="secondary" className="mt-3">{t("landing.pricing.commitment")}</Badge>
                </div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-4">
                  {t("landing.monthly.detailTitle")}
                </p>
                <ul className="space-y-4 mb-10">
                  {inclusions.map((item) => <li key={item} className="flex items-start gap-3">
                      <CheckCircle2 className="h-5 w-5 mt-0.5 shrink-0 text-primary" />
                      <span>{item}</span>
                    </li>)}
                </ul>
                <Button size="lg" className="w-full min-w-0 whitespace-normal text-center h-auto py-3 px-3 sm:px-8 text-base sm:text-lg" onClick={openDemo}>
                  <PlayCircle className="mr-2 h-5 w-5" />
                  {t("landing.hero.ctaVideo")}
                </Button>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </section>

      {/* ── 6. FAQ ── */}
      <section className="py-24 bg-muted/50">
        <div className="max-w-2xl mx-auto px-6">
          <FadeIn>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-center mb-12">
              {t("landing.faq.title")}
            </h2>
          </FadeIn>
          <FadeIn delay={0.1}>
            <Accordion type="single" collapsible className="space-y-3">
              {faqs.map((faq, i) =>
              <AccordionItem
                key={i}
                value={`faq-${i}`}
                className="bg-card border border-border rounded-[20px] px-6">

                  <AccordionTrigger className="text-left font-semibold text-base">
                    {faq.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground leading-relaxed">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              )}
            </Accordion>
          </FadeIn>
        </div>
      </section>

      {/* ── 7. CTA FINAL + FOOTER ── */}
      <section className="py-24">
        <div className="max-w-2xl mx-auto px-6 text-center">
          <FadeIn>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-4 text-balance">
              {t("landing.finalCta.title")}
            </h2>
            <p className="text-muted-foreground text-lg mb-10 max-w-xl mx-auto leading-relaxed">
              {t("landing.finalCta.subtitle")}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" asChild className="max-w-full whitespace-normal text-center h-auto py-3 text-base sm:text-lg px-5 sm:px-10">
                <Link to="/market-analysis">
                  {t("landing.hero.ctaPrimary")}
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="max-w-full whitespace-normal text-center h-auto py-3 text-base sm:text-lg px-5 sm:px-10">
                <Link to="/demande-demo">
                  {t("landing.finalCta.button")}
                </Link>
              </Button>
            </div>
          </FadeIn>
        </div>
      </section>
      </main>

      <footer className="border-t border-border bg-[#59191F] py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-white">
          <span className="flex items-center gap-2">
            <BrandLogo variant="markCream" className="h-10 w-10" />
            {t("landing.footer.copyright")}
          </span>
          <div className="flex flex-wrap justify-center gap-6">
            <a href="mailto:contact@exportvins.com" className="hover:text-white hover:underline transition-colors">
              {t("landing.footer.contact")}
            </a>
            <a href="#" className="hover:text-white hover:underline transition-colors">
              {t("landing.footer.legal")}
            </a>
          </div>
        </div>
      </footer>
    </div>);

};

export default LandingPage;