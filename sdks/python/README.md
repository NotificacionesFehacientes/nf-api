# notificaciones-fehacientes (Python)

SDK oficial de la API de Notificaciones Fehacientes: burofax postal, email certificado y SMS certificado en España con acta sellada (eIDAS). Sin dependencias, Python 3.10+.

```python
from notificaciones_fehacientes import NotificacionesFehacientes, verificar_webhook, NfError
nf = NotificacionesFehacientes(api_key="nfk_live_...")
envio = nf.enviar("email", "ref-1", {"nombre": "Ana", "email": "ana@ejemplo.es"}, "carta.pdf",
                  destinatario={"email": "destinatario@ejemplo.es"})
```

Métodos: `enviar`, `presupuesto`, `consultar`, `consultar_por_referencia`, `descargar_documento`; funciones `verificar_webhook` y `es_estado_final`. Los errores son `NfError` con `status`, `codigo`, `detalles` y `retry_after`.

Desde la 0.2.1, `enviar` lanza `NfError` también si la respuesta trae `error` con un 2xx (se repitió la referencia de un envío rechazado y no se ha enviado nada). Si tras recargar sigue ocurriendo, usa una `referencia_cliente` nueva.

**Entorno de pruebas:** con una clave `nfk_test_` todo es simulado: no se envía ni se cobra nada. Elige el resultado con `simular="no_entregado"` en `enviar` (desde la 0.3.0).

Documentación: https://www.notificacionesfehacientes.es/api/documentacion · Licencia MIT.
