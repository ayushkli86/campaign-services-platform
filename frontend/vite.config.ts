import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_DEV_API_PROXY || "http://127.0.0.1:8000";

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Split heavy vendor libraries so they cache independently of app code.
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "vendor-react";
            if (/node_modules\/(motion|motion-dom|motion-utils|framer-motion)\//.test(id)) return "vendor-motion";
            if (id.includes("node_modules/@tanstack/")) return "vendor-query";
            return undefined;
          },
        },
      },
    },
    server: {
      proxy: {
        // Keep API calls on the Vite origin while forwarding them to FastAPI.
        // Without this, Vite's SPA fallback returns index.html for /api requests.
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
