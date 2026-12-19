# notificaciones-fehacientes (Node.js)

SDK oficial de la API de Notificaciones Fehacientes: burofax postal, email certificado y SMS certificado en España con acta sellada (eIDAS). Sin dependencias, Node 18+.

```ts
import { NotificacionesFehacientes, verificarWebhook, NfError } from 'notificaciones-fehacientes'
const nf = new NotificacionesFehacientes({ apiKey: process.env.NF_API_KEY! })
```

Métodos: `enviar`, `presupuesto`, `consultar`, `consultarPorReferencia`, `descargarDocumento`; funciones `verificarWebhook` y `esEstadoFinal`. Los errores son `NfError` con `status`, `codigo`, `detalles` y `retryAfter`.

Desde la 0.2.1, `enviar` lanza `NfError` también si la respuesta trae `error` con un 2xx (se repitió la referencia de un envío rechazado y no se ha enviado nada). Si tras recargar sigue ocurriendo, usa una `referencia_cliente` nueva.

Documentación: https://www.notificacionesfehacientes.es/api/documentacion · Licencia MIT.
