export const WINE_PARIS_2027 = 'wine_paris_2027';

export interface WineParisFilters {
  region: string;
  product: string;
  culture: string;
  price: string;
}

export const EMPTY_WINE_PARIS_FILTERS: WineParisFilters = {
  region: '',
  product: '',
  culture: '',
  price: '',
};

export function hasWineParis2027(tradeShows: unknown): boolean {
  return Array.isArray(tradeShows) && tradeShows.includes(WINE_PARIS_2027);
}

export function wineParisFilterPayload(filters: WineParisFilters): Record<string, string> {
  return Object.fromEntries(
    Object.entries(filters).flatMap(([key, value]) => {
      const trimmed = value.trim();
      return trimmed ? [[key, trimmed]] : [];
    }),
  );
}

export interface WineParisPreference {
  region: string[];
  product: string[];
  price: string[];
  culture: string[];
  volume: string[];
  activity: string[];
}

function preferenceValues(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return [...new Set(values.flatMap(item => {
    if (typeof item === 'string') return [item.trim()];
    if (typeof item === 'number' && Number.isFinite(item)) return [String(item)];
    return [];
  }).filter(Boolean))];
}

export function mapWineParisPreferences(payload: unknown): WineParisPreference[] {
  if (!Array.isArray(payload)) return [];
  return payload.flatMap(entry => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
    const raw = entry as Record<string, unknown>;
    const preference: WineParisPreference = {
      region: preferenceValues(raw.region),
      product: preferenceValues(raw.product),
      price: preferenceValues(raw.price),
      culture: preferenceValues(raw.culture),
      volume: preferenceValues(raw.volume),
      activity: preferenceValues(raw.activity),
    };
    return Object.values(preference).some(values => values.length > 0) ? [preference] : [];
  });
}

export interface WineParisPreferencesRepository {
  load: (contactId: string, signal: AbortSignal) => Promise<WineParisPreference[]>;
}

export const wineParisPreferencesRepository: WineParisPreferencesRepository = {
  async load(contactId, signal) {
    // Lazy import keeps the mapping helpers usable without Supabase env vars.
    const { supabase } = await import('@/integrations/supabase/client');
    const { data, error } = await (supabase.rpc as any)('wp27_preferences', { _contact: contactId }).abortSignal(signal);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (error) throw error;
    return mapWineParisPreferences(data);
  },
};
