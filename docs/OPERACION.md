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
