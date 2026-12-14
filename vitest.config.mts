import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // En las pruebas no hay límite entre servidor y cliente.
      "server-only": fileURLToPath(new URL("./test/empty-module.ts", import.meta.url)),
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Con base real todas las pruebas comparten la misma base y la vacían
    // antes de cada caso: los archivos corren de a uno para no pisarse.
    fileParallelism: !process.env.TEST_DATABASE_URL,
  },
});
