import { useTranslation } from 'react-i18next';
import { SEO } from '@/components/SEO';
import PublicLayout from '@/components/resources/PublicLayout';

type PrivacySection = { title: string; paragraphs: string[]; bullets?: string[] };

export default function PrivacyPolicy() {
  const { t } = useTranslation();
  const sections = (t('privacyPolicy.sections', { returnObjects: true }) as PrivacySection[]) || [];

  return (
    <PublicLayout>
      <SEO title={t('privacyPolicy.title')} description={t('privacyPolicy.description')} path="/confidentialite" />
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <header>
          <h1 className="font-display text-3xl font-extrabold leading-tight text-primary sm:text-4xl">{t('privacyPolicy.title')}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t('privacyPolicy.date')}</p>
        </header>

        {sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="font-display text-2xl font-semibold text-primary">{section.title}</h2>
            <div className="mt-4 space-y-3">
              {section.paragraphs.map((paragraph) => <p key={paragraph} className="leading-relaxed text-muted-foreground">{paragraph}</p>)}
            </div>
            {section.bullets && <ul className="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-muted-foreground">{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
          </section>
        ))}

        <section className="mt-10">
          <h2 className="font-display text-2xl font-semibold text-primary">{t('privacyPolicy.analyticsTitle')}</h2>
          <div className="mt-4 space-y-3 leading-relaxed text-muted-foreground">
            <p>{t('privacyPolicy.analyticsBody')}</p>
            <p>{t('privacyPolicy.analyticsRecords')}</p>
            <p>{t('privacyPolicy.analyticsClicks')}</p>
            <p>{t('privacyPolicy.analyticsBasic')}</p>
            <p>{t('privacyPolicy.analyticsRetention')}</p>
            <p>
              {t('privacyPolicy.lovablePrivacyPrefix')}
              <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">{t('privacyPolicy.lovablePrivacyLink')}</a>
              {t('privacyPolicy.lovablePrivacySuffix')}
            </p>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl font-semibold text-primary">{t('privacyPolicy.hostingTitle')}</h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">{t('privacyPolicy.hostingBody')}</p>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl font-semibold text-primary">{t('privacyPolicy.permissionsTitle')}</h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">{t('privacyPolicy.permissionsBody')}</p>
          <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block font-medium text-primary underline underline-offset-2">{t('privacyPolicy.permissionsLink')}</a>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl font-semibold text-primary">{t('privacyPolicy.contactTitle')}</h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">{t('privacyPolicy.contactBody')}</p>
          <a href="mailto:simon@exportvins.fr" className="mt-3 inline-block font-medium text-primary underline underline-offset-2">{t('privacyPolicy.contactLink')}</a>
        </section>
      </div>
    </PublicLayout>
  );
}
