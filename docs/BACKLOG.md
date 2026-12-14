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
| E2 | Revisión y correcciones del sitio actual (Paso 1) | @mauricio | Listo |
| E3 | Identidad visual de Vergel | @mauricio | En curso |
| E4 | Contenido en Sanity | @ambos | En curso |
| E5 | Datos, stock y capa del sistema de gestión | @mauricio | En curso |
| E6 | Carrito y pago con Mercado Pago | @mauricio | Listo |
| E7 | Panel /admin | @mauricio | Listo |
| E8 | Calidad: seguridad, accesibilidad, rendimiento y pruebas | @ambos | En curso |
| E9 | Despliegue, documentación y entrega | @ambos | Por hacer |
| E10 | Lanzamiento con Vergel: carga manual, envíos, legales y auditoría | @ambos | En curso |
| — | Migración de sistema de gestión (VER-41 a VER-43) | @ambos | En curso |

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

### VER-7 · Integración continua (Tarea) — @mauricio — En curso
- [x] GitHub Actions: `lint`, `typecheck` y `build` en cada PR hacia `develop`, `master` y las ramas `feature/*`.
- [ ] Proteger `master` y `develop`: sin push directo y con CI en verde para mergear.
- [ ] Dependabot o `npm audit` semanal.

---

## E2 · Revisión y correcciones del sitio actual (Paso 1)

### VER-8 · Informe de revisión (Tarea) — @mauricio — Listo
- [x] Estructura, maquetación, dependencias y deuda técnica, sin tocar código (`docs/REVISION.md`).
- [ ] Plan por etapas aprobado por los dos.

### VER-9 · Catálogo renderizado en el servidor (Historia) — @mauricio — Listo
> Como cliente quiero que el catálogo cargue rápido y aparezca en Google, para encontrar los productos de Vergel.

- [x] `app/page.tsx` pasa a componente de servidor con fetch y revalidación.
- [x] Sacar el fallback a `data/products.json` en producción (queda solo como semilla de desarrollo).
- [x] Unificar `lib/site-config.ts` y `lib/sanity/client.ts` (hoy son el mismo archivo duplicado).
- [x] `next.config.ts`: `remotePatterns` solo para `cdn.sanity.io`.

**Listo cuando:** el HTML inicial ya trae los productos y no hay pedidos a Sanity desde el navegador.

### VER-10 · Página de producto (Historia) — @mauricio — Listo
> Como cliente quiero abrir un producto en su propia página, para ver los detalles y compartir el enlace.

- [x] `/producto/[slug]` con `generateMetadata` (título, descripción, imagen para redes).
- [x] Datos estructurados `Product` (JSON-LD) con precio y disponibilidad.
- [x] El modal actual pasa a ser un acceso rápido o se reemplaza por la página.

### VER-11 · SEO base (Tarea) — @mauricio — Listo
- [x] `app/sitemap.ts` con productos y categorías.
- [x] `app/robots.ts` (bloquear `/admin`, `/studio` y `/api`).
- [x] Metadata del sitio y favicon con la nutria.

### VER-12 · Carrito que solo guarda SKU y cantidad (Historia) — @mauricio — Listo
> Como cliente quiero que mi carrito se mantenga al volver, con los precios al día.

- [x] `localStorage` guarda solo `{ sku, cantidad }`.
- [x] Al cargar, precios y stock se recalculan desde el servidor; si algo cambió, se avisa.
- [x] Validar con zod lo que se lee de `localStorage` (puede venir corrupto).

### VER-13 · Limpieza de tipos y accesibilidad (Tarea) — @mauricio — Listo
- [x] Sacar todos los `any`.
- [x] Botones y zonas táctiles de 44 px como mínimo; textos de 13 px como mínimo.
- [x] Foco visible, `alt` en imágenes y etiquetas en los formularios.

---

## E3 · Identidad visual de Vergel

Basada en el Instagram @vergel.almacen.

