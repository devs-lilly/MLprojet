import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import mdx from "@mdx-js/rollup";

export default defineConfig({
  plugins: [{ enforce: "pre", ...mdx() }, react({ include: /\.(mdx|tsx|ts|jsx|js)$/ })],
  server: { port: 5173, proxy: { "/api": { target: `http://127.0.0.1:${process.env.VITE_API_PORT ?? 8000}`, ws: true } } },
  test: { environment: "node" },
});
