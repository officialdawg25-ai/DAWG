import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

// `vite build --mode native` produces the static bundle that Capacitor ships inside
// the iOS/Android apps (dist-native/). The default build is the Cloudflare deployment.
export default defineConfig(({ mode }) => {
  const native = mode === "native";
  return {
    plugins: native ? [react()] : [react(), cloudflare()],
    build: native ? { outDir: "dist-native", emptyOutDir: true, target: ["es2022", "safari15", "chrome100"] } : undefined,
  };
});
