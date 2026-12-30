import { NextResponse } from 'next/server'
import { ImapFlow } from 'imapflow'
import { parseBankAlert, isConfirmedSender, CONFIRMED_SENDERS, type BankAlert } from '@/lib/bank-emails'
import { emailToText } from '@/lib/yape-email'

// POST /api/email-sync
// Sincronización opcional con el buzón del usuario (IMAP) para leer SOLO los
// correos de aviso de los remitentes CONFIRMADOS por el usuario (R100, orden
// firme del usuario: «te he dado dos correos nada más para que tomes en
// cuenta, todos los demás son propaganda»):
//   · notificaciones@yape.pe
//   · notificaciones@notificacionesbcp.com.pe
// La propaganda (por ejemplo bcp.comunica@email.bcp.com.pe) y CUALQUIER OTRO
// REMITENTE SE IGNORAN SIEMPRE, aunque su asunto o su dominio parezcan de un
// banco: se filtra DOS veces — en la búsqueda IMAP por FROM exacto y de nuevo
// al leer cada correo comparando la dirección EXACTA del envelope.
// Los avisos vuelven del MÁS NUEVO al MÁS VIEJO (pedido del usuario: los
// últimos correos arriba, los antiguos abajo).
// Las credenciales viajan por petición desde el cliente (se guardan solo en
// el dispositivo) y NO se almacenan en el servidor ni en la base de datos.

const PROVIDERS: Record<string, { host: string; port: number; hint: string }> = {
  gmail: { host: 'imap.gmail.com', port: 993, hint: 'Gmail requiere una «contraseña de aplicación» (myaccount.google.com → Seguridad → Contraseñas de aplicaciones).' },
  outlook: { host: 'outlook.office365.com', port: 993, hint: 'Outlook/Hotmail puede requerir una contraseña de aplicación.' },
  yahoo: { host: 'imap.mail.yahoo.com', port: 993, hint: 'Yahoo requiere una contraseña de aplicación.' },
}

// R100 · Direcciones EXACTAS confirmadas por el usuario (ver CONFIRMED_SENDERS
// en bank-emails): la propaganda del propio banco (bcp.comunica@email.bcp.com.pe)
// y cualquier otro remitente quedan FUERA de la búsqueda y del filtro.
const ALLOWED_SENDERS: string[] = [...CONFIRMED_SENDERS]

interface MimePart {
  headers: string
  body: string
}

function decodePart(headers: string, body: string): string {
  let b = body.replace(/\r?\n--[^\r\n]*--?\s*$/, '')
  if (/content-transfer-encoding:\s*base64/i.test(headers)) {
    b = b.replace(/[^A-Za-z0-9+/=]/g, '')
    try {
      b = Buffer.from(b, 'base64').toString('utf8')
    } catch {
      /* deja el texto tal cual si no se pudo decodificar */
    }
  } else if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
    b = b.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
  }
  return b
}

/** Decodificador MIME compacto: elige la parte text/plain (o text/html) del correo. */
function decodeMimeBody(raw: string): string {
  const headerEnd = raw.search(/\r?\n\r?\n/)
  const headers = headerEnd > 0 ? raw.slice(0, headerEnd) : ''
  const body = headerEnd > 0 ? raw.slice(headerEnd).replace(/^\r?\n\r?\n/, '') : raw
  const ctMatch = headers.match(/Content-Type:\s*[^;\r\n]*(?:;\s*boundary="?([^"\r\n;]+)"?)?/i)
  const boundary = ctMatch?.[1]
  if (boundary) {
    const parts = body.split(`--${boundary}`).map<MimePart>((chunk) => {
      const pEnd = chunk.search(/\r?\n\r?\n/)
      return {
        headers: pEnd > 0 ? chunk.slice(0, pEnd) : '',
        body: pEnd > 0 ? chunk.slice(pEnd).replace(/^\r?\n\r?\n/, '') : chunk,
      }
    })
    let chosen = ''
    let score = -1
    for (const p of parts) {
      const isPlain = /content-type:\s*text\/plain/i.test(p.headers)
      const isHtml = /content-type:\s*text\/html/i.test(p.headers)
      if (!isPlain && !isHtml) continue
      const s = isPlain ? 2 : 1
      if (s > score) {
        score = s
        chosen = decodePart(p.headers, p.body)
      }
    }
    if (chosen) return chosen
  }
  return decodePart(headers, body)
}

