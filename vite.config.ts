import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";
import { directoryPublicationPlugin } from './scripts/public-directory';
import { directoryPrerenderPlugin } from './scripts/directory-prerender';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: mode === 'gmail-pilot' ? "127.0.0.1" : "::",
    port: 8080,
    // Same-origin proxy keeps the HttpOnly OAuth binder usable despite Kong's local wildcard CORS.
    ...(mode === 'gmail-pilot' ? { proxy: { '/functions/v1/gmail-mailbox': { target: 'http://127.0.0.1:54321', changeOrigin: false } } } : {}),
  },
  plugins: [
    directoryPublicationPlugin(),
    react(),
    mode === 'development' &&
    componentTagger(),
    mode !== 'gmail-pilot' && mcpPlugin(),
    mode !== 'gmail-pilot' && directoryPrerenderPlugin(),
  ].filter(Boolean),
  resolve: {
    alias: [
      ...(mode === 'gmail-pilot' ? [{ find: '@/integrations/supabase/client', replacement: path.resolve(__dirname, './src/integrations/supabase/gmail-pilot-client.ts') }] : []),
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
}));
