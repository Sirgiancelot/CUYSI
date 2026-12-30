// Audio: grabación del navegador → WAV PCM (16 kHz, mono, 16 bits).
// El servicio ASR del servidor transcribe WAV/MP3 con máxima fidelidad;
// los navegadores graban webm/opus o mp4/aac, así que convertimos SIEMPRE
// a WAV antes de enviar. Si la conversión falla (navegador raro), se envía
// el audio original tal cual.

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(new Error('read'))
    fr.readAsDataURL(blob)
  })
}

function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
}

/** Codifica muestras Float32 (mono) como WAV PCM de 16 bits */
function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  writeAscii(v, 0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  writeAscii(v, 8, 'WAVE')
  writeAscii(v, 12, 'fmt ')
  v.setUint32(16, 16, true)   // tamaño del bloque fmt
  v.setUint16(20, 1, true)    // PCM
  v.setUint16(22, 1, true)    // mono
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * 2, true) // bytes/seg
  v.setUint16(32, 2, true)    // alineación de bloque
  v.setUint16(34, 16, true)   // bits por muestra
  writeAscii(v, 36, 'data')
  v.setUint32(40, samples.length * 2, true)
  let o = 44
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

/**
 * Convierte el audio grabado (webm/opus, mp4/aac…) en data URL WAV 16 kHz mono.
 * Antes de codificar RECORTA los silencios y NORMALIZA el volumen: los
 * celulares suelen grabar bajo y con aire al inicio/final, y eso era una de
 * las causas de que el reconocimiento entendiera solo una parte. Devuelve
 * null si el navegador no puede decodificar la grabación.
 */
export async function blobToWavDataUrl(blob: Blob): Promise<string | null> {
  try {
    const buf = await blob.arrayBuffer()
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    const ctx = new AC()
    const audio = await ctx.decodeAudioData(buf)
    // Mezcla todos los canales a mono
    const len = audio.length
    const mono = new Float32Array(len)
    const ch = audio.numberOfChannels
    for (let c = 0; c < ch; c++) {
      const d = audio.getChannelData(c)
      for (let i = 0; i < len; i++) mono[i] += d[i] / ch
    }
    // Recorte de silencios: conserva un margen de 200 ms alrededor de la voz
    let maxAbs = 0
    for (let i = 0; i < len; i++) maxAbs = Math.max(maxAbs, Math.abs(mono[i]))
    let working = mono
    if (maxAbs > 0.0005) {
      const umbral = Math.max(0.012, maxAbs * 0.04)
      const margen = Math.round(audio.sampleRate * 0.2)
      let ini = 0
      let fin = len - 1
      while (ini < len && Math.abs(mono[ini]) < umbral) ini++
      while (fin > ini && Math.abs(mono[fin]) < umbral) fin--
      ini = Math.max(0, ini - margen)
      fin = Math.min(len - 1, fin + margen)
      if (fin - ini > audio.sampleRate * 0.3) {
        // nueva instancia MÁS CORTA: fuera el silencio sobrante de los extremos
        working = mono.slice(ini, fin + 1)
      }
    }
    // Normalización de ganancia: sube la voz grabada baja a un nivel óptimo
    // para el ASR (tope de x5 para no amplificar ruido de fondo en exceso)
    let pico = 0
    for (let i = 0; i < working.length; i++) pico = Math.max(pico, Math.abs(working[i]))
    if (pico > 0.0005 && pico < 0.92) {
      const g = Math.min(5, 0.92 / pico)
      for (let i = 0; i < working.length; i++) working[i] *= g
    }
    // Re-muestreo a 16 kHz (tamaño y calidad ideal para ASR)
    const TARGET = 16000
    let samples = working
    let rate = audio.sampleRate
    if (rate !== TARGET) {
      const OAC: typeof OfflineAudioContext | undefined =
        window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext
      if (OAC) {
        const wlen = working.length
        const off = new OAC(1, Math.ceil((wlen * TARGET) / rate), TARGET)
        const src = off.createBufferSource()
        const b = off.createBuffer(1, wlen, rate)
        b.copyToChannel(working, 0)
        src.buffer = b
        src.connect(off.destination)
        src.start()
        const rendered = await off.startRendering()
        samples = rendered.getChannelData(0)
        rate = TARGET
      }
    }
    void ctx.close()
    const wav = encodeWav(samples, rate)
    return await blobToDataUrl(wav)
  } catch {
    return null
  }
}

/** Data URL del audio original (respaldo si la conversión a WAV falla) */
export async function blobToAudioDataUrl(blob: Blob): Promise<string> {
  return blobToDataUrl(blob)
}
