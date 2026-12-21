import hashlib
import hmac
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

from notificaciones_fehacientes import NfError, NotificacionesFehacientes, es_estado_final, verificar_webhook

RECIBIDO = []


class Falso(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _responder(self, status, cuerpo, cab=None, tipo="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", tipo)
        for k, v in (cab or {}).items():
            self.send_header(k, v)
        datos = cuerpo if isinstance(cuerpo, bytes) else json.dumps(cuerpo).encode()
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        RECIBIDO.append((self.path, self.headers.get("X-API-Key"), json.loads(self.rfile.read(n))))
        if RECIBIDO[-1][2].get("referencia_cliente") == "rechazada":
            return self._responder(200, {"error": "saldo_insuficiente", "mensaje": "Sin saldo", "duplicado": True})
        if self.path.endswith("/presupuesto"):
            return self._responder(402, {"error": "saldo_insuficiente", "mensaje": "Sin saldo"})
        self._responder(202, {"id": "API-1", "estado": "aceptado"})

    def do_GET(self):
        RECIBIDO.append((self.path, self.headers.get("X-API-Key"), None))
        if "/documentos/" in self.path:
            return self._responder(200, b"%PDF-1.7", tipo="application/pdf")
        if self.path.endswith("/limite"):
            return self._responder(429, {"error": "limite_superado", "mensaje": "Espera"}, {"Retry-After": "7"})
        self._responder(200, {"id": "API-1", "estado": "entregado"})


class TestSdk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = HTTPServer(("127.0.0.1", 0), Falso)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{cls.srv.server_port}/api/v1"
        cls.nf = NotificacionesFehacientes("k", url_envios=base, url_consulta=base, timeout=5)

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def test_enviar(self):
        r = self.nf.enviar("email", "ref-1", {"nombre": "A", "email": "a@x.es"}, b"%PDF-1.4",
                           destinatario={"email": "b@x.es"})
        self.assertEqual(r["id"], "API-1")
        ruta, clave, cuerpo = RECIBIDO[-1]
        self.assertEqual(ruta, "/api/v1/envios")
        self.assertEqual(clave, "k")
        self.assertEqual(cuerpo["documento"]["base64"], "JVBERi0xLjQ=")
        self.assertNotIn("simular", cuerpo)

    def test_simular(self):
        self.nf.enviar("sms", "ref-2", {"email": "a@x.es"}, b"%PDF-1.4", simular="no_entregado")
        self.assertEqual(RECIBIDO[-1][2]["simular"], "no_entregado")

    def test_200_con_error(self):
        with self.assertRaises(NfError) as c:
            self.nf.enviar("email", "rechazada", {"email": "a@x.es"}, b"%PDF-1.4")
        self.assertEqual((c.exception.status, c.exception.codigo, str(c.exception)), (402, "saldo_insuficiente", "Sin saldo"))

    def test_referencia_codificada(self):
        self.nf.consultar_por_referencia("a b/ñ")
        self.assertEqual(RECIBIDO[-1][0], "/api/v1/envios?referencia_cliente=a+b%2F%C3%B1")

    def test_errores(self):
        with self.assertRaises(NfError) as c:
            self.nf.presupuesto(b"%PDF")
        self.assertEqual((c.exception.status, c.exception.codigo), (402, "saldo_insuficiente"))
        with self.assertRaises(NfError) as c:
            self.nf.consultar("limite")
        self.assertEqual(c.exception.retry_after, 7)

    def test_descarga(self):
        self.assertEqual(self.nf.descargar_documento("API-1", "acta_entrega"), b"%PDF-1.7")

    def test_webhook(self):
        cuerpo = b'{"event":"entregado"}'
        firma = "sha256=" + hmac.new(b"whsec_x", cuerpo, hashlib.sha256).hexdigest()
        self.assertTrue(verificar_webhook(cuerpo, firma, "whsec_x"))
        self.assertFalse(verificar_webhook(cuerpo + b" ", firma, "whsec_x"))
        self.assertFalse(verificar_webhook(cuerpo, None, "whsec_x"))
        self.assertTrue(es_estado_final("no_entregado"))


if __name__ == "__main__":
    unittest.main()