### VER-14 · Sistema de diseño (Tarea) — @mauricio — Listo
- [x] Paleta: fondo papel kraft claro, tinta negra, blanco para tarjetas, acentos mostaza y oliva. Reemplaza el verde esmeralda.
- [x] Tipografías: manuscrita legible para títulos y sans simple para el cuerpo (Google Fonts con `next/font`).
- [x] Contraste AA verificado en todas las combinaciones de texto y fondo.
- [x] Tokens en Tailwind (colores, tipografías, radios, sombras).

### VER-15 · La nutria en todo el sitio (Historia) — @mauricio — Listo
> Como cliente quiero reconocer a Vergel en cada pantalla.

- [x] Hero con la nutria y el tono de barrio ("Hola, vecindario", "Fresco, natural y local").
- [x] Estados vacíos con la nutria: carrito vacío y búsqueda sin resultados.
- [x] Página 404 propia.

### VER-16 · Tarjetas de producto para las fotos del mural (Tarea) — @mauricio — En curso
- [x] Proporción cuadrada o 4:5 sin recortes raros (`object-fit` y punto focal de Sanity).
- [ ] Revisión de todos los textos en voseo rioplatense.

---

## E4 · Contenido en Sanity

### VER-17 · Esquema de producto con SKU (Tarea) — @mauricio — Listo
- [x] `sku` único y obligatorio: es la llave con el sistema de gestión.
- [x] Sacar precio y stock del esquema (vienen del sistema de gestión).
- [x] Fotos con `hotspot`, descripción, etiquetas y categoría por referencia.

### VER-18 · Categorías como tipo propio (Tarea) — @mauricio — Listo
- [x] Documento `category` con nombre, slug y orden.
- [x] Sacar "Todos" y "OFERTAS" como categorías: "Todos" es la falta de filtro y las ofertas son una etiqueta o un banner.

### VER-19 · Configuración del sitio (Historia) — @mauricio — Listo
> Como dueño de Vergel quiero cambiar horario, WhatsApp, envío y banners sin pedirle nada a los programadores.

- [x] Documento único `siteSettings`: horario, dirección (Córdoba 1350, Corrientes), WhatsApp, zona y costo de envío, umbral de envío gratis y banners.
- [x] Nada de esto queda escrito a mano en el código.

### VER-20 · Revalidación al publicar (Tarea) — @mauricio — En curso
- [x] `/api/revalidate` con firma de Sanity (`SANITY_REVALIDATE_SECRET`), validada con zod y con límite de pedidos.
- [ ] Webhook de Sanity configurado para producción y preview (pasos en `docs/OPERACION.md`).

### VER-21 · Carga inicial del contenido (Tarea) — @gusty — Por hacer
- [ ] Migrar los productos de `data/products.json` a Sanity, con su SKU.
- [ ] Fotos nuevas con el estilo del mural.

---

## E5 · Datos, stock y capa del sistema de gestión

El sistema de gestión se cambia (ver al final). La capa de abajo aísla a la web: cuando se elija, solo se escribe su conector.

### VER-22 · Modelos de Prisma (Tarea) — @mauricio — En curso
- [x] `Order`, `OrderItem`, `StockCache`, `ProcessedWebhook` y `SyncLog`.
- [x] Cantidades en `Decimal` si confirman venta a granel (gramos o kilos).
- [x] Índices en lo que se consulta seguido (estado del pedido, SKU, id de pago).
- [x] Datos personales mínimos en `Order` (Ley 25.326).

### VER-23 · Capa falsa del sistema de gestión (Tarea) — @mauricio — En curso
- [x] Interfaz `getProducts()`, `getStock(sku)`, `reserveStock()` y `commitSale()`.
- [x] Implementación falsa en memoria o en la base, y la real después sin tocar el resto.
- [ ] Simular fallas y demoras para probar los estados "a confirmar".

### VER-24 · Stock que no rompe la página (Historia) — @mauricio — Listo
> Como cliente quiero ver si hay stock aunque el sistema del local esté caído.

- [x] Si la API de stock falla, mostrar el último stock en caché marcado como "a confirmar".
- [x] La página nunca devuelve error por culpa del stock.

