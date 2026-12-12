// Selected by Vite only for --mode gmail-pilot. The generated production client is untouched.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
const url = import.meta.env.VITE_GMAIL_SUPABASE_URL;
const key = import.meta.env.VITE_GMAIL_SUPABASE_ANON_KEY;
if (url !== 'http://127.0.0.1:54321' || !key || (typeof location !== 'undefined' && location.origin !== 'http://127.0.0.1:8080')) {
  throw new Error('Gmail pilot requires the isolated local Supabase and local frontend.');
}
// Fail closed even for legacy direct fetch calls elsewhere in the application.
const originalFetch = globalThis.fetch.bind(globalThis);
if (typeof window !== 'undefined') {
  globalThis.fetch = (input, init) => {
    const requestUrl = new URL(input instanceof Request ? input.url : String(input), location.origin);
    if (!['http://127.0.0.1:54321', location.origin].includes(requestUrl.origin)) {
      return Promise.reject(new Error('External requests are blocked in the isolated Gmail pilot.'));
    }
    return originalFetch(input, init);
  };
}
export const supabase = createClient<Database>(url, key, {
  auth: { storageKey: 'wineexporters-gmail-local-auth', persistSession: true, autoRefreshToken: true },
});
