import { defineArrayMember, defineField, defineType } from "sanity";

// El contenido del producto vive en Sanity; precio y stock vienen del
// sistema de gestión y se unen por SKU.
export const DIET_TAGS = [
  { title: "Vegano", value: "vegano" },
  { title: "Sin TACC", value: "sin-tacc" },
  { title: "Orgánico", value: "organico" },
  { title: "Natural", value: "natural" },
  { title: "Sin azúcar agregada", value: "sin-azucar" },
  { title: "Alto en proteína", value: "proteina" },
  { title: "Artesanal", value: "artesanal" },
  { title: "Producto local", value: "local" },
] as const;

export const productSchema = defineType({
  name: "product",
  title: "Productos",
  type: "document",
  fields: [
    defineField({
      name: "sku",
      title: "SKU (código del sistema de gestión)",
      description: "Tiene que ser igual al código del sistema del local. No se repite.",
      type: "string",
      validation: (rule) =>
        rule
          .required()
          .regex(/^[A-Za-z0-9._-]{1,40}$/, { name: "código" })
          .custom(async (sku, context) => {
            if (!sku) return true;
            const id = context.document?._id.replace(/^drafts\./, "");
            const client = context.getClient({ apiVersion: "2026-12-10" });
            const repetidos = await client.fetch<number>(
              'count(*[_type == "product" && sku == $sku && !(_id in [$id, "drafts." + $id])])',
              { sku, id },
            );
            return repetidos === 0 ? true : "Ya hay otro producto con este SKU";
          }),
    }),
    defineField({
      name: "name",
      title: "Nombre",
      type: "string",
      validation: (rule) => rule.required().max(80),
    }),
    defineField({
      name: "slug",
      title: "Dirección en la web",
      type: "slug",
      options: { source: "name", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "category",
      title: "Categoría",
      type: "reference",
      to: [{ type: "category" }],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "description",
      title: "Descripción",
      type: "text",
      rows: 4,
      validation: (rule) => rule.max(600),
    }),
    defineField({
      name: "image",
      title: "Foto principal",
      description: "Cuadrada o 4:5. Marcá el punto de interés para que no se recorte el producto.",
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Texto alternativo",
          description: "Qué se ve en la foto, para personas que usan lector de pantalla.",
          type: "string",
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "gallery",
      title: "Más fotos",
      type: "array",
      of: [
        defineArrayMember({
          type: "image",
          options: { hotspot: true },
          fields: [defineField({ name: "alt", title: "Texto alternativo", type: "string" })],
        }),
      ],
    }),
    defineField({
      name: "presentation",
      title: "Presentación",
      description: "Ej.: 250 g, 1 L, por kilo.",
      type: "string",
    }),
    defineField({
      name: "tags",
      title: "Etiquetas",
      type: "array",
      of: [defineArrayMember({ type: "string" })],
      options: { list: [...DIET_TAGS], layout: "grid" },
    }),
    defineField({
      name: "isNew",
      title: "Mostrar como novedad",
      type: "boolean",
      initialValue: false,
    }),
    defineField({
      name: "hidden",
      title: "Ocultar de la tienda",
      type: "boolean",
      initialValue: false,
    }),
  ],
  preview: {
    select: { title: "name", subtitle: "sku", media: "image" },
  },
});
