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

// Un 200 con «error» (duplicado de un envío rechazado) no es un envío: servidor local de PHP.
$router = tempnam(sys_get_temp_dir(), 'nf') . '.php';
file_put_contents($router, '<?php header("Content-Type: application/json"); echo json_encode(["error" => "saldo_insuficiente", "mensaje" => "Sin saldo", "duplicado" => true]);');
$srv = proc_open([PHP_BINARY, '-S', '127.0.0.1:8765', $router], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $tubos);
for ($i = 0; $i < 50 && !($c = @fsockopen('127.0.0.1', 8765)); $i++) { usleep(100000); }
$nf = new Client('k', 'http://127.0.0.1:8765', 'http://127.0.0.1:8765', 5);
$codigo = null;
try { $nf->enviar('email', 'ref-1', ['email' => 'a@x.es'], '%PDF-1.4'); }
catch (\NotificacionesFehacientes\NfException $e) { $codigo = [$e->status, $e->codigo]; }
finally { proc_terminate($srv); unlink($router); }
comprobar($codigo === [402, 'saldo_insuficiente'], '200 con error lanza NfException');

// `simular` llega en el cuerpo: el servidor local devuelve lo que recibe.
$router = tempnam(sys_get_temp_dir(), 'nf') . '.php';
file_put_contents($router, '<?php header("Content-Type: application/json"); echo file_get_contents("php://input");');
$srv = proc_open([PHP_BINARY, '-S', '127.0.0.1:8766', $router], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $tubos);
for ($i = 0; $i < 50 && !($c = @fsockopen('127.0.0.1', 8766)); $i++) { usleep(100000); }
$nf = new Client('nfk_test_x', 'http://127.0.0.1:8766', 'http://127.0.0.1:8766', 5);
$con = $nf->enviar('sms', 'ref-1', ['email' => 'a@x.es'], '%PDF-1.4', simular: 'no_entregado');
$sin = $nf->enviar('sms', 'ref-1', ['email' => 'a@x.es'], '%PDF-1.4');
proc_terminate($srv); unlink($router);
comprobar(($con['simular'] ?? null) === 'no_entregado' && !isset($sin['simular']), 'simular');
