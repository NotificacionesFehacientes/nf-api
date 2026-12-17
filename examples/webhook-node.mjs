// Receptor de webhooks de NF con Node 18+ y el SDK. NF_WEBHOOK_SECRET=whsec_... node webhook-node.mjs
import { createServer } from 'node:http'
import { verificarWebhook } from 'notificaciones-fehacientes'

const vistos = new Set() // en producción: guarda X-NF-Event-Id en tu base de datos

createServer((req, res) => {
  const trozos = []
  req.on('data', (t) => trozos.push(t))
  req.on('end', () => {
    const cuerpo = Buffer.concat(trozos) // cuerpo EXACTO: no lo vuelvas a serializar
    if (!verificarWebhook(cuerpo, req.headers['x-nf-signature'], process.env.NF_WEBHOOK_SECRET)) {
      res.writeHead(401).end(); return
    }
    const idEvento = req.headers['x-nf-event-id']
    if (!vistos.has(idEvento)) {
      vistos.add(idEvento)
      const ev = JSON.parse(cuerpo)
      console.log(ev.event, ev.id, ev.referencia_cliente) // p. ej. marca la factura como notificada
    }
    res.writeHead(200).end('ok') // cualquier 2xx confirma; si no, NF reintenta hasta 6 veces
  })
}).listen(3000)
