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