### VER-25 · Sin sobreventa (Tarea) — @mauricio — Listo
- [x] Reserva al crear el pedido, con vencimiento de 30 minutos.
- [x] Reserva atómica: `UPDATE … SET reserved = reserved + n WHERE sku = … AND stock - reserved >= n` dentro de la transacción del pedido.
- [x] Liberar las reservas vencidas (en cada sincronización programada).
- [x] Prueba con compras simultáneas: 12 intentos contra 5 unidades, pasan exactamente 5 (`test/integration`).

### VER-26 · Sincronización local ↔ web (Tarea) — @mauricio — En curso
- [x] Endpoint interno de sincronización con `INTERNAL_API_TOKEN`, límite de pedidos y CORS restringido.
- [ ] Venta en el local → baja el stock de la web (sincronización, hecho con el sistema simulado); venta en la web → baja el stock del local (`commitSale`, hecho). Falta el conector del sistema real.
- [x] Cada sincronización queda en `SyncLog`.

---

## E6 · Carrito y pago con Mercado Pago

### VER-27 · Checkout con datos del cliente (Historia) — @mauricio — Listo
> Como cliente quiero elegir retiro en el local o envío y dejar mis datos, para recibir mi pedido.

- [x] Formulario validado con zod en el cliente y en el servidor.
- [x] Retiro en el local o envío, con costo y envío gratis de `siteSettings` (si no hay costo cargado, el envío se coordina por WhatsApp).
- [x] Errores genéricos para el usuario y el detalle solo en el servidor.

### VER-28 · Preferencia de pago en el servidor (Tarea) — @mauricio — Listo
- [x] Precios y totales recalculados en el servidor (nunca los del navegador).
- [x] `external_reference` = id del pedido; URLs de vuelta a `NEXT_PUBLIC_SITE_URL`.
- [ ] Credenciales de prueba y usuarios de prueba (comprador y vendedor).

### VER-29 · Webhook de Mercado Pago (Tarea) — @mauricio — Listo
- [x] Validar `x-signature` (HMAC con `MP_WEBHOOK_SECRET`). El timestamp no se controla: la documentación y el SDK no coinciden en la unidad, y la idempotencia ya evita repeticiones.
- [x] Consultar el pago a la API de Mercado Pago, sin confiar solo en el aviso.
- [x] Idempotente con `ProcessedWebhook`: el mismo aviso dos veces no descuenta dos veces.
- [x] Recién con el pago aprobado: pedido pagado y `commitSale()`. Rechazado o vencido: se libera la reserva al vencer (con binary_mode, el comprador puede reintentar con otra tarjeta dentro de los 30 minutos).
- [x] Responder en menos de 22 segundos (si no, Mercado Pago reintenta).

### VER-30 · Pantallas de resultado (Historia) — @mauricio — Listo
> Como cliente quiero saber si mi pago salió bien y qué sigue.

- [x] Pago aprobado, pendiente y rechazado, con número de pedido (`/pedido/[id]`, sin datos personales).

---

## E7 · Panel /admin

### VER-31 · Acceso protegido (Tarea) — @mauricio — Listo
- [x] Autenticación del panel: una contraseña (`ADMIN_PASSWORD`) y cookie firmada por 8 horas. Usuarios por persona, más adelante si hace falta.
- [x] Límite de intentos (5 cada 15 minutos) y cabeceras de seguridad.
- [x] Fuera del sitemap y con `noindex`.

### VER-32 · Lista de pedidos (Historia) — @mauricio — Listo
> Como dueño de Vergel quiero ver los pedidos web con su estado, para prepararlos.

- [x] Pedidos con estado, fecha, total y tipo de entrega; filtro por estado.

### VER-33 · Log de sincronización (Historia) — @mauricio — Listo
> Como programador quiero ver qué se sincronizó y qué falló, para corregir diferencias de stock.

- [x] Listado de `SyncLog` con errores resaltados y sin datos personales.

---

