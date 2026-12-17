<?php
// Pruebas sin red ni PHPUnit: se ejecutan en CI con «php tests/prueba.php».
declare(strict_types=1);
require __DIR__ . '/../src/NfException.php';
require __DIR__ . '/../src/Client.php';

use NotificacionesFehacientes\Client;

function comprobar(bool $ok, string $que): void { if (!$ok) { fwrite(STDERR, "FALLA: $que\n"); exit(1); } echo "ok  $que\n"; }

$cuerpo = '{"event":"entregado","id":"API-1"}';
$firma = 'sha256=' . hash_hmac('sha256', $cuerpo, 'whsec_x');
comprobar(Client::verificarWebhook($cuerpo, $firma, 'whsec_x'), 'firma válida');
comprobar(!Client::verificarWebhook($cuerpo . ' ', $firma, 'whsec_x'), 'cuerpo alterado');
comprobar(!Client::verificarWebhook($cuerpo, null, 'whsec_x'), 'sin firma');
comprobar(Client::esEstadoFinal('entregado') && !Client::esEstadoFinal('en_transito'), 'estados finales');

// Error HTTP real contra un puerto cerrado: debe lanzar NfException de red.
$nf = new Client('k', 'http://127.0.0.1:9', 'http://127.0.0.1:9', 3);
try { $nf->consultar('x'); comprobar(false, 'error de red'); }
catch (\NotificacionesFehacientes\NfException $e) { comprobar($e->codigo === 'red', 'error de red'); }
