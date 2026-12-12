import { defineConfig } from "vitest/config";
import { resolve } from "node:path";
export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
      "server-only": resolve(__dirname, "src/test/stubs/server-only.ts"),
    },
  },
  test: { environment: "node", include: ["src/test/**/*.test.ts"] },
});
