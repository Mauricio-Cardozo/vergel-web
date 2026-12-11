# Backlog de la tienda Vergel

Organización del trabajo de la tienda online de Vergel (dietética de Corrientes, responsable inscripto).
Se actualiza a medida que avanzamos: marcá `[x]` lo terminado y cambiá el estado de cada historia.

- **Repo:** fork `Mauricio-Cardozo/vergel-web` (upstream: `Gustavo-Gabutti/vergel-web`).
- **Stack:** Next.js 16 (App Router) + TypeScript + Tailwind + Sanity + PostgreSQL en Supabase + Prisma + zod + Mercado Pago Checkout Pro.
- **Plan de referencia:** "Plan: web y sistema para la dietética" (10/12/2026).

## Cómo usamos este archivo

Copiamos lo que nos funcionó en el Jira de PAIPPA:

| Práctica de PAIPPA | Cómo la aplicamos acá |
|---|---|
| Épicas por etapa | Una épica por etapa (`E0` a `E9`), en el orden en que se trabajan |
| Historias con "Como… quiero… para…" y criterios de aceptación | Cada historia (`HU`) tiene su criterio de "listo"; si no se cumple, no se cierra |
| Tareas técnicas separadas de las historias | Lo que no ve el cliente (modelos, CI, config) va como `T` |
| Subtareas con responsable (etiquetas `lucas`, `apolo`, `mauricio`) | Cada ítem lleva `@mauricio`, `@gusty` o `@ambos` |
| Etiquetas de sprint | Columna de sprint en el tablero de abajo |
| Pruebas de seguridad (CSRF, XSS, inyección SQL, roles) | Épica E7 con las mismas pruebas, adaptadas a Next y a los webhooks |
| Medición de tiempo de respuesta (< 3 s) e índices | Presupuesto de rendimiento en E7 |
| Prueba en un celular real con 4G | Obligatoria antes de cada release |
| Prueba de usabilidad con 3 a 5 usuarios | Con clientes reales de la dietética antes de lanzar |
| Despliegue de prueba a mitad de camino | Preview en Vercel al cerrar cada sprint, no solo al final |
| Pipeline en los PR (Pint) | CI con lint, typecheck y build en cada PR |
| Release con Git Flow y tag | `release/X.Y.Z` → `master` con tag `vX.Y.Z` |
| Manual de usuario y técnico, README | E8, con foco en que la dietética edite su contenido sola |
| Relevamiento con minutas | E0: visita de Gusty con la lista de preguntas y minuta escrita |
| Ley 25.326 (datos personales) | Requisito no funcional: guardar lo mínimo y nada personal en los logs |

**Estados:** `Por hacer` · `En curso` · `En revisión` · `Listo` · `Bloqueado`
**Ramas:** `feature/VER-<n>-<descripcion>` desde `develop`. Commits con Conventional Commits; el PR menciona el `VER-n`.

## Resumen de épicas

| Épica | Nombre | Responsable | Estado |
|---|---|---|---|
| E0 | Relevamiento y acuerdo con la dietética | @gusty | Por hacer |
| E1 | Entorno, repo y servicios (Paso 0) | @mauricio | En curso |
| E2 | Revisión y correcciones del sitio actual (Paso 1) | @mauricio | Por hacer |
| E3 | Identidad visual de Vergel | @mauricio | Por hacer |
| E4 | Contenido en Sanity | @ambos | Por hacer |
| E5 | Datos, stock y capa del sistema de gestión | @mauricio | Por hacer |
| E6 | Carrito y pago con Mercado Pago | @mauricio | Por hacer |
| E7 | Panel /admin | @mauricio | Por hacer |
| E8 | Calidad: seguridad, accesibilidad, rendimiento y pruebas | @ambos | Por hacer |
| E9 | Despliegue, documentación y entrega | @ambos | Por hacer |
| — | Integración con POSBerry (VER-41) | @gusty | Por hacer |

---

## E0 · Relevamiento y acuerdo con la dietética

Objetivo: tener las respuestas que cambian el diseño antes de escribir lógica de stock y pagos.

### VER-1 · Visita de relevamiento (Tarea) — @gusty — Por hacer
- [ ] Llevar la lista de preguntas abiertas del plan (fiscal, productos, caja, web, acuerdo).
- [ ] Fotos o exportación de la lista de precios, el facturador y las planillas de stock.
- [ ] Escribir la minuta de la visita y guardarla en `docs/minutas/`.

**Listo cuando:** sabemos cuántos productos son, si venden por unidad, a granel o las dos cosas, si tienen código de barras y qué sistema usan hoy.

