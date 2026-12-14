# Legales de la tienda online

Qué exige la normativa argentina a la tienda, qué está implementado, qué tiene que completar Vergel y qué conviene
que revise un profesional. Relevado el 14 de diciembre de 2026 con fuentes oficiales (Boletín Oficial, InfoLEG /
argentina.gob.ar/normativa, AAIP). **Esto no es asesoramiento legal**: antes de publicar, que lo revise un abogado o
contador.

## Resumen de lo implementado

| Requisito | Dónde está |
| --- | --- |
| Botón de arrepentimiento a simple vista y desde el primer acceso | Franja arriba del encabezado (todas las páginas) y botón destacado en el pie |
| Formulario sin registración, con código de seguimiento inmediato | `/legales/arrepentimiento` → `POST /api/arrepentimiento` → tabla `RevocationRequest` |
| Gestión de los pedidos de arrepentimiento | `/admin/arrepentimientos` (lista, enlace al pedido, "Marcar resuelto") |
| Datos del vendedor (razón social, CUIT, IVA, domicilio, correo) | Sanity → Configuración del sitio → grupo "Datos legales"; se muestran en el pie, en Términos y en Privacidad |
| Información del derecho de arrepentimiento antes de comprar, destacada | Aviso en negrita arriba de los botones del checkout, Términos, FAQ y página del pedido |
| Términos y condiciones | `/legales/terminos` |
| Política de privacidad con la leyenda de la AAIP | `/legales/privacidad` |
| Envíos solo dentro de la zona configurada | Checkout (aviso, casilla obligatoria, barrio), validación en el servidor y Términos |
| Enlace a Defensa del Consumidor | Pie y Términos (voluntario, ver abajo) |

Los datos que falten en Sanity se muestran como **"Dato a completar"**: el sitio nunca inventa razón social, CUIT ni
domicilio. Las páginas legales se regeneran cada hora y al publicar en Sanity (como el resto del contenido).

## Lo que tiene que hacer Vergel

1. Cargar en Sanity (Configuración del sitio → Datos legales): **razón social**, **CUIT** (se valida el dígito
   verificador), **condición frente al IVA** (viene "Responsable inscripto": confirmarla), **domicilio legal** y
   **correo de contacto**. Hasta que estén, el sitio muestra "Dato a completar" en rojo.
2. Revisar los pedidos de `/admin/arrepentimientos` todos los días: hay que contactar a la persona, confirmarle el
   código y efectivizar la revocación **dentro de las 24 horas** (Disp. 954/2025, art. 5°). Marcar resuelto al
   terminar.
3. Atender consultas y reclamos por WhatsApp y correo en horario comercial (Disp. 954/2025, art. 6°).
4. Cargar la zona de envíos y, si quiere, la lista de barrios (Configuración del sitio → Envíos).
5. Decidir con un profesional los puntos de "Para revisar con un profesional".

## Fuentes y qué dicen

### Botón de arrepentimiento

- **Disposición SSDCyLC 954/2025** (Subsecretaría de Defensa del Consumidor y Lealtad Comercial, firmada el
  03/09/2025, BO 04/09/2025): <https://www.boletinoficial.gob.ar/detalleAviso/primera/330827/20250904>
  - Art. 1°: quien comercialice por internet debe tener un enlace con la leyenda "BOTÓN DE ARREPENTIMIENTO", **"a
    simple vista, en lugar destacado y en el primer acceso"** al sitio. No se puede exigir registración previa ni
    otro trámite (arts. 34 Ley 24.240 y 1110 CCyC).
  - Art. 3°: no corresponde en los casos del art. 1116 CCyC (salvo pacto), productos ya usados o consumidos,
    compras con fines de reventa o para procesos productivos, y **productos perecederos**.
  - Art. 4°: "botón de baja" para servicios (no aplica: Vergel vende productos).
  - Art. 5°: dentro de las **24 horas** y por el mismo medio, informar al consumidor el **código de identificación**
    de la solicitud y efectivizar la revocación.
  - Art. 6°: atención al consumidor en horario no inferior al comercial; informar en el sitio el teléfono o canal
    para consultas y reclamos y el área responsable.
  - Art. 8°: 60 días para adecuarse. Art. 10: **abroga la Res. SCI 424/2020** (y deroga la Res. 316/2018).
- Res. SCI 424/2020, ya abrogada (para contexto): <https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-424-2020-342869>
- **Disposición DNDCyAC 3/2026** (BO 06/02/2026): el proveedor puede pedir pasos razonables para verificar la
  identidad antes de procesar una baja o arrepentimiento:
  <https://www.boletinoficial.gob.ar/detalleAviso/primera/338248/20260206>. Por eso el formulario y la página avisan
  que se puede pedir confirmar que la compra es de quien la pide.

