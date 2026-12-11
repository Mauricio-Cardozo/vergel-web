import { defineArrayMember, defineField, defineType } from "sanity";

// Documento único con los datos del negocio. Nada de esto va escrito en el código.
export const SITE_SETTINGS_ID = "siteSettings";

export const siteSettingsSchema = defineType({
  name: "siteSettings",
  title: "Configuración del sitio",
  type: "document",
  groups: [
    { name: "negocio", title: "Negocio", default: true },
    { name: "envios", title: "Envíos" },
    { name: "portada", title: "Portada" },
  ],
  fields: [
    defineField({
      name: "businessName",
      title: "Nombre del negocio",
      type: "string",
      group: "negocio",
      initialValue: "Vergel",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "address",
      title: "Dirección",
      type: "string",
      group: "negocio",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "addressReference",
      title: "Referencia de la dirección",
      description: "Ej.: entre Belgrano y Mariano Moreno.",
      type: "string",
      group: "negocio",
    }),
    defineField({
      name: "city",
      title: "Ciudad",
      type: "string",
      group: "negocio",
      initialValue: "Corrientes Capital",
    }),
    defineField({
      name: "whatsapp",
      title: "WhatsApp",
      description: "Solo números, con código de país y sin 0 ni 15. Ej.: 5493794000000.",
      type: "string",
      group: "negocio",
      validation: (rule) => rule.required().regex(/^\d{10,15}$/, { name: "número" }),
    }),
    defineField({
      name: "email",
      title: "Correo",
      type: "string",
      group: "negocio",
      validation: (rule) => rule.email(),
    }),
    defineField({
      name: "instagram",
      title: "Usuario de Instagram",
      description: "Sin @. Ej.: vergel.almacen",
      type: "string",
      group: "negocio",
    }),
    defineField({
      name: "openingHours",
      title: "Horarios",
      type: "array",
      group: "negocio",
      of: [
        defineArrayMember({
          type: "object",
          name: "openingHoursRow",
          fields: [
            defineField({ name: "days", title: "Días", type: "string", validation: (r) => r.required() }),
            defineField({ name: "hours", title: "Horario", type: "string", validation: (r) => r.required() }),
            defineField({
              name: "note",
              title: "Aclaración",
              description: "Ej.: a confirmar.",
              type: "string",
            }),
          ],
          preview: { select: { title: "days", subtitle: "hours" } },
        }),
      ],
    }),
    defineField({
      name: "shippingZone",
      title: "Zona de envío",
      type: "string",
      group: "envios",
    }),
    defineField({
      name: "shippingCost",
      title: "Costo de envío ($)",
      type: "number",
      group: "envios",
      validation: (rule) => rule.min(0),
    }),
    defineField({
      name: "freeShippingThreshold",
      title: "Envío gratis desde ($)",
      description: "Dejalo vacío si no hay envío gratis.",
      type: "number",
      group: "envios",
      validation: (rule) => rule.min(0),
    }),
    defineField({
      name: "heroTitle",
      title: "Título de la portada",
      type: "string",
      group: "portada",
      initialValue: "Hola, vecindario",
    }),
    defineField({
      name: "heroSubtitle",
      title: "Bajada de la portada",
      type: "text",
      rows: 2,
      group: "portada",
      initialValue: "Fresco, natural y local.",
    }),
    defineField({
      name: "banners",
      title: "Avisos de la portada",
      type: "array",
      group: "portada",
      of: [
        defineArrayMember({
          type: "object",
          name: "banner",
          fields: [
            defineField({ name: "title", title: "Título", type: "string", validation: (r) => r.required().max(60) }),
            defineField({ name: "text", title: "Texto", type: "string", validation: (r) => r.max(140) }),
            defineField({ name: "active", title: "Visible", type: "boolean", initialValue: true }),
          ],
          preview: { select: { title: "title", subtitle: "text" } },
        }),
      ],
    }),
  ],
  preview: { prepare: () => ({ title: "Configuración del sitio" }) },
});
