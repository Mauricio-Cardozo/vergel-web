# Auditoría de seguridad previa al lanzamiento

Informe de las pruebas que hicimos antes de publicar la tienda de Vergel. Cada
prueba dice qué se verificó, cómo, qué se esperaba y en qué estado quedó, para
no depender de "parece seguro": queda escrito qué se probó y qué falta.

- **Fecha:** 14/12/2026.
- **Versión auditada:** `develop` al 14/12/2026, con Next 16.5.1.
- **Alcance:**
  - la tienda (Next.js 16.5.1);
  - su API propia;
  - el panel `/admin`;
  - la base PostgreSQL;
  - la integración con Mercado Pago;
  - el contenido en Sanity;
  - la demo publicada en Netlify.
- **Fuera de alcance:**
  - la infraestructura de los proveedores (Netlify o Vercel, Supabase, Sanity, Mercado Pago);
  - el sistema de gestión, que todavía no está elegido.
- **Referencias:** [OWASP Top 10 2025](https://owasp.org/www-project-top-ten/) y [OWASP ASVS 5.0](https://asvs.owasp.org/).

> Las correcciones ya están unidas en `develop` y probadas con 305 tests
> automáticos (unitarios y de integración contra una base real), más el sondeo
> y ZAP sobre la tienda armada. No se probaron a mano en un navegador las
> pantallas del panel (usuarios, precios y stock, arrepentimientos): hacerlo
> está pendiente antes de lanzar.

## Cómo leer los estados

| Estado | Significado |
| --- | --- |
| Aprobada | Se probó y dio lo esperado. |
| Corregida | Falló en esta auditoría y ya está arreglada y vuelta a probar. |
| Pendiente | Falta hacerla o depende de una decisión o de un dato externo. |
| Riesgo aceptado | Se conoce, se explica por qué se acepta y qué lo mitiga. |
| No aplica | La tienda no tiene esa parte (se explica por qué). |

Prioridades: **Crítica** (bloquea el lanzamiento), **Alta** (resolver antes de
lanzar), **Media** (resolver en las primeras semanas), **Baja** (mejora).

## Herramientas usadas

| Herramienta | Versión | Para qué | Resultado |
| --- | --- | --- | --- |
| `scripts/auditoria/sondeo.sh` | propia | Cabeceras, archivos expuestos, métodos, CORS, errores, rutas privadas | Ver cada sección |
| npm audit | npm 11 | Dependencias con fallas conocidas | 36 → 22 alertas en producción, 0 críticas |
| gitleaks | 8.30.1 | Claves o contraseñas en el historial de git | 0 hallazgos |
| semgrep | 1.189.0 | Análisis estático (reglas TypeScript, React, Next.js, OWASP Top 10, secretos) | 7 avisos: 6 corregidos, 1 falso positivo |
| OWASP ZAP | 2.17.1 | Escaneo dinámico pasivo de la tienda armada | Ver [ZAP](#escaneo-dinámico-con-zap) |
| openssl / curl | sistema | Certificado, versiones de TLS, redirección a HTTPS | Ver infraestructura |

No usamos **nmap** porque no hay servidor propio: la tienda corre en la
plataforma (Netlify o Vercel) y escanear su infraestructura no nos corresponde
ni está autorizado. **Trivy** se cubre con npm audit (dependencias) y gitleaks
(secretos); no hay imágenes de contenedor ni infraestructura como código. **Mozilla
Observatory** se reemplazó por la revisión de cabeceras del sondeo; conviene
correrlo cuando esté el dominio definitivo.

## 1. Endpoints y API

La API propia tiene cinco rutas, todas en `app/api/`:

| Ruta | Acceso | Límite por IP |
| --- | --- | --- |
| `POST /api/cart/quote` | público (cotiza el carrito) | 60 por minuto |
| `POST /api/checkout` | público (crea el pedido y el pago) | ver A3 |
| `GET/POST /api/internal/sync-stock` | token secreto | 10 por minuto |
| `POST /api/revalidate` | firma de Sanity | 30 por minuto |
| `POST /api/webhooks/mercadopago` | firma de Mercado Pago | 120 por minuto |

Además, el panel usa acciones del servidor (Server Actions), que también son
endpoints públicos y revisan la sesión cada una por su cuenta.

| ID | Prueba | Prioridad | Cómo se verificó | Esperado | Estado |
| --- | --- | --- | --- | --- | --- |
| A1 | Endpoints privados piden credenciales | Crítica | Sondeo: sync-stock sin token y con token falso; revalidate y webhook sin firma | 401 (o 503 si falta configurar el secreto) | Aprobada |
| A2 | Nadie ve pedidos ajenos (IDOR) | Crítica | `/pedido/<id inventado>`; revisión de `app/pedido/[id]` | 404; la página no muestra datos personales | Aprobada |
| A3 | Límite de pedidos por IP | Crítica | 14 POST a `/api/checkout` con `X-Forwarded-For` distinto cada uno | 429 al superar el límite, mande la IP que mande | Corregida (test: 20 pedidos simultáneos, pasan 10) |
| A4 | Un bot no puede acaparar el stock con pedidos sin pagar | Alta | Test de integración: tercer pedido pendiente del mismo teléfono | Rechazado con 429 | Corregida |
| A5 | Otro sitio no puede crear pedidos desde el navegador de un visitante (CSRF) | Alta | POST con `Content-Type: text/plain` y con `Sec-Fetch-Site: cross-site` | 415 y 403 | Corregida |
| A6 | Solo se aceptan los métodos necesarios | Media | Sondeo: PUT, DELETE y PATCH en las cinco rutas | 405 | Aprobada |
| A7 | CORS cerrado a otros orígenes | Alta | Sondeo: preflight y POST con `Origin` ajeno | Sin `Access-Control-Allow-Origin` | Aprobada |
| A8 | El servidor valida todo lo que recibe | Crítica | Revisión de código: zod en carrito, pedido, webhook, revalidate, filtros del panel y formularios; tests de esquemas | Datos inválidos rechazados | Aprobada |
| A9 | No se pueden descubrir datos por las respuestas (enumeración) | Media | Pedido inexistente y mal formado; login con usuario inexistente; formulario de arrepentimiento | Misma respuesta en todos los casos | Aprobada |
| A10 | Errores genéricos, sin trazas | Alta | Sondeo: JSON roto, SKU con `<script>`, cuerpo de 300 KB | `{"error":"Pedido inválido"}` sin detalles | Aprobada |
| A11 | Cuerpos demasiado grandes no agotan recursos | Media | Sondeo: 300 KB a `/api/cart/quote` | 400 o 413, el servidor sigue respondiendo | Aprobada |
| A12 | Precios y totales siempre del servidor | Crítica | Test de integración: precio inventado en el pedido | Se ignora; el total sale de la base | Aprobada |
| A13 | El aviso de Mercado Pago es auténtico y se procesa una sola vez | Crítica | Tests: firma inválida, id cambiado, aviso repetido, monto distinto | 401; el pago se aplica una vez; alerta si no coincide el monto | Aprobada |

Detalle de A3: antes de la corrección, la IP se tomaba del primer valor de
`X-Forwarded-For`, que manda el navegador. Con un valor distinto en cada
pedido nunca se llegaba al límite, y además el contador vivía en la memoria
de cada servidor. La corrección:

- la IP sale de la cabecera que pone la plataforma y que el cliente no puede elegir;
- el contador está en la base, así que vale para todos los servidores a la vez.

Detalle de A13: no se controla la antigüedad del aviso (`ts`). Se acepta
porque el pago siempre se consulta a Mercado Pago antes de aplicarlo y el
procesamiento es idempotente: un aviso repetido no cambia nada.

## 2. Base de datos y exposición de información

| ID | Prueba | Prioridad | Cómo se verificó | Esperado | Estado |
| --- | --- | --- | --- | --- | --- |
| B1 | Credenciales de la base fuera del navegador | Crítica | Variables `NEXT_PUBLIC_` y búsqueda de nombres de secretos en `.next/static` tras compilar | Solo datos públicos de Sanity y la URL del sitio | Aprobada |
| B2 | Sin contraseñas ni tokens en GitHub | Crítica | gitleaks sobre todo el historial y todas las ramas | 0 hallazgos | Aprobada |
| B3 | Consultas parametrizadas, sin SQL armado con texto del usuario | Crítica | Prisma y `$executeRaw` con plantillas; búsqueda de `Unsafe` y `Prisma.raw` | Ninguna consulta concatenada | Aprobada |
| B4 | Las respuestas no traen datos de más | Alta | Revisión de `/api/cart/quote`, `/api/checkout` y `/pedido/[id]` | Solo producto, precio, stock, id y estado | Aprobada |
| B5 | Contraseñas guardadas con hash, nunca en texto | Crítica | Revisión y tests del cifrado de contraseñas del panel | scrypt con sal aleatoria | Corregida |
| B6 | La API pública de Supabase no expone las tablas | Alta | Configuración del proyecto en Supabase | Data API apagada o RLS activo en todas las tablas | Pendiente |
| B7 | Mínimo privilegio en la cuenta que usa la app | Media | Configuración de roles en Supabase | Usuario de la app sin permisos de administración | Pendiente |
| B8 | Copias de seguridad protegidas y probadas | Alta | Plan de Supabase y prueba de restauración | Copia diaria y una restauración probada | Pendiente |
| B9 | Retención de datos personales de pedidos | Media | Decisión de Vergel | Borrar o anonimizar después de un plazo definido | Pendiente |

Detalle de B6, importante para quien configure Supabase: Supabase publica una
API REST (Data API) sobre las tablas del esquema `public`. La tienda no la
usa, porque se conecta con Prisma. Pero si queda encendida y sin RLS, alguien
con la clave pública del proyecto podría leer los pedidos. Hay dos opciones:

- apagar la Data API en *Project Settings → Data API*;
- o activar RLS en todas las tablas, sin políticas. Prisma entra con el rol
  dueño de las tablas, que no está sujeto a RLS, así que la tienda sigue
  funcionando.

El asesor de seguridad de Supabase (*Advisors → Security*) tiene que quedar
sin errores.

## 3. Vulnerabilidades web (OWASP)

| ID | Prueba | Prioridad | Cómo se verificó | Esperado | Estado |
| --- | --- | --- | --- | --- | --- |
| C1 | XSS: no se ejecuta JavaScript cargado por un usuario | Crítica | React escapa todo el texto; el único `dangerouslySetInnerHTML` es el JSON-LD de producto, que escapa `<` (semgrep lo marca; revisado, es falso positivo); CSP como segunda barrera | Lo cargado se muestra como texto | Aprobada |
| C2 | Inyección SQL | Crítica | Ver B3 | Sin consultas concatenadas | Aprobada |
| C3 | CSRF | Alta | Server Actions: Next compara `Origin` con `Host`. Cookie del panel `SameSite=Strict`. API: ver A5 | Acciones desde otro sitio rechazadas | Corregida |
| C4 | SSRF: el servidor no llama a direcciones que elige el usuario | Media | Revisión: solo se llama a Sanity, Mercado Pago y al sistema de gestión, con direcciones de configuración. Next 16.5.1 corrige los SSRF conocidos del optimizador de imágenes | Ninguna URL sale de datos del usuario | Aprobada |
| C5 | Path traversal | Media | Sondeo: `/pedido/../../etc/passwd`; no se leen archivos según la entrada | 400 o 404 | Aprobada |
| C6 | Redirecciones abiertas | Media | Las redirecciones son a rutas fijas. `?next=` se ignora. El enlace de pago lo arma el servidor | Nunca redirige a un sitio externo elegido por el usuario | Aprobada |
| C7 | Control de acceso en el panel | Crítica | Cada página y cada acción del panel revisa la sesión. Usuarios y Registro solo para el rol dueño. Tests de integración | Sin sesión, al login; sin rol, sin acceso | Corregida |
| C8 | Subida de archivos | Media | Solo existe la importación de CSV en el panel: con sesión, tope de 1 MB y 5.000 filas, se valida el tipo y no se guarda el archivo | Archivos de otro tipo o tamaño, rechazados | Corregida |
| C9 | Configuración insegura (cabeceras) | Alta | Sondeo y `next start` local | CSP, HSTS, nosniff, anti-iframe, Referrer y Permissions | Corregida |
| C10 | Manejo de sesiones | Alta | Copiar la cookie del panel, cerrar sesión y volver a usarla | La cookie copiada deja de servir | Corregida |

Detalle de C9: la política de contenido (CSP) que se está agregando permite scripts en línea
(`'unsafe-inline'`). Next los usa para cargar la página, y la alternativa con
*nonce* obliga a que todas las páginas se generen en cada visita, con lo que
el catálogo dejaría de ser estático y rápido. Aun así, va a bloquear:

- scripts de otros dominios;
- objetos embebidos;
- cambios de `base`;
- formularios que envíen datos a otro sitio;
- que otro sitio meta la tienda en un iframe.

El Studio de Sanity (`/studio`) va a tener su propia política, porque necesita
hablar con la API de Sanity.

## 4. Servidor e infraestructura

| ID | Prueba | Prioridad | Cómo se verificó | Esperado | Estado |
| --- | --- | --- | --- | --- | --- |
| D1 | HTTPS obligatorio | Crítica | `curl http://…` | 301 a https | Aprobada |
| D2 | HSTS | Alta | Cabeceras de la demo | `max-age` de un año | Aprobada |
| D3 | Certificado válido y con renovación automática | Alta | `openssl s_client`: emisor DigiCert, vence el 19/03/2027 y lo renueva la plataforma | Válido | Aprobada |
| D4 | Sin versiones viejas de TLS | Media | `openssl s_client -tls1` y `-tls1_1` | Rechazadas | Aprobada |
| D5 | `.env`, `.git`, copias y configuración inaccesibles | Crítica | Sondeo sobre 17 rutas, incluidos `/.env`, `/.git/config`, `/backup.sql`, `/database.sqlite`, `/phpinfo.php` y `/debug`, más los mapas de fuente | 404 en todas | Aprobada |
| D6 | Modo debug apagado | Alta | Producción con `next build` / `next start`; errores genéricos | Sin trazas ni páginas de depuración | Aprobada |
| D7 | Panel de administración protegido | Crítica | Sondeo: `/admin` y subrutas sin sesión; cabeceras `noindex`, `no-store` y `X-Frame-Options: DENY` | 307 al login | Aprobada |
| D8 | Dependencias y servicios actualizados | Alta | Next 16.1.6 tenía 42 avisos publicados, 2 críticos según npm audit; se pasó a 16.5.1. Se agregó Dependabot | Sin avisos críticos | Corregida |
| D9 | Puertos, SSH y firewall | Crítica | No hay servidor propio: en Netlify o Vercel solo existen 80 y 443, a cargo de la plataforma | — | No aplica |
| D10 | Entornos de prueba sin datos reales | Media | Las vistas previas de cada deploy son públicas por URL | Previews con datos ficticios y credenciales de prueba de Mercado Pago | Riesgo aceptado |
| D11 | Protección ante denegación de servicio | Media | La red de la plataforma absorbe tráfico; páginas estáticas cacheadas; límites por IP en la API | El sitio sigue respondiendo | Riesgo aceptado |

Si en lugar de Netlify o Vercel se elige un VPS, D9 pasa a ser crítica y hay
que sumar:

- SSH solo con clave y sin entrar como root;
- firewall con únicamente los puertos 22, 80 y 443;
- actualizaciones automáticas de seguridad;
- certificados renovados solos;
- la base sin exposición a Internet;
- copias de seguridad fuera del servidor.

Ese mantenimiento entra en el costo mensual.

## 5. Privacidad y cuestiones legales

| ID | Prueba | Prioridad | Cómo se verificó | Esperado | Estado |
| --- | --- | --- | --- | --- | --- |
| E1 | Política de privacidad (Ley 25.326) | Alta | Página `/legales/privacidad` | Qué datos, para qué, quién es responsable, terceros, derechos y leyenda de la AAIP | Corregida; faltan datos de Vergel |
| E2 | Términos y condiciones, devoluciones | Alta | Página `/legales/terminos` | Vendedor, precios con IVA, envíos, revocación de 10 días, jurisdicción | Corregida; faltan datos de Vergel |
| E3 | Botón de arrepentimiento (Res. 424/2020) | Alta | Enlace en el pie de todas las páginas y formulario con código de solicitud | Visible y funcionando | Corregida |
| E4 | Identificación del vendedor | Alta | Razón social, CUIT, domicilio y condición frente al IVA en siteSettings | Datos reales cargados | Pendiente (Vergel) |
| E5 | Solo los datos necesarios | Media | Formulario: nombre, teléfono, email opcional y dirección solo si hay envío | Nada de más | Aprobada |
| E6 | Terceros que reciben datos | Media | Política: Mercado Pago, hosting, base y Sanity | Listados | Corregida |
| E7 | Transferencia internacional | Media | Los servidores de los proveedores están fuera de Argentina | Mencionado en la política; revisión profesional | Pendiente |
| E8 | Inscripción de la base ante la AAIP | Media | Consulta a la AAIP o a un profesional | Inscripta si corresponde | Pendiente (Vergel) |
| E9 | Licencias de recursos | Media | Fuentes Lexend y Patrick Hand con licencia OFL incluida (`app/fonts/LICENSE.txt`); íconos lucide (ISC) | Uso comercial permitido | Aprobada |
| E10 | Permiso de uso de imágenes y del dibujo de la nutria | Media | Confirmación de Vergel | Por escrito | Pendiente (Vergel) |
| E11 | La tienda no toca datos de tarjetas | Crítica | Checkout Pro: el pago se hace en Mercado Pago | Ningún dato de tarjeta pasa por nuestro servidor | Aprobada |

El detalle legal y sus fuentes están en `docs/LEGALES.md`. Los textos son una
base: tienen que reflejar lo que la tienda hace de verdad y conviene que los
revise un profesional antes de publicar.

## 6. Dependencias, código y monitoreo

| ID | Prueba | Prioridad | Cómo se verificó | Esperado | Estado |
| --- | --- | --- | --- | --- | --- |
| F1 | Dependencias vulnerables | Alta | `npm audit --omit=dev` | Sin críticas; el resto justificado | Corregida |
| F2 | Paquetes abandonados o sospechosos | Media | Revisión de `package.json`: todos son proyectos mantenidos (Next, React, Prisma, Sanity, SDK oficial de Mercado Pago, zod, pg, lucide) | Sin paquetes raros | Aprobada |
| F3 | Scripts de instalación | Media | npm no corre scripts de dependencias sin aprobarlos; el único propio es `prisma generate` | Nada se ejecuta solo al instalar | Aprobada |
| F4 | Secretos en el repositorio | Crítica | gitleaks | 0 | Aprobada |
| F5 | Permisos de GitHub Actions | Media | CI con `contents: read`; sincronización con `permissions: {}`; acciones fijadas por hash | Mínimos permisos | Corregida |
| F6 | Logs sin contraseñas, tokens ni datos personales | Alta | Revisión de los 15 `console.*` y de `SyncLog` | Solo mensajes técnicos y números de pedido | Aprobada |
| F7 | Alertas ante errores y actividad rara | Media | Panel de sincronización con errores; alertas de pago revertido o monto distinto; registro de acciones del panel | Que alguien se entere a tiempo | Pendiente: aviso automático al dueño y monitoreo de caída |
| F8 | Copias de seguridad y restauración | Alta | Ver B8 | Probado | Pendiente |
| F9 | Análisis estático | Media | semgrep | Sin hallazgos reales abiertos | Corregida |

Detalle de F1: después de actualizar Next, npm audit muestra 22 alertas (8
altas, 14 moderadas). Todas vienen de herramientas de línea de comandos:

- la CLI de Prisma (`effect`);
- la CLI de Sanity (`tar`, `js-yaml`, `smol-toml`, `minimatch` y otras).

Esas herramientas corren al compilar o en la computadora de quien programa, y
la tienda nunca las ejecuta ante un pedido. El "arreglo" que propone npm es
bajar a versiones mayores viejas, que traen más problemas. Se acepta el riesgo
y Dependabot va a proponer la actualización cuando salga el parche.

## 7. Pruebas prácticas

| Prueba | Esperado | Resultado | Estado |
| --- | --- | --- | --- |
| Entrar a una ruta privada sin iniciar sesión | 401 o redirección al login | `/admin/*` → 307 al login | Aprobada |
| Acceder a un recurso de otro usuario | 403 o 404 | `/pedido/<id ajeno>` → 404; los ids son aleatorios | Aprobada |
| Enviar campos inesperados | Se rechazan o se ignoran | zod descarta los campos que no están en el esquema; el precio enviado se ignora | Aprobada |
| Enviar datos demasiado grandes | Se rechazan sin agotar recursos | 300 KB → 400 | Aprobada |
| Enviar solicitudes repetidas | Límite por IP | Se esquiva con una IP inventada | Corregida |
| Subir un archivo con extensión no permitida | Se rechaza | La importación del panel va a aceptar solo CSV de hasta 1 MB | Corregida |
| HTML o JavaScript en formularios | Se muestra como texto | React escapa todo el texto | Aprobada |
| Provocar un error interno | Sin trazas ni secretos | Mensaje genérico | Aprobada |
| Acceder a archivos de configuración | Acceso denegado | 404 en las 17 rutas probadas | Aprobada |
| Usar una sesión cerrada o revocada | No permite seguir | La cookie copiada sigue sirviendo después de cerrar sesión | Corregida |
| Restaurar una copia de seguridad | Se recuperan los datos | Depende del plan de base elegido | Pendiente |

## Escaneo dinámico con ZAP

Escaneo pasivo de ZAP 2.17.1 sobre la tienda armada (`next start`, sin el Studio): **0 alertas altas, 2 medias, 1 baja, 2 informativas**.

| Alerta | Riesgo | Qué es | Decisión |
| --- | --- | --- | --- |
| CSP: `script-src 'unsafe-inline'` | Media | La política permite scripts en línea | Riesgo aceptado: ver C9 |
| CSP: `style-src 'unsafe-inline'` | Media | Ídem para estilos | Riesgo aceptado: ver C9 |
| Redirección grande en `/admin` | Baja | `/admin` redirige al login con el cuerpo de la página | No expone datos; es la página de login |
| Content-Type faltante en `/api/` | Informativa | Esa ruta no existe y responde vacío | Sin impacto |
| Aplicación web moderna | Informativa | Aviso del escáner | Sin impacto |

Es un escaneo pasivo (mira respuestas, no ataca). Falta repetirlo, y hacer
uno activo, contra el hosting definitivo.

## Riesgos que quedan

- **Bots con muchas IPs y teléfonos distintos.** Los topes frenan a un atacante
  común, pero no a una red de bots. Si pasa, el siguiente paso es activar la
  protección contra bots de la plataforma.
- **`'unsafe-inline'` en la CSP.** Explicado en C9.
- **Panel en el mismo dominio que la tienda.** Si algún día hiciera falta más
  aislamiento, se puede mover a un subdominio.
- **Datos que dependen de Vergel y del hosting:** B6, B7, B8, E4, E7, E8 y E10.

## Cómo repetir la auditoría

```bash
# Sondeo de solo lectura contra cualquier copia de la tienda
scripts/auditoria/sondeo.sh https://la-url-de-la-tienda

# Dependencias de producción
npm audit --omit=dev

# Secretos en todo el historial (con gitleaks instalado)
gitleaks git --redact --log-opts="--all" .

# Análisis estático (con semgrep instalado)
semgrep scan --metrics off --config p/typescript --config p/react \
  --config p/nextjs --config p/owasp-top-ten --config p/secrets \
  --exclude node_modules --exclude lib/generated --exclude .next .
```

Conviene repetirla antes de cada lanzamiento grande y una vez por mes, junto
con las actualizaciones que proponga Dependabot.