export async function POST(req: Request) {
  let email = ''
  try {
    const body = (await req.json()) as {
      provider?: string
      email?: string
      password?: string
      limit?: number
      host?: string
      port?: number
      // R98 · «since» (ISO): en modo AUTOMÁTICO el cliente manda el momento en
      // que se activó el registro automático; SOLO se leen avisos que llegaron
      // DESPUÉS de ese instante — los correos anteriores no se tocan (el
      // pasado se revisa solo en modo MANUAL, pedido del usuario).
      since?: string
    }
    email = (body.email ?? '').trim()
    const password = body.password ?? ''
    const limit = Math.min(Math.max(Number(body.limit) || 15, 1), 40)
    if (!email || !password) {
      return NextResponse.json({ error: 'Escribe tu correo y la contraseña de aplicación.' }, { status: 400 })
    }
    const conf = PROVIDERS[body.provider ?? 'gmail'] ?? {
      host: (body.host ?? '').trim(),
      port: Number(body.port) || 993,
      hint: 'Servidor personalizado.',
    }
    if (!conf.host) {
      return NextResponse.json({ error: 'Indica el servidor IMAP (host) para el proveedor elegido.' }, { status: 400 })
    }

    const client = new ImapFlow({
      host: conf.host,
      port: conf.port,
      secure: true,
      auth: { user: email, pass: password },
      logger: false,
      // Fallar RÁPIDO para que el usuario no espere colgado: saludo del
      // servidor y socket con tope (Gmail a veces tarda/renuncia desde IPs
      // de nube; sin tope la petición quedaba decenas de segundos).
      greetingTimeout: 15000,
      socketTimeout: 20000,
      connectionTimeout: 15000,
      tls: { rejectUnauthorized: false },
    })

    try {
      await client.connect()
    } catch (err) {
      // Antes este catch tragaba el motivo real (contraseña rechazada vs red
      // caída) y siempre decía «revisa el correo y la contraseña», lo que
      // confundía al usuario cuyo correo y contraseña SÍ eran correctos:
      // Gmail rechaza la contraseña normal de la cuenta para apps ajenas
      // aunque sea correcta, y solo acepta una «contraseña de aplicación».
      const e = err as { code?: string; responseStatus?: string; responseText?: string; message?: string }
      // Registro en el servidor SIN credenciales: solo códigos técnicos.
      console.error('IMAP_CONNECT_FAIL', conf.host, JSON.stringify({
        code: e.code ?? null,
        status: e.responseStatus ?? null,
        text: (e.responseText ?? e.message ?? '').slice(0, 160),
      }))
      const serverTxt = `${e.responseStatus ?? ''} ${e.responseText ?? e.message ?? ''}`.replace(/\s+/g, ' ').trim()
      const esAuth = /AUTHENTICATIONFAILED|Invalid credentials|PASSWORDDEPRECATED|WEBLOGINREQUIRED|authentication/i.test(serverTxt)
      const esRed = /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|CONNECT_TIMEOUT|GREETING_TIMEOUT|UPGRADE_TIMEOUT|certificate|TLS|socket|network|Lookup failed|lookup/i.test(`${e.code ?? ''} ${serverTxt}`)
      if (esAuth) {
        return NextResponse.json(
          {
            error:
              `El servidor de correo RECHAZÓ el inicio de sesión (AUTENTICACIÓN). ` +
              `Tu correo y tu contraseña pueden estar bien escritos, pero Gmail ya NO acepta la contraseña normal de la cuenta para apps externas como esta: solo acepta una «contraseña de aplicación» de 16 caracteres. ` +
              `Créala gratis en myaccount.google.com → Seguridad → Verificación en 2 pasos (activarla si no la tienes) → Contraseñas de aplicaciones, y pega AQUÍ esa contraseña de 16, no la de siempre.`,
          },
          { status: 401 },
        )
      }
      if (esRed) {
        // R146 · El mensaje anterior («revisa tu conexión a internet») culpar
        // al usuario aunque SU internet estuviera perfecto: el que no logró
        // conectar fue el SERVIDOR de la app con el buzón. Se dice la verdad
        // y se da una acción clara, sin textos técnicos crudos.
        return NextResponse.json(
          {
            error:
              `No pudimos conectar con el servidor de tu correo (${conf.host}). No es un problema de tu internet: ` +
              `puede ser un corte temporal del servicio de correo o de la red del servidor de la app. ` +
              `Inténtalo de nuevo en unos minutos; si sigue igual, revisa que usas una «contraseña de aplicación» vigente.`,
          },
          { status: 502 },
        )
      }
      const hint = PROVIDERS[body.provider ?? 'gmail']?.hint
      return NextResponse.json(
        { error: `No se pudo conectar al buzón (${conf.host}).${serverTxt ? ` El servidor respondió: ${serverTxt.slice(0, 140)}.` : ''}${hint ? ` ${hint}` : ''}` },
        { status: 401 },
      )
    }

    const results: {
      messageId: string
      subject: string
      from: string
      date: string | null
      parsed: BankAlert
      text: string
    }[] = []

    // Orden real (timestamp del envelope) para devolver del MÁS NUEVO al
    // MÁS VIEJO (R100, pedido del usuario: los últimos correos arriba).
    const fetched: { ts: number; row: (typeof results)[number] }[] = []

    // Búsqueda SOLO por los DOS remitentes confirmados, por dirección EXACTA
    // (nunca por dominio: la publicidad del propio banco sale de un dominio
    // igual al oficial y por eso entraba; R100, pedido del usuario).
    const criteria = {
      or: ALLOWED_SENDERS.map((addr) => ({ from: addr })),
    }

    // R98 · Corte temporal: en automático, solo DESDE la activación.
    //  · Búsqueda IMAP: SEARCH SINCE es por DÍA (RFC 3501), así que se baja
    //    al inicio del día del corte para no perder avisos del mismo día;
    //  · el corte EXACTO por hora se hace al leer cada correo, comparando la
    //    fecha real del envelope contra el instante de activación.
    //  Sin «since» válido se usa la ventana de siempre (45 días: modo manual).
    const sinceRaw = typeof body.since === 'string' && body.since ? new Date(body.since) : null
    const sinceTs = sinceRaw && !Number.isNaN(sinceRaw.getTime()) && sinceRaw.getTime() <= Date.now() ? sinceRaw : null
    const sinceDate = sinceTs
      ? new Date(Math.floor(sinceTs.getTime() / 86400000) * 86400000)
      : new Date(Date.now() - 45 * 86400000)
    const lock = await client.getMailboxLock('INBOX')
    try {
      let uids: number[] = []
      try {
        uids = (await client.search({ ...criteria, since: sinceDate })) as unknown as number[]
      } catch (searchErr) {
        // Antes un fallo de búsqueda pasaba mudo como «no hay avisos»: mejor
        // dejarlo registrado para diagnóstico.
        console.error('IMAP_SEARCH_FAIL', conf.host, searchErr instanceof Error ? searchErr.message : String(searchErr))
        uids = []
      }
      const latest = (uids ?? []).slice(-limit)
      for await (const msg of client.fetch(latest, { envelope: true, source: true, uid: true })) {
        // Filtro DURO por la dirección EXACTA del envelope (R100): aunque el
        // buscador IMAP arrastre un remitente parecido (publicidad del mismo
        // banco, phishing), aquí solo pasan los DOS remitentes confirmados.
        const fromAddrs = (msg.envelope?.from ?? []).map((f) => (f.address ?? '').toLowerCase()).join(',')
        if (!isConfirmedSender(fromAddrs)) continue
        // R98 · En modo automático, fuera TODO correo anterior al corte: solo
        // pasan los avisos que llegaron DESPUÉS de activar el registro.
        const msgDate = msg.envelope?.date ? new Date(msg.envelope.date) : null
        if (sinceTs) {
          if (!msgDate || msgDate.getTime() < sinceTs.getTime()) continue
        }
        const raw = msg.source ? msg.source.toString('utf8') : ''
        const text = emailToText(decodeMimeBody(raw))
        fetched.push({
          ts: msgDate ? msgDate.getTime() : 0,
          row: {
            messageId: msg.envelope?.messageId ?? String(msg.uid),
            subject: msg.envelope?.subject ?? '(sin asunto)',
            from: (msg.envelope?.from ?? []).map((f) => [f.name, f.address].filter(Boolean).join(' ')).join(', '),
            date: msgDate ? msgDate.toISOString().slice(0, 10) : null,
            parsed: parseBankAlert(text, 'correo', fromAddrs),
            text: text.slice(0, 1200),
          },
        })
      }
    } finally {
      lock.release()
      try {
        await client.logout()
      } catch {
        /* el cierre es best-effort */
      }
    }

    // R100 · Del MÁS NUEVO al MÁS VIEJO: los últimos correos van arriba en
    // la lista de avisos y los antiguos abajo (pedido del usuario).
    fetched.sort((a, b) => b.ts - a.ts)
    for (const f of fetched) results.push(f.row)

    return NextResponse.json({ ok: true, emails: results, host: conf.host })
  } catch (err) {
    console.error('EMAIL_SYNC_ERROR', err, email ? `usuario: ${email}` : '')
    return NextResponse.json({ error: 'Ocurrió un error al revisar el buzón. Inténtalo de nuevo.' }, { status: 500 })
  }
}
