// Compresión de imágenes en el cliente (canvas -> WebP) para
// que los comprobantes fotográficos nunca ralenticen la app.

export async function compressImage(file: File, maxSize = 1280, quality = 0.72): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close?.()
  let out = canvas.toDataURL('image/webp', quality)
  if (!out.startsWith('data:image/webp')) {
    // navegador sin soporte WebP -> JPEG con menor calidad
    out = canvas.toDataURL('image/jpeg', Math.max(0.5, quality - 0.1))
  }
  return out
}

export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.split(',')[1] ?? ''
  return Math.round(base64.length * 0.75)
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}
