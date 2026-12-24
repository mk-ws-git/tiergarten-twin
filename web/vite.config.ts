import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // relative paths, so the build works in any folder on any host
  plugins: [react()],
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 1500 }, // MapLibre itself is about 1 MB
});
