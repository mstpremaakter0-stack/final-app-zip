import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./i18n";
import { registerServiceWorker } from "./lib/registerSW";
import { initDynamicManifest } from "./lib/dynamicManifest";

// Inject role-specific PWA manifest BEFORE first paint so the browser's
// install prompt picks up the correct name / icon / start_url.
initDynamicManifest();

createRoot(document.getElementById("root")!).render(<App />);
registerServiceWorker();
