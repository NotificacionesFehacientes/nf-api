# API de Notificaciones Fehacientes · SDK, ejemplos y skill para agentes

Envía **burofax postal**, **email certificado** y **SMS certificado** en España desde tu software, con **acta sellada**
(sello electrónico cualificado y sello de tiempo cualificado, Reglamento eIDAS), consulta de estado, descarga de actas
en PDF y **webhooks firmados**.

- Web: https://www.notificacionesfehacientes.es/api
- Documentación: https://www.notificacionesfehacientes.es/api/documentacion
- OpenAPI 3.1: [`openapi/openapi.json`](openapi/openapi.json) (copia de https://www.notificacionesfehacientes.es/api/openapi.json)
- Clave de API: clientes@notificacionesfehacientes.es

| Producto | Créditos | Precio público |
|---|---|---|
| Email certificado | 1 | 1,25 € + IVA |
| SMS certificado | 1 | 1,25 € + IVA |
| Burofax postal | 6 hasta 10 páginas, +0,10 por página extra | 7,50 € + IVA |
| Testimonio notarial | 6 | +7,50 € + IVA |

## SDK oficiales (sin dependencias)

Aún no están en npm, PyPI ni Packagist. Mientras tanto se instalan desde este repositorio:

| Lenguaje | Instalar hoy | Carpeta |
|---|---|---|
| TypeScript / Node 18+ | `git clone` de este repo, `npm install && npm run build` en `sdks/typescript` y `npm install <ruta>/sdks/typescript` en tu proyecto | [`sdks/typescript`](sdks/typescript) |
| Python 3.10+ | `pip install "git+https://github.com/NotificacionesFehacientes/nf-api#subdirectory=sdks/python"` | [`sdks/python`](sdks/python) |
| PHP 8.1+ | Añade este repo como `vcs` en `repositories` de tu `composer.json` y `composer require notificaciones-fehacientes/sdk:dev-main` | [`sdks/php`](sdks/php) |

```ts
import { NotificacionesFehacientes } from 'notificaciones-fehacientes'
import { readFile } from 'node:fs/promises'

const nf = new NotificacionesFehacientes({ apiKey: process.env.NF_API_KEY! })
const { id } = await nf.enviar({
  producto: 'email',
  referencia_cliente: 'factura-2026-0042',            // única: repetir no cobra dos veces
  remitente: { razon_social: 'Mi Empresa SL', email: 'cobros@miempresa.es' },
  destinatario: { nombre: 'Nombre Apellidos', email: 'cliente@ejemplo.es' },
  documento: { nombre: 'requerimiento.pdf', contenido: await readFile('requerimiento.pdf') },
})
const envio = await nf.consultar(id)                   // estado, fechas y actas disponibles
const acta = await nf.descargarDocumento(id, 'acta_entrega')
```

Todos los SDK traen `verificarWebhook` / `verificar_webhook` para comprobar la cabecera `X-NF-Signature`.

## Ejemplos

- [`examples/enviar-email.sh`](examples/enviar-email.sh): envío con curl.
- Receptores de webhooks: [Node](examples/webhook-node.mjs), [Python](examples/webhook_python.py), [PHP](examples/webhook.php).

## Para agentes de IA

- **Skill** [`skills/notificaciones-fehacientes`](skills/notificaciones-fehacientes/SKILL.md): enseña a Claude Code, Codex y otros
  agentes a integrar la API (canales, campos, trampas, cómo hablar del valor legal).
  `npx skills add NotificacionesFehacientes/nf-api --skill notificaciones-fehacientes`
- **Servidor MCP** (sin programar): `https://app.notificacionesfehacientes.es/api/mcp`, en el directorio de conectores de Claude.

---

**English.** Official SDKs (TypeScript, Python, PHP), examples and an agent skill for the Notificaciones Fehacientes API:
send registered postal letters (Spanish *burofax*), certified email and certified SMS in Spain with eIDAS-sealed delivery
evidence and HMAC-signed webhooks. From €1.25 + VAT per message.

Licencia MIT.
