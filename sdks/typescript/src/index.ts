/**
 * SDK oficial de la API de Notificaciones Fehacientes (NF).
 * Sin dependencias: usa fetch y node:crypto (Node 18 o superior).
 * Documentación: https://www.notificacionesfehacientes.es/api/documentacion
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export const URL_ENVIOS = 'https://app.notificacionesfehacientes.es/api/v1'
export const URL_CONSULTA = 'https://app.notificacionesfehacientes.es/api/v1'

export type Producto = 'email' | 'sms' | 'postal' | 'testimonio'
export type TipoDocumento =
  | 'documento' | 'acta_entrega' | 'acta_apertura' | 'acta_envio' | 'acta_final' | 'testimonio'
export type Estado =
  | 'recibido' | 'aceptado' | 'en_transito' | 'entregado' | 'no_entregado'
  | 'sin_confirmacion' | 'anulado' | 'rechazado' | 'error'

/** Resultados que admite el entorno de pruebas; no todos valen para cada producto. */
export type Simular =
  | 'entregado' | 'abierto' | 'no_entregado' | 'sin_confirmacion' | 'en_transito'
  | 'anulado' | 'aceptado' | 'sin_saldo' | 'error'

export interface Direccion {
  tipo_via?: string; via?: string; numero?: string; piso?: string
  cp?: string; poblacion?: string; provincia?: string; pais?: string
}

export interface Remitente {
  nombre?: string; razon_social?: string; nif?: string
  email: string; telefono?: string
  direccion?: string; cp?: string; poblacion?: string; provincia?: string
  tipo_persona?: 'fisica' | 'juridica'
}

export interface Destinatario {
  nombre?: string; razon_social?: string; nif?: string
  email?: string; telefono?: string
  tipo_persona?: 'fisica' | 'juridica'
  direccion?: Direccion
}

export interface NuevoEnvio {
  producto: Producto
  referencia_cliente: string
  remitente: Remitente
  destinatario?: Destinatario
  /** El PDF: como Buffer/Uint8Array, o ya en base64. */
  documento: { nombre: string; contenido?: Uint8Array; base64?: string }
  observaciones?: string
  /** Solo con una clave de pruebas (nfk_test_…): resultado que se simula. Con una clave real la API devuelve 422. */
  simular?: Simular
}

export interface EnvioAceptado {
  id: string; referencia_cliente: string; producto: Producto; estado: Estado
  creditos_consumidos: number; saldo_restante: number
  documento_url?: string; recibido_en: string; duplicado?: boolean
  /** true en el entorno de pruebas. */
  prueba?: boolean
}

export interface DocumentoEnvio { tipo: TipoDocumento; url: string; bytes: number | null; generado_en: string }

export interface Envio {
  id: string; referencia_cliente: string; producto: Producto; estado: Estado
  abierto: boolean
  fechas: { recibido_en: string; entregado_en: string | null; abierto_en: string | null; actualizado_en: string }
  documentos: DocumentoEnvio[]
  verificacion_url?: string | null
  /** true en el entorno de pruebas. */
  prueba?: boolean
  detalle_estado?: string
}

export interface Presupuesto {
  paginas: number; tamano_bytes: number
  creditos: { email: number | null; sms: number | null; postal: number | null }
  postal_desglose?: { base: number; paginas_extra: number; creditos_extra: number }
  limites: { postal_max_paginas: number; postal_max_bytes: number; email_max_bytes: number }
  notas: string[]
}

/** Error de la API con el código (`error`) y el mensaje que devuelve el servidor. */
export class NfError extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    mensaje: string,
    public readonly detalles?: unknown,
    public readonly retryAfter?: number,
  ) {
    super(mensaje)
    this.name = 'NfError'
  }
}

export interface Opciones {
  apiKey: string
  urlEnvios?: string
  urlConsulta?: string
  fetch?: typeof fetch
  /** Milisegundos por petición (por defecto 60 000). */
  timeout?: number
}

const ESTADOS_FINALES: ReadonlySet<Estado> = new Set([
  'entregado', 'no_entregado', 'sin_confirmacion', 'anulado', 'rechazado', 'error',
])
export const esEstadoFinal = (e: Estado) => ESTADOS_FINALES.has(e)

export class NotificacionesFehacientes {
  private readonly apiKey: string
  private readonly urlEnvios: string
  private readonly urlConsulta: string
  private readonly f: typeof fetch
  private readonly timeout: number

