# Operación: webhooks y sincronización

## Revalidación al publicar en Sanity (`/api/revalidate`)

Cuando alguien publica un producto, una categoría o la configuración, Sanity avisa a la web y las páginas se regeneran.

En sanity.io/manage → el proyecto → **API → Webhooks → Create webhook**:

| Campo | Valor |
|---|---|
| URL | `https://<dominio>/api/revalidate` |
| Dataset | el de producción |
| Trigger on | Create, Update, Delete |
| Filter | `_type in ["product", "category", "siteSettings"]` |
| Projection | `{ _type, "slug": slug.current }` |
| HTTP method | POST |
| Secret | el mismo valor que `SANITY_REVALIDATE_SECRET` |

Sin firma válida responde 401; sin `SANITY_REVALIDATE_SECRET` configurado responde 503.

## Sincronización de stock (`/api/internal/sync-stock`)

Trae precio y stock del sistema de gestión, actualiza `StockCache` y deja una fila en `SyncLog`. Si el sistema no responde, el catálogo usa esa copia como "a confirmar".

- Autenticación: `Authorization: Bearer <INTERNAL_API_TOKEN>` (o `CRON_SECRET`). Sin token, 401.
- Límite: 10 pedidos por minuto por IP. Sin cabeceras CORS: un navegador de otro sitio no puede llamarlo.
- Prueba manual:
  ```bash
  curl -H "Authorization: Bearer $INTERNAL_API_TOKEN" https://<dominio>/api/internal/sync-stock
  ```

### Quién la dispara

El workflow `.github/workflows/sync-stock.yml` la llama cada 15 minutos en horario del local (lunes a sábado, 8 a 21 hora de Argentina). Para activarlo, en GitHub → **Settings → Secrets and variables → Actions** cargá:

- `SITE_URL`: la URL pública, sin barra final.
- `INTERNAL_API_TOKEN`: el mismo de Vercel.

GitHub solo corre los workflows programados desde la rama por defecto (`master`): empieza a funcionar cuando esto llegue a `master`. También se puede correr a mano desde la pestaña **Actions**.

Alternativa: las tareas programadas de Vercel, con `CRON_SECRET`. La frecuencia permitida depende del plan de Vercel.

## Pago con Mercado Pago (Checkout Pro)

El botón "Pagar con Mercado Pago" aparece solo si están `DATABASE_URL`, `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`. Sin ellas queda el pedido por WhatsApp.

### Cómo funciona

1. `POST /api/checkout` recibe solo SKU, cantidades y datos del cliente (validados con zod). Recalcula precios y envío en el servidor y trae el stock fresco del sistema de gestión.
2. En una transacción aparta el stock (`StockCache.reserved`) con un UPDATE condicional y crea el pedido `PENDING`. Si algo no alcanza, no se crea nada.
3. Crea la preferencia con los importes guardados, que vence a los 30 minutos. Usa modo binario (solo aprobado o rechazado) y no acepta pagos en efectivo. Si Mercado Pago falla, el pedido se cancela y el stock se libera.
4. `POST /api/webhooks/mercadopago` valida `x-signature` y consulta el pago a la API (al aviso no se le cree el contenido). Si está aprobado y el importe coincide, marca el pedido `PAID` una sola vez (`ProcessedWebhook`) y registra la venta en el sistema de gestión.
5. Si el sistema de gestión no responde, el pedido queda pagado con el stock apartado y la venta se reintenta en cada sincronización.
6. La sincronización también vence los pedidos sin pagar (30 minutos más 10 de margen) y devuelve su stock.

Lo que necesita atención humana queda en `SyncLog` con estado `ERROR`:

- `payment-mismatch`: el importe no coincide.
- `late-payment`: pagaron después de vencer y no había stock.
- `payment-reversed`: devolución o contracargo.
- `commit-sale`: la venta no llegó al sistema de gestión.

### Configurar en Mercado Pago

