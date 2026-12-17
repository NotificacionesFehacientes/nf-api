<?php
// Receptor de webhooks de NF en PHP 8.1+ con el SDK (composer require notificaciones-fehacientes/sdk).
require __DIR__ . '/vendor/autoload.php';

use NotificacionesFehacientes\Client;

$cuerpo = file_get_contents('php://input'); // cuerpo EXACTO
if (!Client::verificarWebhook($cuerpo, $_SERVER['HTTP_X_NF_SIGNATURE'] ?? null, getenv('NF_WEBHOOK_SECRET'))) {
    http_response_code(401);
    exit;
}
$evento = json_decode($cuerpo, true);
// Descarta duplicados por $_SERVER['HTTP_X_NF_EVENT_ID'] y actualiza tu sistema con $evento['event'] y $evento['id'].
http_response_code(200);
echo 'ok';
