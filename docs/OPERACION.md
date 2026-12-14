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

## Envíos y legales

- **Zona de envíos**: en Sanity, Configuración del sitio → Envíos → "Zona de envíos" (por defecto "Corrientes
  Capital") y "Barrios con envío" (opcional). Si hay barrios cargados, el checkout obliga a elegir uno de la lista y
  el servidor lo vuelve a validar; si un pedido no cumple, `/api/checkout` responde 422 con `code: "delivery_area"`.
- **Datos legales**: Configuración del sitio → Datos legales (razón social, CUIT, condición frente al IVA, domicilio
  legal, correo). Lo vacío aparece como "Dato a completar" en el sitio.
- **Arrepentimientos**: llegan a `/admin/arrepentimientos`. Hay que contactar a la persona y confirmar el código
  dentro de las 24 horas, y después "Marcar resuelto". Detalle y fuentes en `docs/LEGALES.md`.
