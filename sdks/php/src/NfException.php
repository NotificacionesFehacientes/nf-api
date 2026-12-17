<?php

declare(strict_types=1);

namespace NotificacionesFehacientes;

/** Error de la API: código HTTP, código de error (campo «error»), detalles y Retry-After. */
final class NfException extends \RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $codigo,
        string $mensaje,
        public readonly mixed $detalles = null,
        public readonly ?int $retryAfter = null,
    ) {
        parent::__construct($mensaje, $status);
    }
}
