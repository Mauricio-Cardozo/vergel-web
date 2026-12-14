import { defineArrayMember, defineField, defineType } from "sanity";
import { DEFAULT_DELIVERY_AREA, NEIGHBORHOOD_MAX_LENGTH } from "../../lib/checkout/delivery-area";
import { isValidCuit } from "../../lib/legal/cuit";

// Documento único con los datos del negocio. Nada de esto va escrito en el código.
export const SITE_SETTINGS_ID = "siteSettings";

export const siteSettingsSchema = defineType({
  name: "siteSettings",
  title: "Configuración del sitio",
  type: "document",
  groups: [
    { name: "negocio", title: "Negocio", default: true },
    { name: "envios", title: "Envíos" },
    { name: "legales", title: "Datos legales" },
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
      title: "Correo de contacto",
      description:
        "Se muestra en los términos y en la política de privacidad para consultas, reclamos, arrepentimientos y pedidos sobre datos personales.",
      type: "string",
      group: ["negocio", "legales"],
      validation: (rule) => rule.email(),
    }),
    // Datos del vendedor que la ley pide mostrar en el sitio. Si falta alguno, las
    // páginas legales muestran "Dato a completar": nunca se inventan.
    defineField({
      name: "legalName",
      title: "Razón social",
      description: "Nombre legal del titular del comercio (persona o sociedad), como figura en ARCA.",
      type: "string",
      group: "legales",
      validation: (rule) => rule.max(120),
    }),
    defineField({
      name: "cuit",
      title: "CUIT",
      description: "11 números, con o sin guiones.",
      type: "string",
      group: "legales",
      validation: (rule) =>
        rule.custom((value) =>
          !value || isValidCuit(value) ? true : "Revisá el CUIT: tiene que tener 11 números y el dígito verificador correcto.",
        ),
    }),
    defineField({
      name: "taxCondition",
      title: "Condición frente al IVA",
      type: "string",
      group: "legales",
      initialValue: "Responsable inscripto",
      options: { list: ["Responsable inscripto", "Responsable monotributo", "Exento"] },
    }),
    defineField({
      name: "legalAddress",
      title: "Domicilio legal",
      description: "Domicilio fiscal o legal del titular. Puede ser distinto del local.",
      type: "string",
      group: "legales",
      validation: (rule) => rule.max(160),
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
      name: "deliveryArea",
      title: "Zona de envíos",
      description:
        "Hasta dónde llegan los envíos a domicilio. En el carrito se muestra «Solo hacemos envíos dentro de …» y el cliente tiene que confirmarlo.",
      type: "string",
      group: "envios",
      initialValue: DEFAULT_DELIVERY_AREA,
      validation: (rule) => rule.required().max(60),
    }),
    defineField({
      name: "deliveryNeighborhoods",
      title: "Barrios con envío",
      description:
        "Opcional. Si cargás barrios, para pedir envío el cliente tiene que elegir uno de esta lista. Si la dejás vacía, no se pide barrio.",
      type: "array",
      group: "envios",
      of: [
        defineArrayMember({
          type: "string",
          validation: (rule) => rule.required().max(NEIGHBORHOOD_MAX_LENGTH),
        }),
      ],
      options: { layout: "tags" },
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: "shippingZone",
      title: "Zona de envío (campo viejo)",
      description: "Ya no se usa: cargá la zona en «Zona de envíos».",
      type: "string",
      group: "envios",
      deprecated: { reason: "Reemplazado por «Zona de envíos»." },
      readOnly: true,
      hidden: ({ value }) => !value,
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
