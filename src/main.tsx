import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import App from "./App";
import { ErrorBoundary } from "./ErrorBoundary";
import { hideSplash, initNative } from "./native/bootstrap";
import { hydrateDurableStorage } from "./native/storage";
import "./styles.css";
import "./native.css";

async function start() {
  // Restore the bag and cached catalogue from durable native storage before first render.
  await hydrateDurableStorage();
  initNative();
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  );
  hideSplash();
}

void start();
