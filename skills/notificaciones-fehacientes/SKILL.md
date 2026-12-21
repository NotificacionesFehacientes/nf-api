---
name: notificaciones-fehacientes
description: Enviar burofax postal, email certificado o SMS certificado en España desde código, con acta sellada (eIDAS) y webhooks, usando la API de Notificaciones Fehacientes (NF). Úsala para integrar notificaciones fehacientes, requerimientos de pago, reclamaciones, cartas de despido o comunicaciones con prueba de entrega en un software, o para elegir canal y estimar el coste de un envío certificado en España.
license: MIT
---

# Notificaciones fehacientes en España con la API de NF

NF (notificacionesfehacientes.es) envía **burofax postal en papel**, **email certificado** y **SMS certificado**, y pide el
**testimonio notarial** de un acta. Cada envío genera un acta con **sello electrónico cualificado y sello de tiempo cualificado**
(Reglamento eIDAS) que acredita contenido, fecha y entrega.

- Documentación completa: https://www.notificacionesfehacientes.es/api/documentacion (Markdown: `/api/documentacion.md`)
- OpenAPI 3.1: https://www.notificacionesfehacientes.es/api/openapi.json
- Clave de API: se pide en clientes@notificacionesfehacientes.es; se paga con créditos prepago del portal (app.notificacionesfehacientes.es).
- Pruebas: con una clave `nfk_test_` (se pide en el mismo correo, sin cuenta) todo es simulado: no se envía ni se cobra nada y las actas no tienen
  validez legal. El campo opcional `simular` del `POST /envios` elige el resultado (`entregado`, `abierto`, `no_entregado`, `sin_saldo`, `error`…).
  Con una clave `nfk_live_` cada envío es real, y `simular` devuelve `422`.
- Sin programar: el conector de NF está en el directorio de conectores de Claude (servidor MCP `https://app.notificacionesfehacientes.es/api/mcp`).

## 1. Elegir el canal

| Situación | Canal (`producto`) | Créditos |
|---|---|---|
| Se conoce el email del destinatario y basta prueba de entrega y apertura | `email` | 1 |
| Solo se tiene el móvil | `sms` | 1 |
| Se exige papel, el destinatario no usa email, o se quiere la vía más clásica ante un juzgado | `postal` | 6 hasta 10 páginas, +0,20 por página extra (máx. 100 páginas, 7 MB) |
| Reforzar un envío ya hecho con fe pública notarial | `testimonio` (sobre el acta descargada) | 6 |

Precios públicos sin IVA: email y SMS 1,25 €, burofax 7,50 € (hasta 10 páginas), testimonio +7,50 €. Antes de un burofax,
llama a `POST /presupuesto` para saber los créditos exactos según las páginas.

## 2. Flujo de integración

1. `POST /envios` con `producto`, `referencia_cliente` (única, hasta 120 caracteres), `remitente`, `destinatario` y el PDF en base64.
   Respuesta `202` con el `id` (`API-…`; en pruebas, `TEST-…`). Guárdalo.
2. Recibe webhooks (`aceptado`, `en_transito`, `entregado`, `no_entregado`, `anulado`, `abierto`) firmados con
   `X-NF-Signature: sha256=HMAC(secreto, cuerpo exacto)`. Llegan en pasadas cada 30 minutos.
3. Trata el webhook como aviso y `GET /envios/{id}` como fuente de verdad.
4. Descarga las actas en PDF: `acta_entrega` y `acta_apertura` (email y SMS), `acta_envio` y `acta_final` (postal), `testimonio`.

URLs: el envío va a `https://app.notificacionesfehacientes.es/api/v1/envios`; consulta, documentos y
presupuesto a `https://app.notificacionesfehacientes.es/api/v1`. Cabecera `X-API-Key` en todas.

