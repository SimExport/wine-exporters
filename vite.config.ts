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
    mcpPlugin(),
    directoryPrerenderPlugin(),
  ].filter(Boolean),
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
}));
