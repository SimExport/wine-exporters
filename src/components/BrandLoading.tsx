import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/BrandLogo';

/** Shared branded page loader; no change to authentication or data fetching. */
export function BrandLoading({ label, compact = false }: { label?: string; compact?: boolean }) {
  const { i18n } = useTranslation();
  const text = label ?? (i18n.language?.startsWith('en') ? 'Loading…' : 'Chargement…');
  return (
    <div role="status" aria-live="polite" className={`we-loading flex items-center justify-center bg-[#F6EFE4] text-[#2A0D10] ${compact ? 'min-h-[40vh]' : 'min-h-[100dvh]'}`}>
      <div className="flex flex-col items-center gap-5 px-6 text-center">
        <div className="relative flex h-20 w-20 items-center justify-center rounded-[24px] bg-[#59191F]">
          <BrandLogo variant="markCream" className="h-12 w-12" />
          <span aria-hidden className="absolute -inset-1 rounded-[27px] border-[3px] border-transparent border-t-[#C8F031] motion-safe:animate-spin" />
        </div>
        <span className="font-display text-lg font-bold">{text}</span>
      </div>
    </div>
  );
}
