import { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Presentation only: accepts an ISO-3166 alpha-2 code or an existing flag emoji.
 * The country label remains visible if the SVG cannot be loaded.
 */
export function CountryFlag({ code, emoji, className }: { code?: string | null; emoji?: string | null; className?: string }) {
  const points = Array.from(emoji ?? '').map(c => c.codePointAt(0) ?? 0);
  const fromEmoji = points.length === 2 && points.every(p => p >= 0x1f1e6 && p <= 0x1f1ff)
    ? points.map(p => String.fromCharCode(65 + p - 0x1f1e6)).join('')
    : '';
  const iso = (code || fromEmoji).trim().toLowerCase();
  const [failed, setFailed] = useState('');
  if (!/^[a-z]{2}$/.test(iso)) return <Globe2 aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />;
  if (failed === iso) return (
    <span aria-hidden className="inline-flex h-3.5 w-5 shrink-0 items-center justify-center rounded-sm border border-border bg-muted text-[9px] font-semibold text-muted-foreground">{iso.toUpperCase()}</span>
  );
  return <img
    src={`https://flagcdn.com/${iso}.svg`}
    alt=""
    aria-hidden
    width={20}
    height={15}
    loading="lazy"
    decoding="async"
    referrerPolicy="no-referrer"
    onError={() => setFailed(iso)}
    className={cn("inline-block h-[15px] w-5 shrink-0 rounded-[2px] object-contain", className)}
  />;
}