### VER-2 · Datos del negocio para el sitio (Tarea) — @gusty — Por hacer
- [ ] Confirmar el horario de los sábados (L a V: 9:30–14:00 y 17:30–20:30).
- [ ] WhatsApp de pedidos, zona de envío y costo, y umbral de envío gratis.
- [ ] Logo (la nutria) en vector o en alta resolución, y fotos de productos con el estilo del mural.
- [ ] Cuenta de Mercado Pago a nombre del comercio (para producción).
- [ ] Dominio: lo paga la dietética; definir nombre y quién lo registra.

### VER-3 · Acuerdo por escrito (Tarea) — @ambos — Por hacer
- [ ] Alcance por etapa, precio, mantenimiento mensual y quién paga hosting y dominio.
- [ ] Quién edita fotos, textos y banners (define cuánto invertimos en el manual de Sanity).

---

## E1 · Entorno, repo y servicios (Paso 0)

### VER-4 · Repo, ramas y dependencias (Tarea) — @mauricio — Listo
- [x] Fork en la cuenta de Mauricio, con `upstream` apuntando al repo de Gusty.
- [x] Rama `develop` creada desde `master`.
- [x] Dependencias: prisma y @prisma/client 7.10.1 (fijados), zod y mercadopago.
- [x] `AGENTS.md` con el índice de la documentación de Next 16.1.6 (`.next-docs/`).

### VER-5 · Variables de entorno y secretos (Tarea) — @mauricio — En curso
- [x] `.env.example` comentado y sin valores; `.env*` ignorado salvo el ejemplo.
- [x] Historial de git revisado: sin secretos filtrados.
- [ ] Completar `.env.local` (Supabase, Sanity, Mercado Pago de prueba, tokens internos).
- [ ] Cargar las mismas variables en Vercel (Preview y Production por separado).

### VER-6 · Primera migración y verificación de servicios (Tarea) — @mauricio — Por hacer
- [ ] `prisma.config.ts` y la primera migración contra Supabase.
- [ ] Script `npm run verificar` que prueba Postgres, Sanity y Mercado Pago (modo prueba) sin imprimir secretos.

**Listo cuando:** el script termina en verde en las dos PCs.

### VER-7 · Integración continua (Tarea) — @mauricio — Por hacer
- [ ] GitHub Actions: `lint`, `typecheck` y `build` en cada PR hacia `develop`, `master` y las ramas `feature/*`.
- [ ] Proteger `master` y `develop`: sin push directo y con CI en verde para mergear.
- [ ] Dependabot o `npm audit` semanal.

---

## E2 · Revisión y correcciones del sitio actual (Paso 1)

### VER-8 · Informe de revisión (Tarea) — @mauricio — Por hacer
- [ ] Estructura, maquetación, dependencias y deuda técnica, sin tocar código.
- [ ] Plan por etapas aprobado por los dos.

### VER-9 · Catálogo renderizado en el servidor (Historia) — @mauricio — Por hacer
> Como cliente quiero que el catálogo cargue rápido y aparezca en Google, para encontrar los productos de Vergel.

- [ ] `app/page.tsx` pasa a componente de servidor con fetch y revalidación.
- [ ] Sacar el fallback a `data/products.json` en producción (queda solo como semilla de desarrollo).
- [ ] Unificar `lib/site-config.ts` y `lib/sanity/client.ts` (hoy son el mismo archivo duplicado).
- [ ] `next.config.ts`: `remotePatterns` solo para `cdn.sanity.io`.

**Listo cuando:** el HTML inicial ya trae los productos y no hay pedidos a Sanity desde el navegador.

### VER-10 · Página de producto (Historia) — @mauricio — Por hacer
> Como cliente quiero abrir un producto en su propia página, para ver los detalles y compartir el enlace.

- [ ] `/producto/[slug]` con `generateMetadata` (título, descripción, imagen para redes).
- [ ] Datos estructurados `Product` (JSON-LD) con precio y disponibilidad.
- [ ] El modal actual pasa a ser un acceso rápido o se reemplaza por la página.

### VER-11 · SEO base (Tarea) — @mauricio — Por hacer
- [ ] `app/sitemap.ts` con productos y categorías.
- [ ] `app/robots.ts` (bloquear `/admin`, `/studio` y `/api`).
- [ ] Metadata del sitio y favicon con la nutria.

### VER-12 · Carrito que solo guarda SKU y cantidad (Historia) — @mauricio — Por hacer
> Como cliente quiero que mi carrito se mantenga al volver, con los precios al día.