1. En mercadopago.com.ar/developers → **Tus integraciones**, creá una aplicación de tipo Checkout Pro.
2. **Credenciales de prueba** → copiá el Access Token en `MP_ACCESS_TOKEN`. Para producción, las credenciales de producción.
3. **Webhooks → Configurar notificaciones**:
   - URL: `https://<dominio>/api/webhooks/mercadopago`
   - Evento: **Pagos**.
   - Copiá la **clave secreta** en `MP_WEBHOOK_SECRET`.
4. Para probar, usá las cuentas de prueba (comprador y vendedor) y las tarjetas de prueba de la documentación de Mercado Pago.

Mercado Pago solo manda avisos y vuelve a la tienda si `NEXT_PUBLIC_SITE_URL` es `https`. En local, el pago se puede hacer, pero el aviso no llega: probalo en una vista previa de Vercel.

### Pruebas con base real

`test/integration` corre contra Postgres si existe `TEST_DATABASE_URL`. En la CI hay un servicio de Postgres. Cubre:

- 12 compras simultáneas contra 5 unidades: se venden exactamente 5.
- Precios del servidor.
- Pago confirmado una sola vez.
- Importe que no coincide.
- Vencimiento de pedidos y pago que llega tarde.

## Límites de pedidos, IP del cliente y cabeceras de seguridad

### IP del cliente (`TRUSTED_IP_HEADER`)

Los límites cuentan pedidos por IP. `X-Forwarded-For` y `X-Real-IP` los puede mandar cualquiera con el valor que quiera: en la demo de Netlify, 14 pedidos seguidos a `/api/checkout` con un `X-Forwarded-For` inventado distinto nunca recibieron un 429. Por eso `clientIp()` (`lib/security/client-ip.ts`) solo usa la cabecera que **pisa la plataforma** con la IP de la conexión, y la elige según dónde corre, porque la que pisa una plataforma se puede inventar en otra:

| Dónde corre | Cómo se detecta | Cabecera |
|---|---|---|
| Cualquiera | `TRUSTED_IP_HEADER` configurada | la que diga la variable |
| Netlify | global `Netlify` o `SITE_ID` y `SITE_NAME` | `x-nf-client-connection-ip` |
| Vercel | `VERCEL=1` | `x-real-ip` (si falta, `x-vercel-forwarded-for`) |
| Local o servidor propio | nada de lo anterior | `x-real-ip`; si falta, el último valor de `x-forwarded-for` |

