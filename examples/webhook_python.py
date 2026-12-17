"""Receptor de webhooks de NF con la biblioteca estándar. NF_WEBHOOK_SECRET=whsec_... python webhook_python.py"""
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

from notificaciones_fehacientes import verificar_webhook

SECRETO = os.environ["NF_WEBHOOK_SECRET"]
vistos = set()  # en producción: guarda X-NF-Event-Id en tu base de datos


class Receptor(BaseHTTPRequestHandler):
    def do_POST(self):
        cuerpo = self.rfile.read(int(self.headers.get("Content-Length", 0)))  # cuerpo EXACTO
        if not verificar_webhook(cuerpo, self.headers.get("X-NF-Signature"), SECRETO):
            self.send_response(401); self.end_headers(); return
        id_evento = self.headers.get("X-NF-Event-Id")
        if id_evento not in vistos:
            vistos.add(id_evento)
            ev = json.loads(cuerpo)
            print(ev["event"], ev["id"], ev.get("referencia_cliente"))
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")


HTTPServer(("0.0.0.0", 3000), Receptor).serve_forever()