- [ ] `localStorage` guarda solo `{ sku, cantidad }`.
- [ ] Al cargar, precios y stock se recalculan desde el servidor; si algo cambió, se avisa.
- [ ] Validar con zod lo que se lee de `localStorage` (puede venir corrupto).

### VER-13 · Limpieza de tipos y accesibilidad (Tarea) — @mauricio — Por hacer
- [ ] Sacar todos los `any`.
- [ ] Botones y zonas táctiles de 44 px como mínimo; textos de 13 px como mínimo.
- [ ] Foco visible, `alt` en imágenes y etiquetas en los formularios.

---

## E3 · Identidad visual de Vergel

Basada en el Instagram @vergel.almacen.

### VER-14 · Sistema de diseño (Tarea) — @mauricio — Por hacer
- [ ] Paleta: fondo papel kraft claro, tinta negra, blanco para tarjetas, acentos mostaza y oliva. Reemplaza el verde esmeralda.
- [ ] Tipografías: manuscrita legible para títulos y sans simple para el cuerpo (Google Fonts con `next/font`).
- [ ] Contraste AA verificado en todas las combinaciones de texto y fondo.
- [ ] Tokens en Tailwind (colores, tipografías, radios, sombras).

### VER-15 · La nutria en todo el sitio (Historia) — @mauricio — Por hacer
> Como cliente quiero reconocer a Vergel en cada pantalla.

- [ ] Hero con la nutria y el tono de barrio ("Hola, vecindario", "Fresco, natural y local").
- [ ] Estados vacíos con la nutria: carrito vacío y búsqueda sin resultados.
- [ ] Página 404 propia.

### VER-16 · Tarjetas de producto para las fotos del mural (Tarea) — @mauricio — Por hacer
- [ ] Proporción cuadrada o 4:5 sin recortes raros (`object-fit` y punto focal de Sanity).
- [ ] Revisión de todos los textos en voseo rioplatense.

---

## E4 · Contenido en Sanity

### VER-17 · Esquema de producto con SKU (Tarea) — @mauricio — Por hacer
- [ ] `sku` único y obligatorio: es la llave con el sistema de gestión.
- [ ] Sacar precio y stock del esquema (vienen del sistema de gestión).
- [ ] Fotos con `hotspot`, descripción, etiquetas y categoría por referencia.

### VER-18 · Categorías como tipo propio (Tarea) — @mauricio — Por hacer
- [ ] Documento `category` con nombre, slug y orden.
- [ ] Sacar "Todos" y "OFERTAS" como categorías: "Todos" es la falta de filtro y las ofertas son una etiqueta o un banner.

### VER-19 · Configuración del sitio (Historia) — @mauricio — Por hacer
> Como dueño de Vergel quiero cambiar horario, WhatsApp, envío y banners sin pedirle nada a los programadores.

- [ ] Documento único `siteSettings`: horario, dirección (Córdoba 1350, Corrientes), WhatsApp, zona y costo de envío, umbral de envío gratis y banners.
- [ ] Nada de esto queda escrito a mano en el código.

### VER-20 · Revalidación al publicar (Tarea) — @mauricio — Por hacer
- [ ] `/api/revalidate` con firma de Sanity (`SANITY_REVALIDATE_SECRET`), validada con zod y con límite de pedidos.
- [ ] Webhook de Sanity configurado para producción y preview.

### VER-21 · Carga inicial del contenido (Tarea) — @gusty — Por hacer
- [ ] Migrar los productos de `data/products.json` a Sanity, con su SKU.
- [ ] Fotos nuevas con el estilo del mural.

---

## E5 · Datos, stock y capa del sistema de gestión

El sistema de gestión es POSBerry (ver al final). La capa de abajo aísla a la web de cómo termine siendo la integración.

### VER-22 · Modelos de Prisma (Tarea) — @mauricio — Por hacer
- [ ] `Order`, `OrderItem`, `StockCache`, `ProcessedWebhook` y `SyncLog`.
- [ ] Cantidades en `Decimal` si confirman venta a granel (gramos o kilos).
- [ ] Índices en lo que se consulta seguido (estado del pedido, SKU, id de pago).
- [ ] Datos personales mínimos en `Order` (Ley 25.326).

### VER-23 · Capa falsa del sistema de gestión (Tarea) — @mauricio — Por hacer
- [ ] Interfaz `getProducts()`, `getStock(sku)`, `reserveStock()` y `commitSale()`.
- [ ] Implementación falsa en memoria o en la base, y la real después sin tocar el resto.
- [ ] Simular fallas y demoras para probar los estados "a confirmar".

### VER-24 · Stock que no rompe la página (Historia) — @mauricio — Por hacer
> Como cliente quiero ver si hay stock aunque el sistema del local esté caído.