Cómo lo cumple el sitio: el enlace está en una franja fija arriba del encabezado en todas las páginas (también en
la primera pantalla del celular) y como botón en el pie. El formulario pide número de pedido (opcional), nombre,
teléfono o correo y comentario; no pide cuenta. Al enviarlo se muestra al instante un código `ARR-XXXXX` (sin
letras confusas como O/0 o I/1). La respuesta es la misma exista o no el pedido, para que no se pueda averiguar qué
números de pedido existen; el cruce con el pedido se ve solo en el panel. El endpoint tiene límite de 5 envíos cada
10 minutos por IP y valida todo con zod.

### Derecho de arrepentimiento (plazo y forma)

- **Ley 24.240 de Defensa del Consumidor**, art. 34 (texto según Ley 26.361): 10 días corridos desde la entrega o
  la celebración del contrato, lo último que ocurra; irrenunciable; debe informarse por escrito en forma clara y
  notoria; los gastos de devolución son del vendedor.
  <https://www.argentina.gob.ar/normativa/nacional/ley-24240-638/actualizacion>
  - Art. 11: la garantía legal rige para cosas muebles **no consumibles** (3 meses usadas, 6 meses las demás).
- **Código Civil y Comercial** (Ley 26.994), arts. 1109 a 1116:
  <https://www.argentina.gob.ar/normativa/nacional/ley-26994-235975/actualizacion>
  - 1109: en contratos a distancia, el lugar de cumplimiento es donde el consumidor recibió o debía recibir la
    prestación, y eso fija la jurisdicción; la cláusula de prórroga se tiene por no escrita.
  - 1110: 10 días, irrenunciable; si vence en día inhábil se prorroga al primer hábil.
  - 1111: el proveedor debe informar el derecho **en caracteres destacados, inmediatamente antes** de que el
    consumidor acepte; si no lo informa, el derecho no se extingue.
  - 1112 a 1115: notificación por escrito o medio electrónico, restitución recíproca y sin gasto para el
    consumidor.
  - 1116: excepciones (productos personalizados o que por su naturaleza no pueden devolverse o se deterioran
    rápido; software; prensa).

Cómo lo cumple el sitio: aviso en negrita arriba de los botones de pago del checkout, explicación completa en
Términos y en la página del arrepentimiento, recordatorio en la página del pedido y en la FAQ.

### Información que debe mostrar el sitio

- **Res. SCI 270/2020** (BO 08/09/2020, incorpora la Res. GMC 37/19 del Mercosur sobre comercio electrónico), vigente:
  <https://www.argentina.gob.ar/normativa/nacional/norma-341933/texto>. Exige, en lugar de fácil visualización y
  antes de contratar: nombre comercial y razón social, domicilio físico y electrónico, correo de atención al
  consumidor, número de identificación tributaria (CUIT), precio final con impuestos, condiciones de la oferta,
  formas de pago y entrega, garantías.

Cómo lo cumple el sitio: pie de página con razón social, CUIT, condición frente al IVA y domicilio legal; bloque
completo del vendedor en Términos y Privacidad; precios finales con IVA; condiciones de pago, entrega y zona de
envíos en Términos.

### Defensa del Consumidor: enlace

- La **Res. SCI 274/2021** obligaba a poner un enlace "Defensa de las y los Consumidores. Para reclamos ingrese aquí"
  (<https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-274-2021-348345>). Fue **abrogada por el art. 5°
  de la Disposición SSDCyLC 890/2025** (14/08/2025, BO 19/08/2025), que crea la Ventanilla Federal Única de Reclamos
  y no repite esa obligación: <https://www.argentina.gob.ar/normativa/nacional/norma-416600/texto>.
- Conclusión: **a nivel nacional ya no es obligatorio**. Se dejó un enlace voluntario a la página oficial para
  iniciar un reclamo: <https://www.argentina.gob.ar/servicio/iniciar-un-reclamo-ante-defensa-del-consumidor>. El
  enlace anterior del pie (`argentina.gob.ar/produccion/defensadelconsumidor`) solo redirigía.

### Datos personales

