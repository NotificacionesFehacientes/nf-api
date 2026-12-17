#!/usr/bin/env bash
# Envía un PDF por email certificado. Uso: NF_API_KEY=... ./enviar-email.sh carta.pdf destinatario@ejemplo.es
set -euo pipefail
PDF="$1"; DEST="$2"
DOC=$(base64 -w0 "$PDF" 2>/dev/null || base64 -i "$PDF")   # Linux / macOS
REF="ejemplo-$(date +%s)"
curl -sS -X POST https://notificacionesfehacientes.app.n8n.cloud/webhook/nf/api/v1/envios \
  -H "X-API-Key: $NF_API_KEY" -H "Content-Type: application/json" \
  --data-binary @- <<FIN
{
  "producto": "email",
  "referencia_cliente": "$REF",
  "remitente":    { "nombre": "Nombre Apellidos", "email": "remitente@ejemplo.es" },
  "destinatario": { "nombre": "Nombre Apellidos", "email": "$DEST" },
  "documento":    { "nombre": "$(basename "$PDF")", "base64": "$DOC" }
}
FIN
echo
echo "Consulta el estado con:"
echo "curl -H \"X-API-Key: \$NF_API_KEY\" \"https://app.notificacionesfehacientes.es/api/v1/envios?referencia_cliente=$REF\""