- [ ] Si la API de stock falla, mostrar el último stock en caché marcado como "a confirmar".
- [ ] La página nunca devuelve error por culpa del stock.

### VER-25 · Sin sobreventa (Tarea) — @mauricio — Por hacer
- [ ] Reserva al crear el pedido, con vencimiento de 15 a 30 minutos.
- [ ] Descuento atómico: `UPDATE … SET stock = stock - n WHERE sku = … AND stock >= n` dentro de una transacción.
- [ ] Liberar las reservas vencidas (tarea programada).
- [ ] Prueba con dos compras simultáneas del último producto: solo una pasa.

### VER-26 · Sincronización local ↔ web (Tarea) — @mauricio — Por hacer
- [ ] Endpoint interno de sincronización con `INTERNAL_API_TOKEN`, límite de pedidos y CORS restringido.
- [ ] Venta en el local → baja el stock de la web; venta en la web → baja el stock del local.
- [ ] Cada sincronización queda en `SyncLog`.

---

## E6 · Carrito y pago con Mercado Pago

### VER-27 · Checkout con datos del cliente (Historia) — @mauricio — Por hacer
> Como cliente quiero elegir retiro en el local o envío y dejar mis datos, para recibir mi pedido.

- [ ] Formulario validado con zod en el cliente y en el servidor.
- [ ] Retiro en el local o envío, con costo según la zona de `siteSettings`.
- [ ] Errores genéricos para el usuario y el detalle solo en el servidor.

### VER-28 · Preferencia de pago en el servidor (Tarea) — @mauricio — Por hacer
- [ ] Precios y totales recalculados en el servidor (nunca los del navegador).
- [ ] `external_reference` = id del pedido; URLs de vuelta a `NEXT_PUBLIC_SITE_URL`.
- [ ] Credenciales de prueba y usuarios de prueba (comprador y vendedor).

### VER-29 · Webhook de Mercado Pago (Tarea) — @mauricio — Por hacer
- [ ] Validar `x-signature` (HMAC con `MP_WEBHOOK_SECRET`) y el timestamp.
- [ ] Consultar el pago a la API de Mercado Pago, sin confiar solo en el aviso.
- [ ] Idempotente con `ProcessedWebhook`: el mismo aviso dos veces no descuenta dos veces.
- [ ] Recién con el pago aprobado: pedido pagado y `commitSale()`. Rechazado o vencido: se libera la reserva.
- [ ] Responder en menos de 22 segundos (si no, Mercado Pago reintenta).

### VER-30 · Pantallas de resultado (Historia) — @mauricio — Por hacer
> Como cliente quiero saber si mi pago salió bien y qué sigue.

- [ ] Pago aprobado, pendiente y rechazado, con número de pedido y contacto por WhatsApp.

---

## E7 · Panel /admin

### VER-31 · Acceso protegido (Tarea) — @mauricio — Por hacer
- [ ] Autenticación del panel (a definir: token simple o login con usuarios).
- [ ] Límite de intentos y cabeceras de seguridad.
- [ ] Fuera del sitemap y con `noindex`.

### VER-32 · Lista de pedidos (Historia) — @mauricio — Por hacer
> Como dueño de Vergel quiero ver los pedidos web con su estado, para prepararlos.

- [ ] Pedidos con estado, fecha, total y tipo de entrega; filtro por estado.

### VER-33 · Log de sincronización (Historia) — @mauricio — Por hacer
> Como programador quiero ver qué se sincronizó y qué falló, para corregir diferencias de stock.

- [ ] Listado de `SyncLog` con errores resaltados y sin datos personales.

---

## E8 · Calidad: seguridad, accesibilidad, rendimiento y pruebas

### VER-34 · Pruebas de seguridad (Tarea) — @mauricio — Por hacer
- [ ] Ningún secreto en el bundle del cliente (revisar `.next/static`).
- [ ] Manipular el precio desde el navegador no cambia el total cobrado.
- [ ] Webhook con firma falsa o repetida: rechazado o ignorado.
- [ ] Endpoints internos sin token: 401. Con demasiados pedidos: 429.
- [ ] XSS en los campos del formulario y en el contenido de Sanity.
- [ ] Logs sin datos personales.

### VER-35 · Pruebas automáticas (Tarea) — @mauricio — Por hacer
- [ ] Unitarias: cálculo de totales, validaciones zod y firma del webhook.
- [ ] Integración: reserva y confirmación de stock (incluida la concurrencia).
- [ ] Punta a punta del checkout con Mercado Pago de prueba.