## E8 · Calidad: seguridad, accesibilidad, rendimiento y pruebas

### VER-34 · Pruebas de seguridad (Tarea) — @mauricio — En curso
Detalle y resultados en `docs/AUDITORIA.md`.
- [x] Ningún secreto en el bundle del cliente (revisar `.next/static`).
- [x] Manipular el precio desde el navegador no cambia el total cobrado.
- [x] Webhook con firma falsa o repetida: rechazado o ignorado.
- [x] Endpoints internos sin token: 401. Con demasiados pedidos: 429 (ya no se esquiva con una IP inventada).
- [x] XSS en los campos del formulario y en el contenido de Sanity.
- [x] Logs sin datos personales.
- [ ] Repetir el sondeo y ZAP contra el hosting definitivo.

### VER-35 · Pruebas automáticas (Tarea) — @mauricio — En curso
- [x] Unitarias: validaciones zod, sistema simulado, token interno y límite de pedidos.
- [ ] Unitarias: cálculo de totales y firma del webhook de Mercado Pago.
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

## E10 · Lanzamiento con Vergel: carga manual, envíos, legales y auditoría

Objetivo: que Vergel pueda vender con Mercado Pago antes de tener un sistema de gestión con API. Mientras tanto, el precio y el stock se cargan a mano o desde la lista que exporta POSBerry.

### VER-44 · Límite de pedidos que no se esquiva (Tarea) — @mauricio — En curso
- [ ] La IP sale de la cabecera de la plataforma, no de la que manda el navegador.
- [ ] Contador compartido en la base para la compra y el login.
- [ ] Tope de pedidos sin pagar por teléfono y por IP, para que un bot no acapare el stock.
- [ ] La API rechaza pedidos armados desde otro sitio.

### VER-45 · CSP y cabeceras de seguridad (Tarea) — @mauricio — En curso
- [ ] Content-Security-Policy para la tienda y el panel; política aparte para `/studio`.

### VER-46 · Usuarios del panel y registro de cambios (Historia) — @mauricio — En curso
- [ ] Un usuario por persona, con contraseña cifrada y rol (dueño o personal).
- [ ] Sesiones en la base: cerrar sesión las anula de verdad.
- [ ] Registro de quién hizo qué.

### VER-47 · Precio y stock a mano, importar y exportar CSV (Historia) — @mauricio — En curso
- [ ] Página "Precios y stock" con historial por producto.
- [ ] Importar el CSV de POSBerry con vista previa antes de aplicar.
- [ ] Exportar productos y pedidos a CSV para Excel.

### VER-48 · Envíos solo en Corrientes Capital (Historia) — @mauricio — En curso
- [ ] Confirmación obligatoria y lista de barrios editable en Sanity; validado en el servidor.

### VER-49 · Páginas legales y botón de arrepentimiento (Historia) — @mauricio — En curso
- [ ] Privacidad, términos y botón de arrepentimiento con código de solicitud.
- [ ] Datos del vendedor (razón social, CUIT, domicilio) cargados por Vergel (@gusty).
- [ ] Revisión de un profesional antes de publicar.

### VER-50 · Auditoría previa al lanzamiento (Tarea) — @mauricio — En curso
- [ ] `docs/AUDITORIA.md` con cada prueba, prioridad, procedimiento, resultado y estado.
- [ ] Repetirla contra el hosting definitivo.

### VER-51 · Base segura en Supabase (Tarea) — @gusty — Por hacer
- [ ] Apagar la Data API o activar RLS en todas las tablas (ver B6 en `docs/AUDITORIA.md`).
- [ ] Usuario de la app sin permisos de administración.
- [ ] Copias de seguridad diarias y una restauración probada.

### VER-52 · Hosting definitivo y costo mensual (Tarea) — @gusty — Por hacer
- [ ] Elegir dónde se aloja: el plan gratis de Vercel no admite uso comercial, y la base gratis de Supabase se pausa tras una semana sin uso.
- [ ] Sumar el costo mensual al mantenimiento que se le cobra a Vergel.

---