- **Ley 25.326** de Protección de los Datos Personales, vigente (hay un proyecto de ley nueva en el Congreso, sin
  sanción a la fecha): <https://www.argentina.gob.ar/normativa/nacional/ley-25326-64790/actualizacion>
  - Art. 6°: al pedir datos hay que informar finalidad, destinatarios, existencia de la base y quién es el
    responsable (con domicilio), si los datos son obligatorios u opcionales, las consecuencias de no darlos o darlos
    mal, y los derechos de acceso, rectificación y supresión.
  - Art. 12: no se pueden transferir datos a países sin protección adecuada, salvo excepciones (por ejemplo,
    consentimiento expreso; ver Decreto 1558/2001).
  - Art. 14: acceso dentro de 10 días corridos, gratis cada seis meses salvo interés legítimo.
  - Art. 16: rectificación o supresión dentro de 5 días hábiles.
  - Art. 21: registro de las bases de datos privadas destinadas a dar informes.
- **Decreto 1558/2001** (reglamentario): art. 1° (las bases "destinadas a dar informes" incluyen las que exceden el
  uso exclusivamente personal) y art. 12 (la prohibición de transferir no rige con consentimiento expreso; la
  adecuación puede lograrse con cláusulas contractuales).
- **Res. AAIP 14/2018** (BO 09/03/2018), que reemplazó a la Disposición DNPDP 10/2008:
  <https://www.argentina.gob.ar/normativa/nacional/norma-307621/texto>. Art. 2°: la información del art. 6° debe
  estar en forma clara y visible antes de recolectar datos. Art. 3°: **leyenda obligatoria** de la AAIP, que la
  política de privacidad reproduce textual.
- Transferencias internacionales (lista de países adecuados, que **no incluye a Estados Unidos**, y mecanismos:
  consentimiento, cláusulas modelo de la Disp. 60/2016, Res. AAIP 198/2023, Res. AAIP 188/2026, normas corporativas
  vinculantes): <https://www.argentina.gob.ar/aaip/datospersonales/transferencias-internacionales>
- Portal de la AAIP: <https://www.argentina.gob.ar/aaip/datospersonales>

Cómo lo cumple el sitio: la política de privacidad informa responsable (datos del vendedor), datos que se juntan,
finalidad, destinatarios (Mercado Pago, alojamiento y base de datos, WhatsApp), qué es obligatorio, consecuencias,
derechos y plazos, la leyenda de la AAIP y el uso del almacenamiento del navegador (solo el carrito; no hay cookies
de publicidad ni analítica). El formulario de arrepentimiento enlaza a la política. Los logs del servidor no guardan
datos personales.

### Provincia de Corrientes

Se revisaron la Ley 4811 (adhesión a la Ley 24.240), la Ley 6181 y la Ley 6219 (cartel físico en el local). **No se
encontró una obligación provincial específica para sitios web**, pero no se pudo confirmar con una fuente oficial
consolidada: revisarlo con un profesional local.

## Para revisar con un profesional

- **Transferencia internacional de datos**: el alojamiento, la base de datos y Mercado Pago pueden guardar datos en
  Estados Unidos u otros países sin adecuación. Definir el mecanismo (consentimiento expreso en el checkout o
  cláusulas contractuales con cada proveedor) y, según eso, ajustar la política. Hoy la política solo informa que
  puede haber datos fuera del país.
- **Registro Nacional de Bases de Datos** (AAIP, trámite por TAD): la base de clientes probablemente deba
  inscribirse. Confirmar y hacer el trámite.
- **Productos perecederos**: qué productos del catálogo quedan fuera del arrepentimiento (frescos, a granel
  fraccionado, refrigerados). Hoy los Términos citan las excepciones de la norma sin listar productos.
- **Condición frente al IVA** y datos del vendedor: confirmar los valores reales.
- **Plazos de conservación** de pedidos y pedidos de arrepentimiento (la política dice "los plazos que exige la ley").
- **Área responsable** de atención al consumidor (art. 6° Disp. 954/2025): hoy se informa la atención de Vergel por
  WhatsApp y correo; si quieren nombrar un área o responsable, agregarlo en Términos.
- **Jurisdicción**: los Términos remiten a los tribunales ordinarios de la ciudad de Corrientes por el art. 1109 CCyC
  (solo se entrega en Corrientes Capital o en el local).

## Lo que no se pudo confirmar

- Qué significa exactamente "primer acceso" en la Disp. 954/2025 (¿primera pantalla de cualquier página o solo del
  inicio?). Se resolvió poniendo el enlace arriba de todo en todas las páginas, que cubre las dos lecturas.
- Qué productos de un almacén natural cuentan como perecederos a efectos del art. 3° inc. d.
- Regiones reales donde los proveedores guardan los datos (depende de la configuración de cada cuenta).
- Normativa específica de Corrientes para comercio electrónico.
