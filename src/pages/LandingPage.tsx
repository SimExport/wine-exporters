import { monetizationEnabled } from '@/lib/monetization';
import { useBillingCopy } from '@/components/billing/CreditPacks';
import { Link } from "react-router-dom";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useInView } from "framer-motion";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { CountryFlag } from "@/components/CountryFlag";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SpotVideo, SPOT_VIDEO_ENABLED } from "@/components/landing/SpotVideo";
import {
  CampaignMock,
  DashboardMock,
  FreeSearchMock,
  ImportersMock,
  OpportunitiesMock,
  PipelineMock,
  SourcingMock,
  WeeklyMock,
} from "@/components/landing/AppMocks";
import { landingTestimonials, type LandingTestimonial } from "@/lib/landing-testimonials";
import { landingClients, openedMarkets } from "@/lib/landing-clients";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger } from
"@/components/ui/accordion";
import { ArrowRight, CheckCircle2, FileSpreadsheet, MailQuestion, Search } from "lucide-react";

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
const half = Math.ceil(landingClients.length / 2);
const CLIENT_ROWS = [landingClients.slice(0, half), landingClients.slice(half)];

/** Bandeau défilant des domaines clients (deux lignes, sens opposés), en pause au survol ; liste fixe si l'animation est réduite. */
const ClientsMarquee = () => {
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en") ? "en" : "fr";
  return (
    <section aria-labelledby="clients-title" className="overflow-hidden border-y border-border bg-card py-8 sm:py-10">
      <h2 id="clients-title" className="px-6 text-center font-display text-lg font-bold leading-tight text-primary text-balance sm:text-xl">
        {t("landing.clients.title")}
      </h2>
      <div className="we-home-clients mt-6 space-y-3">
        {CLIENT_ROWS.map((row, r) => (
          <div
            key={r}
            className="flex w-max animate-marquee hover:[animation-play-state:paused]"
            style={{ animationDuration: `${row.length * 5}s`, animationDirection: r === 1 ? "reverse" : "normal" }}
          >
            {[0, 1].map((copy) => (
              <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 gap-3 pr-3">
                {row.map((client) => (
                  <li key={client.name} className="flex shrink-0 flex-col justify-center rounded-[18px] bg-[#F6EFE4] px-5 py-3 text-center sm:px-6">
                    <span className="whitespace-nowrap font-display text-[17px] font-bold leading-tight text-primary sm:text-[19px]">{client.name}</span>
                    <span className="mt-0.5 text-[12px] text-muted-foreground">{client.region[lang]}</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        ))}
      </div>
    </section>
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
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight text-center text-balance mb-4">
            {title}
          </h2>
          <p className="text-center text-muted-foreground text-lg mb-14 max-w-2xl mx-auto leading-relaxed">
            {text}
          </p>
        </FadeIn>
      }
      <div className="we-home-stat-grid grid gap-4 sm:grid-cols-3">
        {items.map((s, i) => (
        <FadeIn key={s.value} delay={i * 0.1} className="h-full">
          <div className="we-home-stat h-full text-center">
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

/* ─── Building blocks ─── */
const FREE_SEARCH_PATH = "/market-analysis";

/** L'unique appel à l'action de la page : la recherche gratuite. */
const FreeSearchButton = ({ className = "" }: { className?: string }) => {
  const { t } = useTranslation();
  return (
    <Button size="lg" asChild className={`h-auto max-w-full whitespace-normal px-6 py-3.5 text-center text-base sm:px-8 sm:text-lg ${className}`}>
      <Link to={FREE_SEARCH_PATH}>
        {t("landing.cta.main")}
        <ArrowRight className="ml-2 h-5 w-5 shrink-0" />
      </Link>
    </Button>
  );
};

const CheckList = ({ items, className = "" }: { items: string[]; className?: string }) => (
  <ul className={`space-y-2.5 ${className}`}>
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2.5 text-[15px] leading-snug">
        <CheckCircle2 aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const useList = () => {
  const { t } = useTranslation();
  return (key: string) => t(key, { returnObjects: true }) as string[];
};

/** Titre d'un des trois temps : trouver, contacter, suivre. */
const StageHeading = ({ id }: { id: "find" | "contact" | "follow" }) => {
  const { t } = useTranslation();
  return (
    <FadeIn>
      <h3 className="font-display text-2xl font-extrabold leading-tight text-primary sm:text-3xl">{t(`landing.blocks.${id}.title`)}</h3>
      <p className="mt-2 text-lg text-muted-foreground">{t(`landing.blocks.${id}.text`)}</p>
    </FadeIn>
  );
};

const FeatureCard = ({ id, children }: { id: "importers" | "sourcing" | "weekly" | "campaigns"; children: ReactNode }) => {
  const { t } = useTranslation();
  const list = useList();
  return (
    <FadeIn className="h-full min-w-0">
      <article className="flex h-full flex-col rounded-[24px] border border-border bg-card p-5 sm:p-7">
        <h4 className="font-display text-[22px] font-bold leading-tight text-primary">{t(`landing.blocks.${id}.title`)}</h4>
        <p className="mt-2 text-base text-muted-foreground">{t(`landing.blocks.${id}.text`)}</p>
        <CheckList items={list(`landing.blocks.${id}.points`)} className="mb-6 mt-5" />
        <div className="mt-auto rounded-[20px] bg-[#F6EFE4] p-3 sm:p-4">{children}</div>
      </article>
    </FadeIn>
  );
};

const painPoints = [
  { id: "search", icon: Search },
  { id: "silence", icon: MailQuestion },
  { id: "tracking", icon: FileSpreadsheet },
] as const;

/* ─── Témoignages ─── */
/** Le verbatim reste intact : seul un extrait exact est surligné. */
const Quote = ({ testimonial, className }: { testimonial: LandingTestimonial; className: string }) => {
  const { quote, highlight } = testimonial;
  const at = highlight ? quote.indexOf(highlight) : -1;
  return (
    <blockquote lang="fr" className={className}>
      «&nbsp;
      {at < 0 || !highlight ? quote : (
        <>
          {quote.slice(0, at)}
          <mark className="we-home-highlight">{highlight}</mark>
          {quote.slice(at + highlight.length)}
        </>
      )}
      &nbsp;»
    </blockquote>
  );
};

const Author = ({ testimonial, dark = false }: { testimonial: LandingTestimonial; dark?: boolean }) => {
  const { t } = useTranslation();
  const initials = testimonial.author.split(" ").map((part) => part.charAt(0)).slice(0, 2).join("");
  return (
    <figcaption className="flex items-center gap-3">
      <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-base font-extrabold ${dark ? "bg-[#F6EFE4] text-primary" : "bg-[#59191F] text-white"}`}>{initials}</span>
      <span className="min-w-0 text-left">
        <span className="block font-display text-[17px] font-bold leading-tight">{testimonial.author}</span>
        <span className={`block text-sm leading-snug ${dark ? "text-[#F0DCD5]" : "text-muted-foreground"}`}>{testimonial.domain}</span>
        <span className="sr-only">{t("landing.testimonials.customerRole")}</span>
      </span>
    </figcaption>
  );
};

const FeaturedTestimonial = ({ testimonial, dark = false }: { testimonial: LandingTestimonial; dark?: boolean }) => {
  const { i18n } = useTranslation();
  const english = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en");
  return (
    <figure className={`flex h-full flex-col gap-6 rounded-[28px] p-6 sm:p-9 ${dark ? "bg-[#59191F] text-[#F6EFE4]" : "border border-border bg-card"}`}>
      {testimonial.headline && (
        <p className={`flex items-center gap-2.5 self-start rounded-full py-2 pl-3 pr-4 text-sm font-bold ${dark ? "bg-[#C8F031] text-[#2A0D10]" : "bg-[#EEF9C8] text-[#3E5406]"}`}>
          <CountryFlag code={testimonial.resultCountry} />
          {english && testimonial.headlineEn ? testimonial.headlineEn : testimonial.headline}
        </p>
      )}
      <Quote
        testimonial={testimonial}
        className={dark
          ? "flex-1 font-display text-[22px] font-bold leading-[1.35] sm:text-[28px]"
          : "flex-1 text-base leading-[1.75] sm:text-[17px]"}
      />
      <Author testimonial={testimonial} dark={dark} />
    </figure>
  );
};

const TestimonialCard = ({ testimonial }: { testimonial: LandingTestimonial }) => (
  <figure className="flex h-full flex-col gap-5 rounded-[24px] border border-border bg-card p-6">
    <Quote testimonial={testimonial} className="flex-1 text-[15px] leading-relaxed" />
    <Author testimonial={testimonial} />
  </figure>
);

const OpenedMarkets = () => {
  const { t } = useTranslation();
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {openedMarkets.map(({ domain, countries, note }) => (
        <li key={domain} className="flex min-w-0 flex-col rounded-[20px] border border-border bg-card p-4 sm:p-5">
          <span className="flex gap-1.5">
            {countries.map((code) => <CountryFlag key={code} code={code} className="h-[21px] w-7 rounded-[4px]" />)}
          </span>
          <span className="mt-3 font-display text-[17px] font-bold leading-tight text-primary sm:text-lg">
            {countries.map((code) => t(`landing.markets.countries.${code}`)).join(", ")}
          </span>
          <span className="mt-1 text-[13px] leading-snug text-muted-foreground">{domain}</span>
          {note && (
            <span className="mt-3 self-start rounded-[10px] bg-[#EEF9C8] px-2.5 py-1.5 text-[12px] font-bold leading-snug text-[#3E5406]">
              {t(`landing.markets.notes.${note}`)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

/* ─── Page ─── */
const LandingPage = () => {
  const { t } = useTranslation();

  const list = useList();
  // Mobile : la barre du bas n'apparaît qu'une fois le bouton du haut sorti de l'écran.
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);
  useEffect(() => {
    const target = heroCtaRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setShowStickyCta(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  const freeSteps = t("landing.free.steps", { returnObjects: true }) as Array<{ title: string; text: string }>;
  const billingText = useBillingCopy();
  const [annualPrice, setAnnualPrice] = useState(false);
  const inclusions = t("landing.pricing.inclusions", { returnObjects: true }) as string[];
  const faqs = t("landing.faq.items", { returnObjects: true }) as Array<{ q: string; a: string }>;
  const [petitjean, rouanet, ...otherTestimonials] = landingTestimonials;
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
          <nav aria-label={t("nav.navigation")} className="hidden items-center gap-6 whitespace-nowrap text-sm font-medium xl:flex">
            <a href="#recherche-gratuite" className="hover:underline underline-offset-4">{t("landing.nav.free")}</a>
            <a href="#method" className="hover:underline underline-offset-4">{t("landing.nav.method")}</a>
            <a href="#testimonials" className="hover:underline underline-offset-4">{t("landing.nav.testimonials")}</a>
            <a href="#pricing" className="hover:underline underline-offset-4">{t("landing.nav.pricing")}</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher variant="sidebar" />
            <Button variant="ghost" size="sm" asChild>
              <Link to="/auth" className="we-home-signin !px-2 sm:!px-3">{t("landing.nav.signIn")}</Link>
            </Button>
            <Button asChild className="hidden sm:inline-flex">
              <Link to={FREE_SEARCH_PATH}>{t("landing.cta.short")}</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
      {/* ── 1. HERO ── */}
      <section className="relative flex items-center justify-center overflow-hidden bg-[#F6EFE4]">
        {/* grid pattern */}
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg width='60' height='60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h60v60H0z' fill='none'/%3E%3Cpath d='M0 30h60M30 0v60' stroke='%23000' stroke-width='.5'/%3E%3C/svg%3E\")"
          }} />

        <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 pb-16 pt-14 sm:px-6 lg:pb-24 lg:pt-20">
        <div className={"text-center"}>
          <FadeIn>
            <Badge variant="secondary" className="mb-6 text-sm px-4 py-1.5 bg-[#EEF9C8] text-[#3E5406]">
              {t("landing.hero.badge")}
            </Badge>
          </FadeIn>
          <FadeIn delay={0.1}>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[68px] font-extrabold tracking-tight leading-[1.24] mb-6 mx-auto max-w-4xl whitespace-pre-line">
              {/* z-index : le surlignage ne doit pas passer sur les jambages de la ligne du dessus. */}
              <span className="relative z-[1]">{t("landing.hero.titleLead")}</span>{" "}
              <span className="we-home-highlight">
                {t("landing.hero.titleHighlight")}
              </span>
            </h1>
          </FadeIn>
          <FadeIn delay={0.2}>
            <p className={`text-lg sm:text-xl text-muted-foreground max-w-4xl mx-auto mb-10 leading-relaxed whitespace-pre-line`}>
              {t("landing.hero.subtitle")}
            </p>
          </FadeIn>
          <FadeIn delay={0.35}>
            <div ref={heroCtaRef} className="flex flex-col items-center justify-center gap-4">
              <FreeSearchButton />
              <p className="text-sm text-muted-foreground">{t("landing.cta.note")}</p>
            </div>
          </FadeIn>
        </div>
        {SPOT_VIDEO_ENABLED && (
          <FadeIn delay={0.25}>
            <div className="mx-auto w-full max-w-4xl"><SpotVideo /></div>
          </FadeIn>
        )}
        </div>
      </section>

      {/* ── DOMAINES CLIENTS ── */}
      <ClientsMarquee />

      {/* ── 2. PROBLÈME ── */}
      <section className="bg-card py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <FadeIn>
            <h2 className="max-w-3xl font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {t("landing.pain.title")}
            </h2>
          </FadeIn>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {painPoints.map(({ id, icon: Icon }, i) => (
              <FadeIn key={id} delay={i * 0.08} className="h-full">
                <div className="h-full rounded-[24px] bg-[#F6EFE4] p-6 sm:p-7">
                  <Icon aria-hidden="true" className="h-6 w-6 text-primary" />
                  <h3 className="mt-5 font-display text-xl font-bold leading-tight text-primary">{t(`landing.pain.items.${id}.title`)}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{t(`landing.pain.items.${id}.text`)}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3. RECHERCHE GRATUITE ── */}
      <section id="recherche-gratuite" className="scroll-mt-28 bg-[#59191F] py-20 text-[#F6EFE4] sm:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-2 lg:gap-16">
          <FadeIn className="min-w-0">
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{t("landing.free.title")}</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-[#F0DCD5]">{t("landing.free.text")}</p>
            <ol className="mt-8 space-y-5">
              {freeSteps.map((step, i) => (
                <li key={step.title} className="flex items-start gap-4">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#6E252C] font-display text-xl font-extrabold">{i + 1}</span>
                  <div>
                    <p className="font-display text-xl font-bold leading-tight">{step.title}</p>
                    <p className="mt-1 text-[15px] text-[#F0DCD5]">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-8 rounded-[20px] bg-[#6E252C] p-5">
              <p className="mb-3 font-semibold">{t("landing.free.getTitle")}</p>
              <CheckList items={list("landing.free.get")} />
            </div>
            <div className="mt-8"><FreeSearchButton /></div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#F0DCD5]">{t("landing.free.limit")}</p>
          </FadeIn>
          <FadeIn delay={0.1} className="min-w-0"><FreeSearchMock /></FadeIn>
        </div>
      </section>

      {/* ── 4. LA PLATEFORME ── */}
      <section id="method" className="scroll-mt-28 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <FadeIn>
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{t("landing.method.title")}</h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t("landing.pain.transition")}</p>
          </FadeIn>
          <FadeIn className="mt-10">
            <DashboardMock />
            <p className="mt-4 text-center text-xs text-muted-foreground">{t("landing.mocks.caption")}</p>
          </FadeIn>

          <div className="mt-14 space-y-6">
            <StageHeading id="find" />
            <div className="grid gap-4 lg:grid-cols-2">
              <FeatureCard id="importers"><ImportersMock /></FeatureCard>
              <FeatureCard id="sourcing"><SourcingMock /></FeatureCard>
            </div>
            <FadeIn>
              <article className="grid items-center gap-8 rounded-[28px] bg-[#59191F] p-5 text-[#F6EFE4] sm:p-9 lg:grid-cols-2 lg:gap-12">
                <div>
                  <h4 className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">{t("landing.blocks.opportunities.title")}</h4>
                  <p className="mt-3 text-lg text-[#F0DCD5]">{t("landing.blocks.opportunities.text")}</p>
                  <CheckList items={list("landing.blocks.opportunities.points")} className="mt-6" />
                </div>
                <OpportunitiesMock />
              </article>
            </FadeIn>
          </div>

          <div className="mt-16 space-y-6">
            <StageHeading id="contact" />
            <div className="grid gap-4 lg:grid-cols-2">
              <FeatureCard id="weekly"><WeeklyMock /></FeatureCard>
              <FeatureCard id="campaigns"><CampaignMock /></FeatureCard>
            </div>
          </div>

          <div className="mt-16 space-y-6">
            <StageHeading id="follow" />
            <FadeIn>
              <article className="rounded-[24px] border border-border bg-card p-5 sm:p-7">
                <h4 className="font-display text-[22px] font-bold leading-tight text-primary">{t("landing.blocks.crm.title")}</h4>
                <p className="mb-6 mt-2 max-w-3xl text-base leading-relaxed text-muted-foreground">{t("landing.blocks.crm.text")}</p>
                <p className="mb-6 mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">{t("landing.blocks.crm.gmail")}</p>
                <PipelineMock />
              </article>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* ── 5. QUI FAIT QUOI ── */}
      <section className="bg-card py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <FadeIn>
            <h2 className="max-w-4xl text-balance font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{t("landing.split.title")}</h2>
          </FadeIn>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <FadeIn className="h-full">
              <div className="h-full rounded-[24px] bg-[#F6EFE4] p-6 sm:p-8">
                <h3 className="font-display text-2xl font-bold leading-tight text-primary">{t("landing.split.youTitle")}</h3>
                <CheckList items={list("landing.split.you")} className="mt-5" />
              </div>
            </FadeIn>
            <FadeIn delay={0.08} className="h-full">
              <div className="h-full rounded-[24px] bg-[#EEF9C8] p-6 sm:p-8">
                <h3 className="font-display text-2xl font-bold leading-tight text-primary">{t("landing.split.weTitle")}</h3>
                <CheckList items={list("landing.split.we")} className="mt-5" />
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* ── C. COMPTEURS STATISTIQUES ── */}
      <BigStats items={bigStats} />

      {/* ── 4b. TÉMOIGNAGES ── */}
      <section id="testimonials" aria-labelledby="testimonials-title" className="scroll-mt-28 bg-[#FBF7F1] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <FadeIn>
            <h2 id="testimonials-title" className="max-w-3xl font-display text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {t("landing.testimonials.title")}
            </h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t("landing.testimonials.intro")}</p>
          </FadeIn>
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            <FadeIn className="h-full min-w-0"><FeaturedTestimonial testimonial={petitjean} dark /></FadeIn>
            <FadeIn delay={0.08} className="h-full min-w-0"><FeaturedTestimonial testimonial={rouanet} /></FadeIn>
          </div>
          {/* Mobile : défilement horizontal, pour garder une page courte. */}
          <div
            role="group"
            tabIndex={0}
            aria-label={t("landing.nav.testimonials")}
            className="we-home-scroller relative -mx-6 mt-4 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-4"
          >
            {otherTestimonials.map((testimonial) => (
              <div key={testimonial.author} className="w-[84%] shrink-0 snap-start md:w-auto">
                <TestimonialCard testimonial={testimonial} />
              </div>
            ))}
          </div>
          <FadeIn className="mt-16">
            <h3 className="font-display text-2xl font-extrabold leading-tight text-primary sm:text-3xl">{t("landing.markets.title")}</h3>
            <p className="mb-6 mt-2 max-w-3xl text-base leading-relaxed text-muted-foreground">{t("landing.testimonials.subtitle")}</p>
            <OpenedMarkets />
          </FadeIn>
        </div>
      </section>

      {/* ── D. FONDATEUR ── */}
      <section className="bg-[#59191F] py-20 text-[#F6EFE4] sm:py-24" aria-labelledby="founder-title">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 lg:grid-cols-[minmax(0,440px)_1fr] lg:gap-16">
          <FadeIn>
            <img
              src="/simon-lemonnier.webp"
              alt="Simon Lemonnier"
              width={800}
              height={900}
              loading="lazy"
              decoding="async"
              className="mx-auto aspect-[8/9] w-full max-w-[440px] rounded-[28px] object-cover"
            />
          </FadeIn>
          <FadeIn delay={0.08}>
            <h2 id="founder-title" className="font-display text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl lg:text-[44px]">
              {t("landing.punchline.two")}
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-[#F0DCD5]">
              {t("landing.punchline.founderBio")} {t("landing.punchline.founderMission")}
            </p>
            <p className="mt-6 font-display text-2xl font-bold leading-tight">Simon Lemonnier</p>
            <p className="mt-1 text-sm text-[#F0DCD5]">{t("landing.punchline.founderRole")}</p>
            <div className="mt-8"><FreeSearchButton /></div>
          </FadeIn>
        </div>
      </section>

      {/* ── 5. TARIFS ── */}
      <section id="pricing" className="py-24 scroll-mt-20">
        <div className="max-w-2xl mx-auto px-6">
          <FadeIn>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight text-center text-balance mb-4">
              {t("landing.pricing.title")}
            </h2>
            <p className="text-center text-muted-foreground text-lg mb-14">
              {t("landing.pricing.subtitle")}
            </p>
          </FadeIn>

          <FadeIn delay={0.15}>
            <Card className="border-2 border-primary">
              <CardContent className="p-5 sm:p-10">
                <div className="text-center mb-8">
                  <h3 className="text-2xl font-bold mb-2">{t("landing.pricing.planName")}</h3>
                  <div className="flex flex-wrap items-baseline justify-center gap-1">
                    <span className="font-display text-5xl font-extrabold text-primary">{annualPrice ? '1 990€' : '199€'}</span>
                    <span className="text-muted-foreground text-lg">{annualPrice ? `${billingText.tax} / ${billingText.annual.toLowerCase()}` : t("landing.pricing.priceSuffix")}</span>
                  </div>
                  {monetizationEnabled && <div className="flex justify-center gap-2 my-3">
                    <Button variant={!annualPrice ? 'default' : 'outline'} aria-pressed={!annualPrice} onClick={() => setAnnualPrice(false)}>{billingText.monthly}</Button>
                    <Button variant={annualPrice ? 'default' : 'outline'} aria-pressed={annualPrice} onClick={() => setAnnualPrice(true)}>{billingText.annual}</Button>
                  </div>}
                  <Badge variant="secondary" className="mt-3">{annualPrice ? billingText.standard : t("landing.pricing.commitment")}</Badge>
                  {annualPrice && <p className="text-sm text-muted-foreground mt-3">{billingText.annualTerms}</p>}
                </div>
                <ul className="space-y-4 mb-10">
                  {inclusions.map((item) => <li key={item} className="flex items-start gap-3">
                      <CheckCircle2 className="h-5 w-5 mt-0.5 shrink-0 text-primary" />
                      <span>{item}</span>
                    </li>)}
                </ul>
                <FreeSearchButton className="w-full" />
                <p className="mt-4 text-center text-sm text-muted-foreground">{t("landing.cta.note")}</p>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </section>

      {/* ── 6. FAQ ── */}
      <section className="py-24 bg-[#FBF7F1]">
        <div className="max-w-2xl mx-auto px-6">
          <FadeIn>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight text-center text-balance mb-12">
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
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-4">
              {t("landing.finalCta.title")}
            </h2>
            <p className="text-muted-foreground text-lg mb-10 max-w-xl mx-auto leading-relaxed">
              {t("landing.finalCta.subtitle")}
            </p>
            <FreeSearchButton />
            <p className="mt-4 text-sm text-muted-foreground">{t("landing.cta.note")}</p>
          </FadeIn>
        </div>
      </section>
      </main>

      {/* Mobile : la recherche gratuite reste accessible pendant la lecture. */}
      {showStickyCta && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-[#F6EFE4] px-4 pb-4 pt-3 sm:hidden">
          <Button asChild className="w-full text-base">
            <Link to={FREE_SEARCH_PATH}>{t("landing.cta.main")}</Link>
          </Button>
        </div>
      )}

      <footer className="border-t border-border bg-[#59191F] pb-28 pt-8 sm:pb-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-white">
          <span className="flex items-center gap-2">
            <BrandLogo variant="markCream" className="h-10 w-10" />
            {t("landing.footer.copyright")}
          </span>
          <div className="flex flex-wrap justify-center gap-6">
            <Link to="/demande-demo" className="hover:text-white hover:underline transition-colors">
              {t("landing.footer.demo")}
            </Link>
            <a href="mailto:contact@exportvins.com" className="hover:text-white hover:underline transition-colors">
              {t("landing.footer.contact")}
            </a>
            <Link to="/confidentialite" className="hover:text-white hover:underline transition-colors">
              {t("landing.footer.privacy")}
            </Link>
            <a href="#" className="hover:text-white hover:underline transition-colors">
              {t("landing.footer.legal")}
            </a>
          </div>
        </div>
      </footer>
    </div>);

};

export default LandingPage;