## Sistema de gestión: migrar de POSBerry

Actualizado: POSBerry no tiene API pública y no dio acceso ni a los dueños ni a Gusty. Sin API no hay forma confiable de conectar el stock del local con la web, así que **se migra a otro sistema de gestión**, como propuso Gusty. La facturación con ARCA la sigue haciendo el sistema de gestión (el nuevo), nunca la web.

### Requisitos del sistema nuevo
- API pública documentada para leer y modificar productos, precios y stock.
- Webhooks, o al menos consultas frecuentes sin límites que molesten.
- Facturación ARCA con Factura A y B (Vergel es responsable inscripto) y notas de crédito.
- Caja de mostrador con lector de código de barras.
- Importación masiva desde planilla.

### VER-41 · Elegir el sistema nuevo (Tarea) — @ambos — En curso
| Candidato | API | Facturación ARCA | Caja y código de barras | Precio orientativo | Pendiente de confirmar |
|---|---|---|---|---|---|
| Dux Software | Documentada (developers.duxsoftware.com.ar), solo planes PRO y FULL; crear factura descuenta stock | A, B y C, automática por venta | Sí (sistema comercial) | Desde $36.000 + IVA/mes (plan base, sin API) | Precio de PRO, webhooks, importación |
| Contabilium | Documentada (Postman), plan Full en adelante; sincroniza productos, precios y stock | Sí | A confirmar | A confirmar | Caja con lector, webhooks, precio |
| SpomBridge | Figura en su ficha, sin documentación pública | Sí (WSFEv1, certificado guiado) | A confirmar | A confirmar | Todo lo de la API |
| Odoo | Completa (JSON-RPC) | Sí con la localización argentina | Sí (módulo Punto de venta) | Licencia según plan | Configuración y costo de implementación |
| bcnsoft | Sin información | A confirmar | A confirmar | A confirmar | Todo |

- [ ] Pedir demo y precio con API a los dos mejores candidatos.
- [ ] Confirmar webhooks o el límite de consultas.
- [ ] Confirmar que se puede crear una venta desde afuera y que el sistema la factura.
- [ ] Fecha realista para pasar la facturación: el sistema nuevo necesita su propio punto de venta en ARCA y su certificado.

### VER-42 · Exportar el catálogo de POSBerry (Tarea) — @gusty — Por hacer
- [ ] ¿POSBerry deja exportar productos a Excel o CSV? Si deja, la carga inicial arranca de esa lista y el relevamiento la corrige.

### VER-43 · Transición sin cortar la facturación (Tarea) — @ambos — Por hacer
- [ ] Seguir facturando con POSBerry hasta que el sistema nuevo emita su primera factura real con CAE.
- [ ] Inventario físico el día del cambio y carga de stock inicial.
- [ ] Capacitación de caja en el sistema nuevo.

## Fuera de alcance de la web (para después)

- **Mejoras:** reportes, cupones y clientes frecuentes (lo que POSBerry no cubra).

## Decisiones pendientes

| Tema | Opciones | Quién decide |
|---|---|---|
| Sistema de gestión nuevo | Dux, Contabilium, SpomBridge, Odoo, bcnsoft (ver VER-41) | Los dos, con la dietética |
| Venta a granel | Si la hay, las cantidades van en `Decimal` | Respuesta de la dietética |
| Login del /admin | Decidido: usuarios con roles (dueño y personal), sesiones en la base | @mauricio |
| Sábados | Parece que cierra; confirmar | Dietética |

## Tablero por sprint (propuesta)

| Sprint | Objetivo | Historias y tareas |
|---|---|---|
| 0 | Entorno listo y relevamiento | VER-1 a VER-8 |
| 1 | Sitio corregido con la identidad de Vergel | VER-9 a VER-21 |
| 2 | Datos y stock sin sobreventa | VER-22 a VER-26 |
| 3 | Compra con Mercado Pago de prueba | VER-27 a VER-33 |
| 4 | Calidad, despliegue y v1.0.0 | VER-34 a VER-40 |
