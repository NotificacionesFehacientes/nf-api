import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { NotificacionesFehacientes, NfError, verificarWebhook, esEstadoFinal } from '../dist/index.js'

function falso(respuestas) {
  const llamadas = []
  const f = async (url, init) => {
    llamadas.push({ url, init })
    const [status, cuerpo, cab = {}] = respuestas.shift()
    return new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: cab })
  }
  return { f, llamadas }
}

test('enviar: codifica el PDF, manda la clave y usa la URL de envíos', async () => {
  const { f, llamadas } = falso([[202, { id: 'API-1', estado: 'aceptado', creditos_consumidos: 1 }]])
  const nf = new NotificacionesFehacientes({ apiKey: 'k', fetch: f })
  const r = await nf.enviar({
    producto: 'email', referencia_cliente: 'ref-1',
    remitente: { nombre: 'A', email: 'a@x.es' }, destinatario: { email: 'b@x.es' },
    documento: { nombre: 'c.pdf', contenido: new TextEncoder().encode('%PDF-1.4') },
  })
  assert.equal(r.id, 'API-1')
  assert.match(llamadas[0].url, /app\.notificacionesfehacientes\.es\/api\/v1\/envios$/)
  assert.equal(llamadas[0].init.headers['X-API-Key'], 'k')
  const cuerpo = JSON.parse(llamadas[0].init.body)
  assert.equal(cuerpo.documento.base64, Buffer.from('%PDF-1.4').toString('base64'))
  assert.equal(cuerpo.documento.contenido, undefined)
})

test('enviar: simular llega a la API', async () => {
  const { f, llamadas } = falso([[202, { id: 'TEST-1', estado: 'aceptado', prueba: true }]])
  const nf = new NotificacionesFehacientes({ apiKey: 'nfk_test_x', fetch: f })
  const r = await nf.enviar({
    producto: 'sms', referencia_cliente: 'r', remitente: { nombre: 'A', email: 'a@x.es' }, destinatario: { telefono: '+34600000000' },
    documento: { nombre: 'c.pdf', base64: 'JVBERi0=' }, simular: 'no_entregado',
  })
  assert.equal(r.prueba, true)
  assert.equal(JSON.parse(llamadas[0].init.body).simular, 'no_entregado')
})

test('consultarPorReferencia codifica la referencia', async () => {
  const { f, llamadas } = falso([[200, { id: 'API-1', estado: 'entregado' }]])
  const nf = new NotificacionesFehacientes({ apiKey: 'k', fetch: f })
  await nf.consultarPorReferencia('a b/ñ')
  assert.equal(llamadas[0].url, 'https://app.notificacionesfehacientes.es/api/v1/envios?referencia_cliente=a+b%2F%C3%B1')
})

test('errores: NfError con código, mensaje y Retry-After', async () => {
  const { f } = falso([
    [402, { error: 'saldo_insuficiente', mensaje: 'Sin saldo' }],
    [429, { error: 'limite_superado', mensaje: 'Espera' }, { 'Retry-After': '7' }],
  ])
  const nf = new NotificacionesFehacientes({ apiKey: 'k', fetch: f })
  await assert.rejects(nf.presupuesto('AAAA'), (e) => e instanceof NfError && e.status === 402 && e.codigo === 'saldo_insuficiente')
  await assert.rejects(nf.consultar('x'), (e) => e.codigo === 'limite_superado' && e.retryAfter === 7)
})

test('descargarDocumento devuelve los bytes', async () => {
  const { f } = falso([[200, '%PDF-1.7']])
  const nf = new NotificacionesFehacientes({ apiKey: 'k', fetch: f })
  const b = await nf.descargarDocumento('API-1', 'acta_entrega')
  assert.equal(Buffer.from(b).toString(), '%PDF-1.7')
})

test('verificarWebhook', () => {
  const cuerpo = '{"event":"entregado","id":"API-1"}'
  const firma = 'sha256=' + createHmac('sha256', 'whsec_x').update(cuerpo).digest('hex')
  assert.equal(verificarWebhook(cuerpo, firma, 'whsec_x'), true)
  assert.equal(verificarWebhook(cuerpo + ' ', firma, 'whsec_x'), false)
  assert.equal(verificarWebhook(cuerpo, 'sha256=00', 'whsec_x'), false)
  assert.equal(verificarWebhook(cuerpo, null, 'whsec_x'), false)
})

test('esEstadoFinal', () => {
  assert.equal(esEstadoFinal('entregado'), true)
  assert.equal(esEstadoFinal('en_transito'), false)
})

test('enviar: un 200 con error (duplicado rechazado) lanza NfError', async () => {
  const { f } = falso([[200, { error: 'saldo_insuficiente', mensaje: 'Sin saldo', creditos_necesarios: 1, duplicado: true }]])
  const nf = new NotificacionesFehacientes({ apiKey: 'k', fetch: f })
  await assert.rejects(
    nf.enviar({ producto: 'email', referencia_cliente: 'r', remitente: { email: 'a@x.es' }, documento: { nombre: 'c.pdf', base64: 'AAAA' } }),
    (e) => e instanceof NfError && e.status === 402 && e.codigo === 'saldo_insuficiente' && e.message === 'Sin saldo',
  )
})
