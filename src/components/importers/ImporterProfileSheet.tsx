import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Mail, Phone, MapPin, X, Loader2, AlertCircle, Globe, UserPlus, Check, CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { COUNTRIES } from '@/components/importers/country-data';
import { getCountryFlag } from '@/lib/country-flag';
import { CountryFlag } from '@/components/CountryFlag';
import { safeWebsiteUrl } from '@/lib/website-url';
import { importerProfileRepository, cleanValues, descriptionFor, hasReliableDescription, additionalProfileEmails, type ImporterContact, type ImporterProfileRepository, type ImporterProfileResult } from '@/lib/importer-profile';
import { splitEmails } from '@/lib/contact-emails';
import { hasWineParis2027, wineParisPreferencesRepository, type WineParisPreference, type WineParisPreferencesRepository } from '@/lib/wine-paris-2027';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3 rounded-[22px] border border-border bg-card p-5"><h3 className="font-display text-[22px] font-bold text-primary">{title}</h3>{children}</section>;
}
function Values({ label, values }: { label: string; values?: string[] }) {
  const items = cleanValues(values);
  if (!items.length) return null;
  return <div><h4 className="mb-2 text-sm font-medium text-muted-foreground">{label}</h4><ul className="flex flex-wrap gap-2">{items.map(v => <li key={v} className="rounded-full bg-muted px-3 py-1 text-sm leading-6">{v}</li>)}</ul></div>;
}
function SourceLink({ url, label }: { url?: string | null; label: string }) {
  const safe = safeWebsiteUrl(url);
  if (!safe) return null;
  return <a href={safe} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"><ExternalLink className="h-3.5 w-3.5 shrink-0" /><span className="break-all">{label}</span></a>;
}

