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
    host: "::",
    port: 8080,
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