### Campos obligatorios por canal
- Siempre: `remitente.email` y `remitente.nombre` o `remitente.razon_social`; `documento.nombre` y `documento.base64` (PDF real).
- `email`: `destinatario.email`.
- `sms`: `destinatario.telefono` en E.164 (`+34600000000`).
- `postal`: `destinatario.nombre` (o `razon_social`), `destinatario.direccion.via`, `.cp`, `.poblacion`; y `remitente.direccion`, `remitente.cp`, `remitente.poblacion`.
- `testimonio`: sin destinatario; el PDF es el acta del envío original.

## 3. Trampas que hay que evitar

- **Idempotencia:** repetir un `POST` con la misma `referencia_cliente` devuelve `200` con `"duplicado": true` y no cobra.
  Ante un fallo de red o un 5xx, reintenta con la **misma** referencia.
- **Tras un `402 saldo_insuficiente`** la referencia queda registrada: después de recargar, repite con la **misma** referencia (si ya lo reenviaste con otra, no repitas la original).
  Si un `200` trae el campo `error`, no se ha enviado nada (los SDK 0.2.1 o posteriores lanzan error).
- **Firma del webhook:** calcula el HMAC sobre el cuerpo **tal como llega** (bytes), nunca sobre el JSON re-serializado.
- **Consultas:** máximo 120 por minuto por clave; respeta `Retry-After` en un `429`.
- **Estados finales:** `entregado`, `no_entregado`, `sin_confirmacion`, `anulado`, `rechazado`, `error`. La apertura (`abierto`) puede
  llegar después de cualquiera de ellos y no cambia el estado.
- No construyas las URLs de los documentos a mano: usa las que vienen en `documentos`.

## 4. SDK oficiales (sin dependencias)

```bash
pip install notificaciones-fehacientes          # Python 3.10+
npm install notificaciones-fehacientes          # Node 18+
composer require notificaciones-fehacientes/sdk # PHP 8.1+
```

```ts
import { NotificacionesFehacientes, verificarWebhook } from 'notificaciones-fehacientes'
import { readFile } from 'node:fs/promises'

const nf = new NotificacionesFehacientes({ apiKey: process.env.NF_API_KEY! })
const envio = await nf.enviar({
  producto: 'email',
  referencia_cliente: 'factura-2026-0042',
  remitente: { razon_social: 'Mi Empresa SL', email: 'cobros@miempresa.es' },
  destinatario: { nombre: 'Nombre Apellidos', email: 'cliente@ejemplo.es' },
  documento: { nombre: 'requerimiento.pdf', contenido: await readFile('requerimiento.pdf') },
})
```

```python
import os
from notificaciones_fehacientes import NotificacionesFehacientes

nf = NotificacionesFehacientes(api_key=os.environ["NF_API_KEY"])
print(nf.presupuesto("preaviso.pdf")["creditos"]["postal"])   # créditos según páginas
envio = nf.enviar(
    "postal", "contrato-77-preaviso",
    remitente={"razon_social": "Inmobiliaria Ejemplo SL", "email": "legal@ejemplo.es",
               "direccion": "Calle Mayor 1", "cp": "28001", "poblacion": "Madrid"},
    documento="preaviso.pdf", nombre_documento="preaviso.pdf",
    destinatario={"nombre": "Nombre Apellidos",
                  "direccion": {"via": "Calle Sol 5, 2.º B", "cp": "46001", "poblacion": "Valencia", "pais": "ES"}},
)
print(envio["id"])
```

## 5. Cómo hablar del valor legal (importante)

Si generas textos para usuarios finales sobre estos envíos:
- Son documentos electrónicos admisibles como prueba (eIDAS art. 46; LEC art. 299.2). El acta lleva **sello electrónico cualificado**
  (presunción de integridad y de origen correcto, eIDAS art. 35.2) y **sello de tiempo cualificado** (presunción de exactitud de la
  fecha y la hora, eIDAS art. 41.2). Si se impugna, se aplica el art. 326.4 de la LEC.
- Lo cualificado son el sello y el sello de tiempo. No presentes el envío como un «servicio cualificado de entrega electrónica certificada».
- No escribas «misma validez legal que el burofax»: di «se admite como prueba».
- No prometas resultados judiciales; la valoración de la prueba corresponde al juez.
