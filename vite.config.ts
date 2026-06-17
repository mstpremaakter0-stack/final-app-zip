import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Safely load lovable-tagger only in dev mode AND only if the package is installed.
// This lets the project run in VS Code / self-hosted environments where
// `lovable-tagger` may not be available (it's a Lovable-only dev plugin).
const loadComponentTagger = () => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { componentTagger } = require("lovable-tagger");
    return componentTagger();
  } catch {
    return null;
  }
};

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "0.0.0.0",
    port: 5000,
    allowedHosts: true,
    hmr: {
      overlay: false,
    },
  },
  define: {
    // Exposed to client code as `__APP_VERSION__`. Used to tag queued
    // offline jobs so they can be detected as schema-stale after deploys.
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version || `build-${Date.now()}`),
  },
  plugins: [react(), mode === "development" && loadComponentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    // Let Vite handle chunking automatically. Manual chunks were causing
    // React to load AFTER libraries that depend on React.createContext at
    // module init time (react-leaflet, radix, etc.), producing
    // "Cannot read properties of undefined (reading 'createContext')"
    // in production. Vite's default code-splitting is safe and preserves
    // module init order via per-route dynamic imports.
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (!id.includes("node_modules")) return undefined;
          // Only isolate truly heavy, leaf libraries that DO NOT touch React at import.
          if (id.includes("jspdf") || id.includes("html2canvas")) return "pdf";
          if (id.includes("html5-qrcode")) return "qrcode";
          return undefined;
        },
      },
    },
    chunkSizeWarningLimit: 1200,
  },
}));