### VER-36 · Rendimiento (Tarea) — @mauricio — Por hacer
- [ ] Catálogo en menos de 3 s con 4G (como en PAIPPA) y Core Web Vitals en verde.
- [ ] Imágenes con `next/image` desde el CDN de Sanity.

### VER-37 · Accesibilidad y usabilidad (Tarea) — @ambos — Por hacer
- [ ] Revisión con lector de pantalla y teclado.
- [ ] Prueba en un celular real con 4G.
- [ ] Prueba de usabilidad con 3 a 5 clientes de la dietética; informe con lo que se corrigió.

---

## E9 · Despliegue, documentación y entrega

### VER-38 · Previews y producción en Vercel (Tarea) — @mauricio — Por hacer
- [ ] Preview por PR y despliegue de prueba al cierre de cada sprint.
- [ ] Dominio de la dietética, variables de producción y Mercado Pago con las credenciales del comercio.
- [ ] Webhook de Mercado Pago apuntando a producción.

### VER-39 · Documentación (Tarea) — @ambos — Por hacer
- [ ] README: instalación, variables y scripts.
- [ ] Manual técnico: arquitectura, base de datos, flujo de pago y cómo cambiar la capa del sistema de gestión.
- [ ] Manual de Sanity para la dietética, con capturas (@gusty).

### VER-40 · Release v1.0.0 (Tarea) — @mauricio — Por hacer
- [ ] `release/1.0.0` → `master` con tag `v1.0.0`, y merge de vuelta a `develop`.
- [ ] Capacitación al personal (@gusty).

---

## Sistema de gestión: POSBerry

Confirmado por Gusty (10/12/2026): la dietética usa **POSBerry** y lo sigue usando. Ellos pagan POSBerry y el dominio.

- **Facturación con ARCA: fuera de nuestro alcance.** POSBerry ya emite las facturas (A, B y notas de crédito) con ARCA. No hay que dar de alta puntos de venta ni certificados: la sección de ARCA del plan en PDF queda descartada.
- **No construimos sistema de gestión ni caja propios.** POSBerry es la fuente de verdad de precios, stock y ventas del local. La capa `lib/erp` de la web se conecta a POSBerry (hoy es una capa falsa con la misma interfaz).
- **Sanity:** el plan gratis alcanza para el volumen de la dietética (a confirmar los límites vigentes).

### VER-41 · Averiguar cómo se integra POSBerry (Tarea) — @gusty — Por hacer
No encontramos documentación pública de una API de POSBerry. Hay que preguntarle a su soporte:
- [ ] ¿Tiene API (REST o similar) para leer productos, precios y stock por SKU o código de barras?
- [ ] ¿Se puede registrar una venta o un pedido desde afuera, para que descuente stock y salga la factura?
- [ ] ¿Avisa cambios de stock (webhooks) o hay que consultar cada tanto?
- [ ] Si no hay API: ¿exporta e importa por CSV o Excel? ¿Cada cuánto?
- [ ] Su plan "Full" trae "Tienda en línea": ¿qué hace, cuánto cuesta y por qué no nos sirve (o sí)?

**Listo cuando:** sabemos cuál de estos caminos usamos para sincronizar stock y para que la venta web quede facturada en POSBerry.

| Camino | Stock web | Venta web en POSBerry | Factura |
|---|---|---|---|
| API completa | En línea | Automática por API | La emite POSBerry |
| Solo lectura (API o exportación) | Cada X minutos | Carga manual del pedido en POSBerry desde el /admin | La emite POSBerry al cargarla |
| Sin integración | Carga manual | Manual | Manual |

## Fuera de alcance de la web (para después)

- **Mejoras:** reportes, cupones y clientes frecuentes (lo que POSBerry no cubra).

## Decisiones pendientes

| Tema | Opciones | Quién decide |
|---|---|---|
| Integración con POSBerry | API, exportación periódica o carga manual (ver VER-41) | Respuesta del soporte de POSBerry |
| Venta a granel | Si la hay, las cantidades van en `Decimal` | Respuesta de la dietética |
| Login del /admin | Token simple o usuarios con roles | @mauricio |
| Sábados | Horario a confirmar | Dietética |

## Tablero por sprint (propuesta)

| Sprint | Objetivo | Historias y tareas |
|---|---|---|
| 0 | Entorno listo y relevamiento | VER-1 a VER-8 |
| 1 | Sitio corregido con la identidad de Vergel | VER-9 a VER-21 |
| 2 | Datos y stock sin sobreventa | VER-22 a VER-26 |
| 3 | Compra con Mercado Pago de prueba | VER-27 a VER-33 |
| 4 | Calidad, despliegue y v1.0.0 | VER-34 a VER-40 |