  constructor(op: Opciones) {
    if (!op?.apiKey) throw new Error('Falta apiKey (cabecera X-API-Key)')
    this.apiKey = op.apiKey
    this.urlEnvios = (op.urlEnvios ?? URL_ENVIOS).replace(/\/$/, '')
    this.urlConsulta = (op.urlConsulta ?? URL_CONSULTA).replace(/\/$/, '')
    this.f = op.fetch ?? fetch
    this.timeout = op.timeout ?? 60_000
  }

  /**
   * Envía email, SMS, burofax postal o testimonio. Repetir con la misma referencia no cobra dos veces.
   * Lanza NfError también si un 2xx trae `error` (duplicado de un envío rechazado): no se ha enviado nada.
   */
  async enviar(envio: NuevoEnvio): Promise<EnvioAceptado> {
    const { contenido, base64, nombre } = envio.documento
    const b64 = base64 ?? (contenido ? Buffer.from(contenido).toString('base64') : undefined)
    if (!b64) throw new Error('documento: indica contenido (bytes del PDF) o base64')
    const cuerpo = { ...envio, documento: { nombre, base64: b64 } }
    const r = await this.json<EnvioAceptado & { error?: string; mensaje?: string }>('POST', `${this.urlEnvios}/envios`, cuerpo)
    if (r.error) {
      throw new NfError(r.error === 'saldo_insuficiente' ? 402 : 200, r.error, r.mensaje ?? 'Envío rechazado: no se ha enviado nada')
    }
    return r
  }

  /** Créditos que costaría un PDF por cada canal. No guarda ni cobra nada. */
  presupuesto(pdf: Uint8Array | string): Promise<Presupuesto> {
    const base64 = typeof pdf === 'string' ? pdf : Buffer.from(pdf).toString('base64')
    return this.json<Presupuesto>('POST', `${this.urlConsulta}/presupuesto`, { documento: { base64 } })
  }

  consultar(id: string): Promise<Envio> {
    return this.json<Envio>('GET', `${this.urlConsulta}/envios/${encodeURIComponent(id)}`)
  }

  consultarPorReferencia(referencia: string): Promise<Envio> {
    const q = new URLSearchParams({ referencia_cliente: referencia })
    return this.json<Envio>('GET', `${this.urlConsulta}/envios?${q}`)
  }

  /** Descarga un PDF (acta de entrega, acta final, testimonio…). */
  async descargarDocumento(id: string, tipo: TipoDocumento): Promise<Uint8Array> {
    const r = await this.peticion('GET', `${this.urlConsulta}/envios/${encodeURIComponent(id)}/documentos/${tipo}`)
    return new Uint8Array(await r.arrayBuffer())
  }

  private async json<T>(metodo: string, url: string, cuerpo?: unknown): Promise<T> {
    const r = await this.peticion(metodo, url, cuerpo)
    return (await r.json()) as T
  }

  private async peticion(metodo: string, url: string, cuerpo?: unknown): Promise<Response> {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), this.timeout)
    try {
      const r = await this.f(url, {
        method: metodo,
        headers: {
          'X-API-Key': this.apiKey,
          Accept: 'application/json',
          ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
        signal: ctrl.signal,
      })
      if (r.ok) return r
      let datos: { error?: string; mensaje?: string; detalles?: unknown } = {}
      try { datos = await r.json() } catch { /* cuerpo no JSON */ }
      const ra = Number(r.headers.get('retry-after'))
      throw new NfError(
        r.status,
        datos.error ?? `http_${r.status}`,
        datos.mensaje ?? `Error HTTP ${r.status}`,
        datos.detalles,
        Number.isFinite(ra) && ra > 0 ? ra : undefined,
      )
    } finally {
      clearTimeout(t)
    }
  }
}

/**
 * Comprueba la firma de un webhook de NF. Pasa el cuerpo EXACTO recibido (texto o bytes),
 * sin volver a serializar el JSON, y la cabecera X-NF-Signature («sha256=<hex>»).
 */
export function verificarWebhook(cuerpo: string | Uint8Array, firma: string | null | undefined, secreto: string): boolean {
  if (!firma || !secreto) return false
  const esperado = 'sha256=' + createHmac('sha256', secreto).update(cuerpo).digest('hex')
  const a = Buffer.from(esperado)
  const b = Buffer.from(firma.trim())
  return a.length === b.length && timingSafeEqual(a, b)
}

export default NotificacionesFehacientes
