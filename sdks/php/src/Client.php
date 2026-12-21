<?php

declare(strict_types=1);

namespace NotificacionesFehacientes;

/**
 * SDK oficial de la API de Notificaciones Fehacientes (NF). Requiere PHP 8.1+ con ext-curl y ext-json.
 * Documentación: https://www.notificacionesfehacientes.es/api/documentacion
 */
final class Client
{
    public const URL_ENVIOS = 'https://app.notificacionesfehacientes.es/api/v1';
    public const URL_CONSULTA = 'https://app.notificacionesfehacientes.es/api/v1';
    public const ESTADOS_FINALES = ['entregado', 'no_entregado', 'sin_confirmacion', 'anulado', 'rechazado', 'error'];

    private string $urlEnvios;
    private string $urlConsulta;

    public function __construct(
        private string $apiKey,
        string $urlEnvios = self::URL_ENVIOS,
        string $urlConsulta = self::URL_CONSULTA,
        private int $timeout = 60,
    ) {
        if ($apiKey === '') {
            throw new \InvalidArgumentException('Falta la clave (cabecera X-API-Key)');
        }
        $this->urlEnvios = rtrim($urlEnvios, '/');
        $this->urlConsulta = rtrim($urlConsulta, '/');
    }

    /**
     * Envía email, sms, postal o testimonio. $pdf: contenido binario del PDF.
     * Repetir con la misma referencia_cliente no crea otro envío ni cobra dos veces.
     * Lanza NfException también si un 2xx trae «error» (duplicado de un envío rechazado): no se ha enviado nada.
     * $simular solo vale con una clave de pruebas (nfk_test_…): resultado que se simula, p. ej. 'no_entregado'.
     *
     * @param array<string,mixed> $remitente
     * @param array<string,mixed>|null $destinatario
     * @return array<string,mixed>
     */
    public function enviar(
        string $producto,
        string $referenciaCliente,
        array $remitente,
        string $pdf,
        string $nombreDocumento = 'documento.pdf',
        ?array $destinatario = null,
        ?string $observaciones = null,
        ?string $simular = null,
    ): array {
        $cuerpo = [
            'producto' => $producto,
            'referencia_cliente' => $referenciaCliente,
            'remitente' => $remitente,
            'documento' => ['nombre' => $nombreDocumento, 'base64' => base64_encode($pdf)],
        ];
        if ($destinatario !== null) {
            $cuerpo['destinatario'] = $destinatario;
        }
        if ($observaciones !== null && $observaciones !== '') {
            $cuerpo['observaciones'] = $observaciones;
        }
        if ($simular !== null) {
            $cuerpo['simular'] = $simular;
        }
        $r = $this->json('POST', $this->urlEnvios . '/envios', $cuerpo);
        if (!empty($r['error'])) {
            throw new NfException(
                $r['error'] === 'saldo_insuficiente' ? 402 : 200,
                (string) $r['error'],
                (string) ($r['mensaje'] ?? 'Envío rechazado: no se ha enviado nada'),
            );
        }
        return $r;
    }

    /** @return array<string,mixed> Créditos que costaría el PDF por canal. No guarda ni cobra. */
    public function presupuesto(string $pdf): array
    {
        return $this->json('POST', $this->urlConsulta . '/presupuesto', ['documento' => ['base64' => base64_encode($pdf)]]);
    }

    /** @return array<string,mixed> */
    public function consultar(string $id): array
    {
        return $this->json('GET', $this->urlConsulta . '/envios/' . rawurlencode($id));
    }

    /** @return array<string,mixed> */
    public function consultarPorReferencia(string $referencia): array
    {
        return $this->json('GET', $this->urlConsulta . '/envios?' . http_build_query(['referencia_cliente' => $referencia]));
    }

    /** Devuelve el PDF: documento, acta_entrega, acta_apertura, acta_envio, acta_final o testimonio. */
    public function descargarDocumento(string $id, string $tipo): string
    {
        return $this->peticion('GET', $this->urlConsulta . '/envios/' . rawurlencode($id) . '/documentos/' . rawurlencode($tipo));
    }

    public static function esEstadoFinal(string $estado): bool
    {
        return in_array($estado, self::ESTADOS_FINALES, true);
    }

    /** Comprueba X-NF-Signature («sha256=<hex>») sobre el cuerpo EXACTO recibido (file_get_contents('php://input')). */
    public static function verificarWebhook(string $cuerpo, ?string $firma, string $secreto): bool
    {
        if ($firma === null || $firma === '' || $secreto === '') {
            return false;
        }
        return hash_equals('sha256=' . hash_hmac('sha256', $cuerpo, $secreto), trim($firma));
    }

    /** @param array<string,mixed>|null $cuerpo @return array<string,mixed> */
    private function json(string $metodo, string $url, ?array $cuerpo = null): array
    {
        $datos = json_decode($this->peticion($metodo, $url, $cuerpo), true);
        return is_array($datos) ? $datos : [];
    }

    /** @param array<string,mixed>|null $cuerpo */
    private function peticion(string $metodo, string $url, ?array $cuerpo = null): string
    {
        $cab = ['X-API-Key: ' . $this->apiKey, 'Accept: application/json', 'User-Agent: notificaciones-fehacientes-php/0.3.0'];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $metodo,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_TIMEOUT => $this->timeout,
        ]);
        if ($cuerpo !== null) {
            $cab[] = 'Content-Type: application/json';
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($cuerpo, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        }
        curl_setopt($ch, CURLOPT_HTTPHEADER, $cab);
        $resp = curl_exec($ch);
        if ($resp === false) {
            $msg = curl_error($ch);
            curl_close($ch);
            throw new NfException(0, 'red', 'Error de red: ' . $msg);
        }
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $tamCab = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        curl_close($ch);
        $cabeceras = substr($resp, 0, $tamCab);
        $body = substr($resp, $tamCab);
        if ($status >= 200 && $status < 300) {
            return $body;
        }
        $info = json_decode($body, true);
        $info = is_array($info) ? $info : [];
        $retry = preg_match('/^retry-after:\s*(\d+)/mi', $cabeceras, $m) ? (int) $m[1] : null;
        throw new NfException(
            $status,
            (string) ($info['error'] ?? 'http_' . $status),
            (string) ($info['mensaje'] ?? 'Error HTTP ' . $status),
            $info['detalles'] ?? null,
            $retry,
        );
    }
}