- **Netlify:** pisa `x-nf-client-connection-ip`; en cambio `x-real-ip` y el primer valor de `x-forwarded-for` llegan tal cual los manda el cliente, y el último valor de `x-forwarded-for` es el borde de Netlify. En las funciones no existe `NETLIFY` (solo en el build), por eso se detecta con el global `Netlify` o con `SITE_ID` y `SITE_NAME`, que Netlify expone en tiempo de ejecución. Fuentes: [variables en funciones](https://docs.netlify.com/build/functions/environment-variables/), [foro de Netlify sobre la cabecera](https://answers.netlify.com/t/is-the-client-ip-header-going-to-be-supported-long-term/11203), [foro sobre detectar Netlify en ejecución](https://answers.netlify.com/t/best-way-to-detect-if-app-is-running-on-netlify-at-runtime/154870) y una [prueba con cabeceras inventadas en Netlify](https://github.com/andersthemagi/reliquary/issues/221) (octubre de 2026). Netlify no documenta la cabecera en su sitio de docs: si cambia, fijá la variable.
- **Vercel:** pisa `x-forwarded-for` "para evitar IPs falsas" y `x-real-ip` es idéntica ([cabeceras de Vercel](https://vercel.com/docs/headers/request-headers)). `VERCEL=1` existe en el build y en ejecución ([variables de sistema](https://vercel.com/docs/environment-variables/system-environment-variables)) si está activado "Enable access to System Environment Variables" (viene activado).
- **Servidor propio: `TRUSTED_IP_HEADER` es obligatoria.** Poné la cabecera que tu proxy **pisa** con la IP de la conexión y no expongas `next start` directo a internet. Con nginx: `proxy_set_header X-Real-IP $remote_addr;` y `TRUSTED_IP_HEADER=x-real-ip`. Detrás de Cloudflare: `cf-connecting-ip`.
- En producción conviene fijarla igual (`x-nf-client-connection-ip` en Netlify, `x-real-ip` en Vercel): si algún día cambia la detección, la variable manda.

La IP se valida como IPv4 o IPv6 (máximo 64 caracteres; se aceptan puerto y corchetes, `::ffff:a.b.c.d` cuenta como IPv4). Las IPv6 se cuentan por prefijo /64, porque cada conexión suele tener uno entero. Si no llega una IP válida se usa `desconocida` (todos esos pedidos comparten un cupo) y queda un aviso en el log: `[seguridad] no llegó la IP del cliente…`. En local (`next dev`) es normal.

### Límite compartido en la base (`RATE_LIMIT_SECRET`)

`checkRateLimit()` (`lib/security/rate-limit.ts`) guarda los cupos en la tabla `RateLimitBucket` con ventana fija y una sola sentencia atómica (`INSERT … ON CONFLICT DO UPDATE … RETURNING`): dos pedidos simultáneos no pueden pasar juntos el límite y el cupo vale para todas las instancias. La clave es `<alcance>:<HMAC-SHA256 de la IP>` firmada con `RATE_LIMIT_SECRET`: en la base no queda ninguna IP.

- Generá el secreto con `openssl rand -base64 32` (mínimo 32 caracteres). Cambiarlo solo reinicia los contadores.
- Sin `DATABASE_URL` o sin `RATE_LIMIT_SECRET`, o si la base falla, se usa el límite en memoria (por instancia) y queda el aviso `[limites] la base no respondió…`, sin la IP.
- La tabla es nueva: aplicá el esquema en la base antes de publicar (por ejemplo `npx prisma db push` con `DIRECT_URL`).
- La sincronización programada borra los cupos vencidos (`rateLimitsPurged` en su respuesta).
- Para destrabar a alguien antes de tiempo: `DELETE FROM "RateLimitBucket" WHERE "key" LIKE 'order-hour:%';` (o el alcance que corresponda). No se puede buscar una IP: la clave está firmada.

### Límites elegidos

| Qué | Límite | Dónde se cuenta | Por qué |
|---|---|---|---|
| `POST /api/checkout` | 10 por minuto y 30 por hora por IP | base | Una compra lleva 1 a 3 intentos (si cambia el stock se corrige y se reintenta); frena ráfagas sin molestar. |
| Pedidos creados | 5 por hora por IP | base | Cada pedido aparta stock 30 minutos (más 10 de margen); 5 por hora sobra para un local de barrio. |
| Pedidos impagos | 2 por teléfono a la vez | consulta a `Order` | Un pago pendiente y un reintento. Los pagados, vencidos o cancelados no cuentan. El teléfono se compara por dígitos y los últimos 10, así `+54 9 379…`, `0379…` y `379…` son el mismo. |
| `POST /api/cart/quote` | 60 por minuto por IP | memoria | No aparta stock y se llama en cada cambio del carrito: una escritura en la base por cotización no se justifica. |
| Webhook de Mercado Pago, revalidación, sincronización | 120, 30 y 10 por minuto | memoria | Ya exigen firma o token. |

Los de pedidos responden 429 con `Retry-After` y un mensaje en voseo ("Ya tenés pedidos esperando el pago…", "Recibimos muchos pedidos desde tu conexión…"). Se ajustan en `CHECKOUT_LIMITS` (`app/api/checkout/route.ts`) y en `MAX_PENDING_ORDERS_PER_PHONE` y `MAX_ORDERS_PER_IP_PER_HOUR` (`lib/orders/create.ts`). Ojo con las conexiones móviles: varias personas pueden salir por la misma IP (CGNAT); si aparecen rechazos legítimos, subí el de 5 por hora antes que los demás.

### Pedidos desde otros sitios (CSRF)

- `readJson()` exige `Content-Type: application/json` y responde 415 si no: otro sitio solo puede mandar ese tipo con una consulta previa de CORS que nunca aprobamos. El webhook de Mercado Pago, firmado y de servidor a servidor, queda exento.
- `/api/checkout` responde 403 si `Sec-Fetch-Site` no es `same-origin` (o `none`) y, en navegadores viejos sin esa cabecera, si `Origin` no coincide con el host.
- El cuerpo se corta al pasar los 16 KB mientras se lee (413), aunque no venga `Content-Length`.

### Content-Security-Policy y cabeceras

Están en `next.config.ts`:

| Ruta | CSP | Otras |
|---|---|---|
| Todo menos `/studio` y `/admin` | tienda: `script-src 'self' 'unsafe-inline'`, imágenes propias y de `cdn.sanity.io`, `connect-src 'self'`, `frame-ancestors 'self'` | `X-Frame-Options: SAMEORIGIN` |
| `/admin/*` | la de la tienda con `frame-ancestors 'none'` | `X-Frame-Options: DENY`, `no-store`, `noindex` |
| `/studio/*` | la de Sanity Studio (abajo) | `X-Frame-Options: SAMEORIGIN` |
| Todas | — | `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`; en producción con https, `Strict-Transport-Security: max-age=31536000; includeSubDomains` |

**Por qué sin nonces.** Una CSP con nonce obliga a renderizar cada página en cada visita (el nonce cambia por pedido): el catálogo dejaría de ser estático y de servirse desde el CDN, con más demora y más costo. Se eligió la política compatible con páginas estáticas: `'unsafe-inline'` en scripts y estilos (Next mete scripts en línea), pero ningún script de otro dominio, sin `object`, `base-uri` y `form-action` propios y sin que otro sitio embeba la tienda. `'unsafe-eval'` solo en desarrollo. Si algún día hace falta una CSP estricta, las opciones son nonces con `proxy.ts` (todo dinámico) o el SRI experimental de Next.

**HSTS y `upgrade-insecure-requests`** se mandan en el build de producción solo si `NEXT_PUBLIC_SITE_URL` empieza con `https://` (la misma variable que necesita Mercado Pago); si no, no se mandan, porque en un `next start` local por http la página no cargaría. Como se decide al compilar, cambiar la variable pide un build nuevo. Sin `preload` hasta tener el dominio definitivo. Netlify ya manda su propia HSTS en `*.netlify.app`.

**Sanity Studio (`/studio`)** necesita, según los [requisitos de red de Sanity](https://www.sanity.io/docs/studio/system-requirements): `connect-src https://*.sanity.io wss://*.sanity.io https://sanity-cdn.com https://*.sanity-cdn.com`, `script-src … https://core.sanity-cdn.com` (el "bridge" que carga next-sanity), `font-src https://studio-static.sanity.io`, `img-src https:` (avatares de Google o GitHub), `media-src` de `cdn.sanity.io` y `m.sanity-cdn.com`, `frame-src https://*.sanity.io` y `worker-src blob:`. Un plugin nuevo que use otro dominio se agrega solo a esa política. Para abrir el Studio dentro del panel de sanity.io (Dashboard) habría que sumar `https://www.sanity.io` a su `frame-ancestors`.

**Sumar un servicio externo** (analítica, mapas, chat):

1. Mirá qué carga: scripts (`script-src`), pedidos `fetch` o beacons (`connect-src`), píxeles (`img-src`), iframes (`frame-src`).
2. Agregá solo esos dominios a la política `site` de `next.config.ts`. Ejemplo para Google Analytics 4 (según la guía de CSP de Google): `script-src https://*.googletagmanager.com`, `img-src https://*.google-analytics.com https://*.googletagmanager.com` y `connect-src https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com`. Vercel Web Analytics, en producción, se sirve desde el mismo dominio (`/_vercel/insights`) y no necesita cambios.
3. Probalo en una vista previa con la consola del navegador abierta: cada bloqueo aparece como `Refused to load…` o `Refused to connect…` con la directiva que falta.

En las vistas previas, la barra de Vercel (`vercel.live`) o el panel de Netlify quedan bloqueados por la CSP; no afecta al sitio.

## Panel /admin: cuentas, sesiones y registro

Cada persona entra con su usuario y su contraseña. Ya no hay una contraseña compartida.

### Crear la primera cuenta después de desplegar

1. Aplicá el esquema de Prisma a la base. Las tablas nuevas son `AdminUser`, `AdminSession` y `AuditLog`.
2. Cargá `ADMIN_PASSWORD` en Vercel. Ahora es la **clave de instalación**: 12 caracteres o más, por ejemplo `openssl rand -base64 24`. Después volvé a desplegar.
3. Entrá a `https://<dominio>/admin/login`. Mientras no haya ninguna cuenta, aparece **Crear la primera cuenta**: poné la clave de instalación, tu usuario, tu nombre y una contraseña de 12 caracteres o más. Esa cuenta es de dueño y entra directo.
4. Cuando ya existe una cuenta, el formulario desaparece y el servidor rechaza cualquier otro intento de instalación. Si dos personas lo intentan a la vez, se crea una sola cuenta (lo asegura un candado `pg_advisory_xact_lock`). La clave de instalación ya no se usa y la podés borrar.

### Sumar a alguien del local

En **Usuarios** (solo para dueños), **Crear una cuenta** pide usuario, nombre, rol y una contraseña inicial. Pasásela en privado: la persona la cambia en **Cuenta**.

- **Empleado**: usa el panel, pero no entra a Usuarios ni a Registro.
- **Dueño**: además crea, edita y desactiva cuentas, pone contraseñas nuevas, cierra sesiones y ve el registro.
- Las cuentas no se borran. Se desactivan, lo que corta sus sesiones en el acto, y se pueden reactivar.
- Nadie puede desactivarse ni quitarse el rol de dueño a sí mismo, y siempre queda al menos un dueño activo. Conviene tener dos dueños, por si uno pierde la contraseña.

### Contraseñas y sesiones

- Las contraseñas se guardan con scrypt (N=2^15, r=8, p=3) y una sal al azar de 16 bytes. Tienen que tener 12 caracteres o más.
- Hay un límite de 5 intentos por IP cada 15 minutos (en memoria de cada instancia). Además, 5 fallos seguidos traban la cuenta 15 minutos. El mensaje es siempre "Usuario o contraseña incorrectos." o "Demasiados intentos, probá en unos minutos.": no dice si el usuario existe.
- La sesión va en la cookie `vergel_admin`: 32 bytes al azar, `httpOnly`, `secure` en producción, `SameSite=Strict` y solo para `/admin`. La base guarda el sha256 del token, nunca el token. Dura 8 horas y se cierra sola tras 2 horas sin uso.
- **Salir** cierra la sesión en la base, así que una cookie copiada deja de servir. Cambiar la contraseña cierra las otras sesiones de esa cuenta. Un dueño puede cerrar cualquier sesión desde Usuarios, por ejemplo la de un celular perdido.
- Si un dueño pierde la contraseña, otro dueño le pone una nueva desde Usuarios. Si no hay otro dueño, alguien con acceso a la base puede pasar a dueño otra cuenta (`UPDATE "AdminUser" SET role = 'OWNER' WHERE username = '<usuario>';`). Si no queda ninguna, se borran las cuentas (`DELETE FROM "AdminUser";`, el registro queda) y se vuelve a crear la primera con la clave de instalación.

### Qué guarda el registro

**Registro** (solo para dueños) muestra lo último, de a 50 por página:

- Entradas, salidas e intentos fallidos. De los fallidos guarda el motivo y el usuario que se intentó, solo si tiene forma de usuario: si alguien escribe la contraseña en ese campo, no queda guardada.
- La creación de la primera cuenta.
- Cuentas creadas, editadas (nombre o rol), desactivadas y reactivadas.
- Contraseñas cambiadas por su dueño o puestas por un dueño.
- Sesiones cerradas por un dueño.

No guarda contraseñas, tokens, IP ni datos de clientes. De la sesión guarda solo el navegador y el sistema (por ejemplo "Chrome en Android").

Para registrar cambios de otras partes del panel, usá `recordAudit(tx, { actor, action, entity, entityId, detail })` de `lib/admin/audit.ts` dentro de la misma transacción del cambio. `actor` es lo que devuelve `requireAdmin()`, y `action` sigue la forma `entidad.verbo` (por ejemplo `product.price_update`).

### Variables

- `ADMIN_SESSION_SECRET` ya no hace falta: borrala de Vercel. Si queda cargada, se ignora.
- `ADMIN_PASSWORD` es ahora la clave de instalación: solo sirve mientras no haya ninguna cuenta.

### Pruebas con base real

`test/integration/admin.test.ts` cubre:

- La primera cuenta se crea una sola vez, también con tres intentos simultáneos.
- El login y el bloqueo después de 5 fallos, también con 10 intentos en paralelo.
- El rechazo de sesiones cerradas, vencidas, sin uso y de cuentas desactivadas.
- El último dueño activo.
- El cambio de contraseña propio y el que hace un dueño.
- Que el registro no guarde contraseñas ni tokens.

## Envíos y legales

- **Zona de envíos**: en Sanity, Configuración del sitio → Envíos → "Zona de envíos" (por defecto "Corrientes
  Capital") y "Barrios con envío" (opcional). Si hay barrios cargados, el checkout obliga a elegir uno de la lista y
  el servidor lo vuelve a validar; si un pedido no cumple, `/api/checkout` responde 422 con `code: "delivery_area"`.
- **Datos legales**: Configuración del sitio → Datos legales (razón social, CUIT, condición frente al IVA, domicilio
  legal, correo). Lo vacío aparece como "Dato a completar" en el sitio.
- **Arrepentimientos**: llegan a `/admin/arrepentimientos`. Hay que contactar a la persona y confirmar el código
  dentro de las 24 horas, y después "Marcar resuelto". Detalle y fuentes en `docs/LEGALES.md`.

## Precios y stock a mano (mientras no haya sistema con API)

Mientras el sistema de gestión (POSBerry) no tenga API, la tienda vende con los precios y el stock que se cargan en el panel: **Admin → Precios y stock** (`/admin/productos`). Se pueden editar de a uno o importar en bloque desde un CSV.

### Activarlo: `ERP_MODE`

| Valor | Qué usa la tienda |
| --- | --- |
| `fake` (por defecto) | Datos simulados, para desarrollo. Lo que se carga en el panel se guarda pero la web no lo muestra (el panel lo avisa). |
| `manual` | Lo cargado en el panel. Cada cambio se copia enseguida a la web; la sincronización programada también lo lee. |

En producción, mientras no haya API: `ERP_MODE=manual` y sin `ERP_API_URL`. Un producto se vende en la web solo si tiene ficha en Sanity, precio mayor a 0 y está activo.

Cada venta web pagada descuenta el stock una sola vez (aunque Mercado Pago avise dos veces) y queda en el historial del producto como «Venta web». Si se vende más de lo cargado, el stock queda en 0 y aparece un error `sale-shortfall` en Sincronización.

**Importante:** las ventas web no llegan solas a POSBerry. Antes de exportar la lista de POSBerry para importarla acá, cargá en POSBerry las ventas web pagadas desde la última importación; si no, la importación vuelve a subir ese stock.

### Exportar desde POSBerry o Excel

1. Exportá la lista de artículos con código, precio y stock (o armá la planilla a mano).
2. Abrila en Excel y, antes de guardar, poné la columna del código con formato **Texto**: si no, Excel le saca los ceros adelante (`00123` → `123`) o lo pasa a notación científica (`1,23E+11`). La importación avisa en ese caso.
3. **Archivo → Guardar como → CSV UTF-8 (delimitado por comas)**. También se acepta CSV común (separado por `;`) y archivos en Windows-1252. Un `.xlsx` no: hay que guardarlo como CSV.
4. Hasta 1 MB y 5000 productos por archivo. Si es más grande, dividilo.

### Columnas

El encabezado puede estar en cualquiera de las primeras filas (si arriba hay un título). Se aceptan estos nombres, sin importar mayúsculas, tildes ni signos:

| Dato | Encabezados aceptados | Notas |
| --- | --- | --- |
| Código (obligatoria) | `sku`, `código`, `cod`, `código interno`, `cod interno` | Letras, números, `.`, `-` y `_`, hasta 40. Tiene que ser el mismo SKU que la ficha de Sanity. |
| Nombre | `nombre`, `descripción`, `producto`, `artículo` | Obligatorio para productos nuevos. |
| Precio | `precio final`, `precio de venta`, `precio venta`, `pvp`, `precio` | Obligatorio para productos nuevos. Si hay varias columnas, gana la primera de la lista. |
| Precio de lista (oferta) | `precio lista`, `precio de lista`, `precio anterior` | Vacío o 0: sin oferta. Si no supera al precio, se descarta. |
| Stock | `stock`, `stock actual`, `cantidad`, `existencia`, `existencias`, `saldo` | Hasta 3 decimales (kilos). Negativo: se carga 0 con un aviso. |
| Unidad | `unidad`, `unidad de medida` | `unidad`/`u`/`un` o `kg`/`kilo`. |

Las demás columnas se ignoran (la vista previa las lista). Una celda vacía no cambia ese dato. Un código repetido en el archivo no se aplica en ninguna de sus filas.

Números: formato argentino. `1.234,50` y `1234,50` son mil doscientos treinta y cuatro con cincuenta; `1234.50` también. **Ojo con `1.250`: se lee como mil doscientos cincuenta**, no como uno coma veinticinco. Para decimales usá coma (`1,25`).

### Vista previa y aplicar

1. **Importar CSV** → elegí el archivo → **Ver vista previa**. Todavía no cambia nada.
2. La vista previa muestra qué columnas usó, los productos nuevos, los cambios (antes → después), cuántos quedan igual y las filas con errores (esas no se aplican; el resto sí).
3. Avisos: un precio en 0 (deja de venderse) o que cambia más de 50 %. Si hay avisos, hay que marcar la casilla de confirmación.
4. **Aplicar cambios** escribe exactamente lo que se mostró, una sola vez. La vista previa vence a los 30 minutos; después hay que subir el archivo de nuevo.
5. Cada cambio queda en el historial del producto (quién, cuándo, «Importación CSV») con un enlace a la importación.

### Productos que no están en el archivo

**No se tocan**: no se desactivan ni cambian su stock. Para dejar de vender un producto, desmarcá **Se vende en la web** en el panel o poné el stock en 0. La columna `activo` del CSV exportado es solo informativa y la importación la ignora.

### Exportar

- **Precios y stock → Exportar CSV**: todos los productos con precio, stock, reservado y disponible. Se puede editar en Excel y volver a importar tal cual.
- **Pedidos → Exportar pedidos a CSV**: pedidos de un rango de hasta 90 días. **Tiene nombre y teléfono de los clientes**: guardalo en un lugar seguro y borralo cuando ya no haga falta.

Las celdas que empiezan con `=`, `+`, `-` o `@` salen con un apóstrofo adelante para que Excel no las ejecute como fórmula; la importación lo saca.
