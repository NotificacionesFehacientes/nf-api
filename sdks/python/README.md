# notificaciones-fehacientes (Python)

SDK oficial de la API de Notificaciones Fehacientes: burofax postal, email certificado y SMS certificado en España con acta sellada (eIDAS). Sin dependencias, Python 3.10+.

```python
from notificaciones_fehacientes import NotificacionesFehacientes, verificar_webhook, NfError
nf = NotificacionesFehacientes(api_key="nfk_live_...")
envio = nf.enviar("email", "ref-1", {"nombre": "Ana", "email": "ana@ejemplo.es"}, "carta.pdf",
                  destinatario={"email": "destinatario@ejemplo.es"})
```

Métodos: `enviar`, `presupuesto`, `consultar`, `consultar_por_referencia`, `descargar_documento`; funciones `verificar_webhook` y `es_estado_final`. Los errores son `NfError` con `status`, `codigo`, `detalles` y `retry_after`.

Documentación: https://www.notificacionesfehacientes.es/api/documentacion · Licencia MIT.
