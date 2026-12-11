import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Prisma no lee .env.local por su cuenta.
config({ path: ".env.local", quiet: true });
config({ quiet: true });

// Las migraciones usan la conexión directa (DIRECT_URL); la app usa el pooler.
const url = process.env.DIRECT_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  ...(url ? { datasource: { url } } : {}),
});
