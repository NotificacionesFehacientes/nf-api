"""SDK oficial de la API de Notificaciones Fehacientes (NF). Sin dependencias.

Documentación: https://www.notificacionesfehacientes.es/api/documentacion
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Optional, Union

__all__ = ["NotificacionesFehacientes", "NfError", "verificar_webhook", "es_estado_final",
           "URL_ENVIOS", "URL_CONSULTA"]
__version__ = "0.3.0"

URL_ENVIOS = "https://app.notificacionesfehacientes.es/api/v1"
URL_CONSULTA = "https://app.notificacionesfehacientes.es/api/v1"
ESTADOS_FINALES = frozenset({"entregado", "no_entregado", "sin_confirmacion", "anulado", "rechazado", "error"})


def es_estado_final(estado: str) -> bool:
    return estado in ESTADOS_FINALES


class NfError(Exception):
    """Error de la API: ``status`` HTTP, ``codigo`` (campo ``error``), ``detalles`` y ``retry_after``."""

    def __init__(self, status: int, codigo: str, mensaje: str, detalles: Any = None,
                 retry_after: Optional[int] = None):
        super().__init__(mensaje)
        self.status, self.codigo, self.mensaje = status, codigo, mensaje
        self.detalles, self.retry_after = detalles, retry_after


class NotificacionesFehacientes:
    def __init__(self, api_key: str, url_envios: str = URL_ENVIOS, url_consulta: str = URL_CONSULTA,
                 timeout: float = 60.0):
        if not api_key:
            raise ValueError("Falta api_key (cabecera X-API-Key)")
        self.api_key = api_key
        self.url_envios = url_envios.rstrip("/")
        self.url_consulta = url_consulta.rstrip("/")
        self.timeout = timeout

    # -- Envío -------------------------------------------------------------
    def enviar(self, producto: str, referencia_cliente: str, remitente: dict, documento: Union[bytes, str],
               nombre_documento: str = "documento.pdf", destinatario: Optional[dict] = None,
               observaciones: Optional[str] = None, simular: Optional[str] = None) -> dict:
        """Envía email, sms, postal o testimonio. ``documento``: bytes del PDF, o ruta a un fichero.

        Repetir la llamada con la misma ``referencia_cliente`` no crea otro envío ni cobra dos veces.
        Lanza ``NfError`` también si un 2xx trae ``error`` (duplicado de un envío rechazado): no se ha enviado nada.
        ``simular`` solo vale con una clave de pruebas (nfk_test_…): resultado que se simula, p. ej. ``"no_entregado"``.
        """
        cuerpo: dict = {
            "producto": producto,
            "referencia_cliente": referencia_cliente,
            "remitente": remitente,
            "documento": {"nombre": nombre_documento, "base64": _b64(documento)},
        }
        if destinatario is not None:
            cuerpo["destinatario"] = destinatario
        if observaciones:
            cuerpo["observaciones"] = observaciones
        if simular is not None:
            cuerpo["simular"] = simular
        r = self._json("POST", f"{self.url_envios}/envios", cuerpo)
        if r.get("error"):
            raise NfError(402 if r["error"] == "saldo_insuficiente" else 200, r["error"],
                          r.get("mensaje") or "Envío rechazado: no se ha enviado nada")
        return r

    def presupuesto(self, documento: Union[bytes, str]) -> dict:
        """Créditos que costaría un PDF por cada canal. No guarda ni cobra nada."""
        return self._json("POST", f"{self.url_consulta}/presupuesto", {"documento": {"base64": _b64(documento)}})

    # -- Consulta ----------------------------------------------------------
    def consultar(self, id: str) -> dict:
        return self._json("GET", f"{self.url_consulta}/envios/{urllib.parse.quote(id, safe='')}")

    def consultar_por_referencia(self, referencia_cliente: str) -> dict:
        q = urllib.parse.urlencode({"referencia_cliente": referencia_cliente})
        return self._json("GET", f"{self.url_consulta}/envios?{q}")

    def descargar_documento(self, id: str, tipo: str) -> bytes:
        """Descarga un PDF: documento, acta_entrega, acta_apertura, acta_envio, acta_final o testimonio."""
        url = f"{self.url_consulta}/envios/{urllib.parse.quote(id, safe='')}/documentos/{urllib.parse.quote(tipo, safe='')}"
        return self._peticion("GET", url)

    # -- Interno -----------------------------------------------------------
    def _json(self, metodo: str, url: str, cuerpo: Optional[dict] = None) -> dict:
        return json.loads(self._peticion(metodo, url, cuerpo).decode("utf-8"))

    def _peticion(self, metodo: str, url: str, cuerpo: Optional[dict] = None) -> bytes:
        datos = json.dumps(cuerpo).encode("utf-8") if cuerpo is not None else None
        req = urllib.request.Request(url, data=datos, method=metodo)
        req.add_header("X-API-Key", self.api_key)
        req.add_header("Accept", "application/json")
        req.add_header("User-Agent", f"notificaciones-fehacientes-python/{__version__}")
        if datos is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            try:
                info = json.loads(e.read().decode("utf-8"))
            except Exception:
                info = {}
            ra = e.headers.get("Retry-After") if e.headers else None
            raise NfError(e.code, info.get("error", f"http_{e.code}"), info.get("mensaje", f"Error HTTP {e.code}"),
                          info.get("detalles"), int(ra) if ra and ra.isdigit() else None) from None


def _b64(documento: Union[bytes, str]) -> str:
    if isinstance(documento, (bytes, bytearray)):
        return base64.b64encode(bytes(documento)).decode("ascii")
    with open(documento, "rb") as fh:
        return base64.b64encode(fh.read()).decode("ascii")


def verificar_webhook(cuerpo: Union[bytes, str], firma: Optional[str], secreto: str) -> bool:
    """Comprueba la cabecera X-NF-Signature («sha256=<hex>») sobre el cuerpo EXACTO recibido."""
    if not firma or not secreto:
        return False
    if isinstance(cuerpo, str):
        cuerpo = cuerpo.encode("utf-8")
    esperado = "sha256=" + hmac.new(secreto.encode("utf-8"), cuerpo, hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado, firma.strip())
