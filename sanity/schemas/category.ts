import { defineField, defineType } from "sanity";

export const categorySchema = defineType({
  name: "category",
  title: "Categorías",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Nombre",
      type: "string",
      validation: (rule) => rule.required().max(40),
    }),
    defineField({
      name: "slug",
      title: "Dirección en la web",
      type: "slug",
      options: { source: "name", maxLength: 60 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "order",
      title: "Orden en el menú",
      description: "Los números más chicos van primero.",
      type: "number",
      initialValue: 100,
      validation: (rule) => rule.integer().min(0),
    }),
  ],
  orderings: [{ title: "Orden en el menú", name: "orden", by: [{ field: "order", direction: "asc" }] }],
  preview: { select: { title: "name", subtitle: "slug.current" } },
});
