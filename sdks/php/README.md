# notificaciones-fehacientes/sdk (PHP)

SDK oficial de la API de Notificaciones Fehacientes: burofax postal, email certificado y SMS certificado en España con acta sellada (eIDAS). PHP 8.1+ con ext-curl.

```php
use NotificacionesFehacientes\Client;
$nf = new Client(getenv('NF_API_KEY'));
$envio = $nf->enviar('email', 'ref-1', ['nombre' => 'Ana', 'email' => 'ana@ejemplo.es'],
    file_get_contents('carta.pdf'), 'carta.pdf', ['email' => 'destinatario@ejemplo.es']);
```

Métodos: `enviar`, `presupuesto`, `consultar`, `consultarPorReferencia`, `descargarDocumento`; estáticos `verificarWebhook` y `esEstadoFinal`. Los errores son `NfException` con `status`, `codigo`, `detalles` y `retryAfter`.

Desde la 0.2.1, `enviar` lanza `NfException` también si la respuesta trae `error` con un 2xx (se repitió la referencia de un envío rechazado y no se ha enviado nada). Si tras recargar sigue ocurriendo, usa una `referencia_cliente` nueva.

**Entorno de pruebas:** con una clave `nfk_test_` todo es simulado: no se envía ni se cobra nada. Elige el resultado con `simular: 'no_entregado'` en `enviar` (desde la 0.3.0).

Documentación: https://www.notificacionesfehacientes.es/api/documentacion · Licencia MIT.
