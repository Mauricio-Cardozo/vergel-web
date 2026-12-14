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
