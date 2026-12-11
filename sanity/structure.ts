import type { StructureResolver } from "sanity/structure";
import { SITE_SETTINGS_ID } from "./schemas/siteSettings";

// Menú del Studio: la configuración aparece como un solo documento.
export const structure: StructureResolver = (S) =>
  S.list()
    .title("Vergel")
    .items([
      S.listItem()
        .title("Configuración del sitio")
        .id(SITE_SETTINGS_ID)
        .child(S.document().schemaType("siteSettings").documentId(SITE_SETTINGS_ID)),
      S.divider(),
      S.documentTypeListItem("product").title("Productos"),
      S.documentTypeListItem("category").title("Categorías"),
    ]);
