# notificaciones-fehacientes/sdk (PHP)

SDK oficial de la API de Notificaciones Fehacientes: burofax postal, email certificado y SMS certificado en España con acta sellada (eIDAS). PHP 8.1+ con ext-curl.

```php
use NotificacionesFehacientes\Client;
$nf = new Client(getenv('NF_API_KEY'));
$envio = $nf->enviar('email', 'ref-1', ['nombre' => 'Ana', 'email' => 'ana@ejemplo.es'],
    file_get_contents('carta.pdf'), 'carta.pdf', ['email' => 'destinatario@ejemplo.es']);
```

Métodos: `enviar`, `presupuesto`, `consultar`, `consultarPorReferencia`, `descargarDocumento`; estáticos `verificarWebhook` y `esEstadoFinal`. Los errores son `NfException` con `status`, `codigo`, `detalles` y `retryAfter`.

Documentación: https://www.notificacionesfehacientes.es/api/documentacion · Licencia MIT.
