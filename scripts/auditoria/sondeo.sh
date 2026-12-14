#!/usr/bin/env bash
# Uso: sondeo.sh <url-base>   Pruebas de solo lectura y bajo volumen.
B="${1%/}"
c() { curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$@"; }
echo "== Cabeceras de /"
curl -sI --max-time 20 "$B/" | grep -iE '^(content-security-policy|strict-transport-security|x-frame-options|x-content-type-options|referrer-policy|permissions-policy|cross-origin-[a-z-]+|x-powered-by|server|cache-control):' | cut -c1-160
echo "== Archivos sensibles (esperado 404)"
for p in /.env /.env.local /.env.example /.git/config /.git/HEAD /backup.sql /database.sqlite /phpinfo.php /debug /prisma/schema.prisma /package.json /next.config.ts /.next/BUILD_ID /netlify.toml /AGENTS.md /lib/db.ts /docs/OPERACION.md; do printf '%-24s %s\n' "$p" "$(c "$B$p")"; done
chunk=$(curl -s --max-time 20 "$B/" | grep -oE '/_next/static/chunks/[^"]+\.js' | head -1)
[ -n "$chunk" ] && printf '%-24s %s\n' "mapa de fuente" "$(c "$B$chunk.map")"
echo "== Métodos no permitidos (esperado 405)"
for p in /api/checkout /api/cart/quote /api/webhooks/mercadopago /api/revalidate /api/internal/sync-stock; do for m in PUT DELETE PATCH; do printf '%-28s %-6s %s\n' "$p" "$m" "$(c -X $m "$B$p")"; done; done
echo "== CORS desde otro origen (esperado sin Access-Control-Allow-Origin)"
curl -s -D - -o /dev/null --max-time 20 -X OPTIONS -H 'Origin: https://otro-sitio.example' -H 'Access-Control-Request-Method: POST' "$B/api/checkout" | grep -iE '^(HTTP|access-control)' 
curl -s -D - -o /dev/null --max-time 20 -X POST -H 'Origin: https://otro-sitio.example' -H 'Content-Type: application/json' --data '{"lines":[]}' "$B/api/cart/quote" | grep -iE '^(HTTP|access-control)'
echo "== Errores (esperado mensaje genérico, sin trazas)"
curl -s --max-time 20 -X POST -H 'Content-Type: application/json' --data '{malo' "$B/api/cart/quote"; echo
curl -s --max-time 20 -X POST -H 'Content-Type: application/json' --data '{"lines":[{"sku":"<script>alert(1)</script>","quantity":1}]}' "$B/api/cart/quote" | cut -c1-200; echo
head -c 300000 /dev/zero | tr '\0' 'a' | curl -s --max-time 20 -X POST -H 'Content-Type: application/json' --data-binary @- -w ' [%{http_code}]' "$B/api/cart/quote" | cut -c1-200; echo
echo "== Endpoints internos sin credenciales (esperado 401/503)"
printf '%-36s %s\n' "GET sync-stock sin token" "$(c "$B/api/internal/sync-stock")"
printf '%-36s %s\n' "GET sync-stock token falso" "$(c -H 'Authorization: Bearer 0123456789abcdef0123' "$B/api/internal/sync-stock")"
printf '%-36s %s\n' "POST revalidate sin firma" "$(c -X POST -H 'Content-Type: application/json' --data '{}' "$B/api/revalidate")"
printf '%-36s %s\n' "POST webhook MP sin firma" "$(c -X POST -H 'Content-Type: application/json' --data '{"type":"payment","data":{"id":"123"}}' "$B/api/webhooks/mercadopago?data.id=123&type=payment")"
echo "== Rutas privadas y pedidos ajenos"
printf '%-36s %s\n' "/admin sin sesión" "$(c "$B/admin")"
printf '%-36s %s\n' "/admin/pedidos/x sin sesión" "$(c "$B/admin/pedidos/x")"
printf '%-36s %s\n' "/admin/sincronizacion sin sesión" "$(c "$B/admin/sincronizacion")"
printf '%-36s %s\n' "/pedido/<id inventado>" "$(c "$B/pedido/cabcdefghijklmnopqrstuvw")"
printf '%-36s %s\n' "/pedido/../../etc/passwd" "$(c --path-as-is "$B/pedido/../../etc/passwd")"
printf '%-36s %s\n' "login con ?next= externo" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$B/admin/login?next=https://otro-sitio.example")"