export function ImporterProfileSheet({ contact, onClose, repository = importerProfileRepository, crmAction, wineParisRepository = wineParisPreferencesRepository }: {
  contact: ImporterContact | null; onClose: () => void; repository?: ImporterProfileRepository;
  crmAction?: { state: 'idle' | 'adding' | 'added'; onAdd: () => void };
  wineParisRepository?: WineParisPreferencesRepository;
}) {
  const { t, i18n } = useTranslation();
  const [result, setResult] = useState<ImporterProfileResult | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [descExpanded, setDescExpanded] = useState(false);
  const [wineParisPreferences, setWineParisPreferences] = useState<WineParisPreference[]>([]);
  const [wineParisLoading, setWineParisLoading] = useState(false);
  const [wineParisError, setWineParisError] = useState(false);
  const [wineParisRetry, setWineParisRetry] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contactId = contact?.id;
  const isWineParis2027 = hasWineParis2027(contact?.trade_shows);
  useEffect(() => {
    setResult(null); setError(false); setDescExpanded(false); scrollRef.current?.scrollTo(0, 0);
    if (!contactId) return;
    const controller = new AbortController();
    repository.load(contactId, controller.signal).then(value => {
      if (!controller.signal.aborted) setResult(value);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [contactId, repository, retry]);
  useEffect(() => {
    setWineParisPreferences([]);
    setWineParisError(false);
    if (!contactId || !isWineParis2027) {
      setWineParisLoading(false);
      return;
    }
    const controller = new AbortController();
    setWineParisLoading(true);
    wineParisRepository.load(contactId, controller.signal).then(value => {
      if (!controller.signal.aborted) setWineParisPreferences(value);
    }).catch(() => {
      if (!controller.signal.aborted) setWineParisError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setWineParisLoading(false);
    });
    return () => controller.abort();
  }, [contactId, isWineParis2027, wineParisRepository, wineParisRetry]);
  const data = result?.status === 'ready' ? result.data : null;
  const enrichment = data?.enrichment ?? null;
  const description = descriptionFor(enrichment, i18n.language);
  // Factual excerpt: a faithful prefix of the stored text, with access to the
  // full text when it is long. Nothing is rewritten or generated.
  const DESC_EXCERPT = 600;
  const descIsLong = description.text.length > DESC_EXCERPT;
  const descShown = descExpanded || !descIsLong ? description.text : `${description.text.slice(0, DESC_EXCERPT).trimEnd()}…`;
  const country = COUNTRIES.find(c => [c.name, c.englishName, ...(c.dbAliases ?? [])].some(n => n.toLowerCase() === contact?.country.toLowerCase()));
  const countryLabel = country ? (i18n.language.startsWith('en') ? country.englishName : country.name) : contact?.country;
  const address = contact?.full_address || (contact?.street && contact.city && contact.postal_code ? `${contact.street}, ${contact.postal_code} ${contact.city}, ${countryLabel}` : contact?.city ? `${contact.city}, ${countryLabel}` : contact?.Address);
  const people = data?.people.filter(p => p.full_name?.trim()) ?? [];
  const emails = data ? additionalProfileEmails(data, contact?.email) : [];
  const confidenceLabel = (value: string) => t(`importerProfile.${({ high: 'confidenceHigh', medium: 'confidenceMedium', low: 'confidenceLow' } as Record<string, string>)[value] ?? 'confidenceUnknown'}`);
  const name = contact?.company_name || t('importerProfile.unnamed');
  const hasOrigins = enrichment && cleanValues([...(enrichment.wine_origins ?? []), ...(enrichment.wine_regions ?? []), ...(enrichment.wine_appellations ?? [])]).length > 0;
  const hasStyles = enrichment && cleanValues([...(enrichment.wine_styles ?? []), ...(enrichment.wine_specialties ?? [])]).length > 0;
  return <Dialog.Root open={Boolean(contact)} onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/20 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
      <Dialog.Content aria-describedby={undefined} className="importer-profile-panel fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden border-l border-border bg-background shadow-xl data-[state=open]:animate-in data-[state=open]:slide-in-from-right motion-reduce:animate-none">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-3 sm:px-10"><span className="text-sm font-medium text-muted-foreground">{t('importerProfile.title')}</span><Dialog.Close asChild><Button variant="ghost" size="icon" aria-label={t('importerProfile.close')} title={t('importerProfile.close')}><X /></Button></Dialog.Close></div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-14 pt-5 sm:px-6 sm:pt-6">
          <header className="mb-5 space-y-5 rounded-[26px] border border-border bg-card p-5 sm:p-6">
            <div className="space-y-3"><p className="flex items-center gap-2 text-sm text-muted-foreground"><CountryFlag emoji={getCountryFlag(contact?.country)} />{countryLabel}</p><Dialog.Title className="break-words font-display text-3xl font-extrabold leading-tight tracking-tight text-primary sm:text-[40px]">{name}</Dialog.Title><div className="flex flex-wrap gap-2">{hasReliableDescription(enrichment) && <Badge variant="outline" className="border-transparent bg-[#EEF9C8] text-[#3E5406]">{t('importerProfile.enriched')}</Badge>}{isWineParis2027 && <Badge variant="outline" className="gap-1.5 border-transparent bg-[#F6EFE4] text-primary"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{t('importerProfile.wineParis2027.badge')}</Badge>}</div></div>
            <dl className="space-y-3 text-base leading-7">
              {contact?.email && <div className="flex items-start gap-3"><dt className="pt-1 text-muted-foreground"><Mail className="h-4 w-4" /><span className="sr-only">{t('importerProfile.email')}</span></dt><dd className="min-w-0 space-y-1 break-all">{splitEmails(contact.email).map(email => <a key={email} className="block text-primary hover:underline" href={`mailto:${email}`}>{email}</a>)}</dd></div>}
              {contact?.phone && <div className="flex items-start gap-3"><dt className="pt-1 text-muted-foreground"><Phone className="h-4 w-4" /><span className="sr-only">{t('importerProfile.phone')}</span></dt><dd><a className="hover:underline" href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.phone}</a></dd></div>}
              {address && <div className="flex items-start gap-3"><dt className="pt-1 text-muted-foreground"><MapPin className="h-4 w-4" /><span className="sr-only">{t('importerProfile.address')}</span></dt><dd className="min-w-0 break-words">{address}</dd></div>}
              {safeWebsiteUrl(contact?.website_url) && <div className="flex items-start gap-3"><dt className="pt-1 text-muted-foreground"><Globe className="h-4 w-4" /><span className="sr-only">{t('importerProfile.website')}</span></dt><dd className="min-w-0"><SourceLink url={contact?.website_url} label={contact?.website_url?.replace(/^https?:\/\/(www\.)?/, '') ?? ''} /></dd></div>}
              {[['Facebook', contact?.Facebook], ['Instagram', contact?.Instagram], ['LinkedIn', contact?.LinkedIn]].filter(([, url]) => safeWebsiteUrl(url)).map(([label, url]) => <div key={label}><SourceLink url={url} label={label ?? ''} /></div>)}
            </dl>
            {crmAction && <div className="pt-2">
              <Button
                variant={crmAction.state === 'added' ? 'secondary' : 'outline'}
                disabled={crmAction.state !== 'idle'}
                onClick={crmAction.onAdd}
              >
                {crmAction.state === 'adding' ? <Loader2 className="h-4 w-4 animate-spin" /> : crmAction.state === 'added' ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                <span className="ml-2">{crmAction.state === 'added' ? t('importerProfile.crmAdded') : t('importerProfile.crmAdd')}</span>
              </Button>
            </div>}
          </header>
          {isWineParis2027 && (wineParisLoading || wineParisError || wineParisPreferences.length > 0) && <Section title={t('importerProfile.wineParis2027.title')}>
            {wineParisLoading ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('importerProfile.wineParis2027.loading')}</p> : wineParisError ? <div role="alert" className="space-y-3"><p className="text-sm text-muted-foreground">{t('importerProfile.wineParis2027.error')}</p><Button variant="outline" size="sm" onClick={() => setWineParisRetry(value => value + 1)}>{t('importerProfile.retry')}</Button></div> : <div className="space-y-5">{wineParisPreferences.map((preference, index) => <div key={index} className="space-y-4 border-b border-border pb-5 last:border-b-0 last:pb-0">
              <Values label={t('importerProfile.wineParis2027.regions')} values={preference.region} />
              <Values label={t('importerProfile.wineParis2027.products')} values={preference.product} />
              <Values label={t('importerProfile.wineParis2027.price')} values={preference.price} />
              <Values label={t('importerProfile.wineParis2027.cultures')} values={preference.culture} />
              <Values label={t('importerProfile.wineParis2027.volume')} values={preference.volume} />
              <Values label={t('importerProfile.wineParis2027.activity')} values={preference.activity} />
            </div>)}</div>}
          </Section>}
          <div aria-live="polite">
            {!result && !error && <div className="space-y-8"><div role="status" className="flex items-center gap-3 border-t border-border py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('importerProfile.loading')}</div><Section title={t('importerProfile.contacts')}><p role="status" className="text-sm text-muted-foreground">{t('importerProfile.peopleLoading')}</p></Section></div>}
            {error && <div role="alert" className="space-y-3 border-t border-border py-8"><p className="flex items-center gap-2 text-sm text-muted-foreground"><AlertCircle className="h-4 w-4 shrink-0" />{t('importerProfile.error')}</p><Button variant="outline" onClick={() => setRetry(v => v + 1)}>{t('importerProfile.retry')}</Button></div>}
            {result?.status === 'not-connected' && <p className="border-t border-border py-7 text-sm leading-6 text-muted-foreground">{t('importerProfile.notConnected')}</p>}
            {result?.status === 'restricted' && <p className="border-t border-border py-7 text-sm leading-6 text-muted-foreground">{t('importerProfile.restricted')}</p>}
          </div>
          {data && <div className="space-y-4">
            {description.text && <Section title={t('importerProfile.about')}>
              {description.language !== (i18n.language.startsWith('en') ? 'en' : 'fr') && <p className="text-xs text-muted-foreground">{t('importerProfile.originalLanguage', { language: t(`importerProfile.${description.language === 'en' ? 'english' : 'french'}`) })}</p>}
              <div lang={description.language} className="space-y-4 text-[15px] leading-7">{descShown.split(/\n\s*\n/).map((paragraph, index) => <p key={index} className="whitespace-pre-wrap break-words">{paragraph}</p>)}</div>
              {descIsLong && <Button variant="link" className="h-auto p-0" onClick={() => setDescExpanded(v => !v)}>{descExpanded ? t('importerProfile.readLess') : t('importerProfile.readMore')}</Button>}
            </Section>}
            {hasOrigins && <Section title={t('importerProfile.origins')}><Values label={t('importerProfile.countries')} values={enrichment?.wine_origins} /><Values label={t('importerProfile.regions')} values={enrichment?.wine_regions} /><Values label={t('importerProfile.appellations')} values={enrichment?.wine_appellations} /></Section>}
            {hasStyles && <Section title={t('importerProfile.styles')}><Values label={t('importerProfile.wineStyles')} values={enrichment?.wine_styles} /><Values label={t('importerProfile.specialties')} values={enrichment?.wine_specialties} /></Section>}
            <Section title={t('importerProfile.contacts')}>{people.length > 0 ? <ul className="space-y-3">{people.map(p => <li key={p.id} className="space-y-2 rounded-2xl border border-border bg-muted p-4"><p className="break-words text-base font-medium">{p.full_name}</p>{p.job_title && <p className="break-words text-sm text-muted-foreground">{p.job_title}</p>}{p.business_email && <a href={`mailto:${p.business_email}`} className="block break-all text-primary hover:underline">{p.business_email}</a>}{p.business_phone && <a href={`tel:${p.business_phone.replace(/[^+\d]/g, '')}`} className="block break-words hover:underline">{p.business_phone}</a>}<div className="flex flex-wrap gap-x-5 gap-y-2"><SourceLink url={p.linkedin_url} label="LinkedIn" /></div><p className="text-xs text-muted-foreground">{t('importerProfile.confidence')} : {confidenceLabel(p.confidence)}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('importerProfile.peopleEmpty')}</p>}</Section>
            {cleanValues(enrichment?.featured_producers).length > 0 && <Section title={t('importerProfile.producers')}><ul className="space-y-2 text-base leading-7">{cleanValues(enrichment?.featured_producers).map(v => <li key={v}>{v}</li>)}</ul></Section>}
            {cleanValues(enrichment?.distribution_channels).length > 0 && <Section title={t('importerProfile.channels')}><ul className="space-y-2 text-base leading-7">{cleanValues(enrichment?.distribution_channels).map(v => <li key={v}>{v}</li>)}</ul></Section>}
            <Section title={t('importerProfile.emails')}>{emails.length > 0 ? <ul className="space-y-5">{emails.map(e => <li key={e.id} className="space-y-1"><a href={`mailto:${e.email}`} className="block break-all text-primary hover:underline">{e.email}</a>{e.email_purpose && <p className="break-words text-sm text-muted-foreground">{e.email_purpose}</p>}<p className="text-xs text-muted-foreground">{t('importerProfile.confidence')} : {confidenceLabel(e.confidence)}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('importerProfile.emailsEmpty')}</p>}</Section>
          </div>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
