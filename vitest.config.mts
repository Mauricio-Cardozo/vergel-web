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
    // Las pruebas de integración comparten la misma base y la vacían al
    // empezar cada caso: los archivos corren de a uno para no pisarse.
    fileParallelism: false,
  },
});
