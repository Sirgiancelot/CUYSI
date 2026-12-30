'use client'

// ============================================================
// R73 · Foto de perfil con recorte ELEGIBLE.
// El usuario elige una imagen de su dispositivo y selecciona la
// zona exacta que quiere guardar: la imagen se muestra dentro de
// un cuadro con máscara circular; se ARRASTRA para posicionarla y
// se ajusta el ZOOM para encuadrar. Al guardar se recorta justo el
// área del círculo (320×320, JPEG) y queda como foto de perfil:
// aparece en el panel lateral y aquí, en Configuración → Perfil.
// Todo local: nada sale del dispositivo salvo el recorte final
// (se guarda en los ajustes de la app, igual que el nombre).
// ============================================================
import { useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { Button } from '@/components/ui/button'
import { ImageUp, Trash2, User } from 'lucide-react'

/** Lado del cuadro de recorte (px en pantalla) */
const BOX = 288
/** Lado de la imagen guardada (px reales) */
const OUT = 320
/** Diámetro del círculo de selección (px en pantalla) */
const CIRCLE = 224

type ImgState = { el: HTMLImageElement; w: number; h: number }

/** Selector + editor de foto de perfil. `image` es el dataURL guardado
 *  (o null si no hay). `onSave` recibe el recorte final; `onRemove` borra. */
export function AvatarPicker({ image, onSave, onRemove }: { image: string | null; onSave: (dataUrl: string) => Promise<void>; onRemove: () => Promise<void> }) {
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [img, setImg] = useState<ImgState | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [saving, setSaving] = useState(false)
  const dragRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Escala base para CUBRIR todo el cuadro, multiplicada por el zoom
  const fit = img ? Math.max(BOX / img.w, BOX / img.h) : 1
  const scale = fit * zoom

  // La imagen siempre debe cubrir el cuadro: límites del desplazamiento
  const clamp = (x: number, y: number, s: number) => ({
    x: Math.min(0, Math.max(BOX - (img?.w ?? 0) * s, x)),
    y: Math.min(0, Math.max(BOX - (img?.h ?? 0) * s, y)),
  })

  // Al cargar la imagen: centrada y con zoom 1
  const onImgLoad = (el: HTMLImageElement) => {
    const st: ImgState = { el, w: el.naturalWidth, h: el.naturalHeight }
    const s = Math.max(BOX / st.w, BOX / st.h)
    setImg(st)
    setZoom(1)
    setPos({ x: (BOX - st.w * s) / 2, y: (BOX - st.h * s) / 2 })
  }

  const pickFile = (f: File | undefined) => {
    if (!f || !f.type.startsWith('image/')) return
    const url = URL.createObjectURL(f)
    setFileUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return url
    })
    setImg(null)
  }

  // Zoom: mantener anclado el CENTRO del cuadro (lo que se ve no "salta")
  const onZoom = (z: number) => {
    if (!img) return
    const sOld = fit * zoom
    const sNew = fit * z
    setPos((p) => clamp(BOX / 2 - (BOX / 2 - p.x) * (sNew / sOld), BOX / 2 - (BOX / 2 - p.y) * (sNew / sOld), sNew))
    setZoom(z)
  }

  // Arrastre con el puntero (ratón o dedo)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!img) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { px: e.clientX, py: e.clientY, ox: pos.x, oy: pos.y }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d) return
    setPos(clamp(d.ox + (e.clientX - d.px), d.oy + (e.clientY - d.py), scale))
  }
  const onPointerUp = () => {
    dragRef.current = null
  }

  // Guardar: dibujar SOLO la zona del cuadro en un canvas 320×320
  const save = async () => {
    if (!img) return
    setSaving(true)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = OUT
      canvas.height = OUT
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Sin canvas')
      const sw = BOX / scale
      ctx.drawImage(img.el, -pos.x / scale, -pos.y / scale, sw, sw, 0, 0, OUT, OUT)
      await onSave(canvas.toDataURL('image/jpeg', 0.85))
      setFileUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
      setImg(null)
    } finally {
      setSaving(false)
    }
  }

  const open = fileUrl !== null
  return (
    <>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          {image ? (
            <img src={image} alt="Foto de perfil" className="h-20 w-20 rounded-full object-cover ring-2 ring-primary/30" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
              <User className="h-9 w-9 text-primary/60" aria-hidden />
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm font-medium">Foto de perfil</p>
          <p className="text-xs text-muted-foreground">Elige una imagen y selecciona la zona que quieres guardar: muévela con el dedo o el ratón y ajusta el zoom dentro del círculo.</p>
          <div className="flex flex-wrap gap-2 pt-0.5">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()}>
              <ImageUp className="h-4 w-4" aria-hidden /> {image ? 'Cambiar foto' : 'Elegir foto'}
            </Button>
            {image && (
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => void onRemove()}>
                <Trash2 className="h-4 w-4" aria-hidden /> Quitar
              </Button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Elegir imagen de perfil"
        onChange={(e) => {
          pickFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <Dialog open={open} onOpenChange={(v) => { if (!v) { setFileUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return null }); setImg(null) } }}>
        <DialogContent className="sm:max-w-[22rem]">
          <DialogHeader>
            <DialogTitle>Elige la zona de la imagen</DialogTitle>
            <DialogDescription>Arrastra la imagen para posicionarla y ajusta el zoom. Lo que queda dentro del círculo es lo que se guarda.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3">
            <div
              className="relative touch-none select-none overflow-hidden rounded-xl bg-muted"
              style={{ width: BOX, height: BOX, cursor: img ? (dragRef.current ? 'grabbing' : 'grab') : 'default' }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {fileUrl && (
                <img
                  src={fileUrl}
                  alt="Imagen seleccionada"
                  draggable={false}
                  className="pointer-events-none absolute max-w-none"
                  style={{ left: pos.x, top: pos.y, width: img ? img.w * scale : undefined, height: img ? img.h * scale : undefined }}
                  onLoad={(e) => onImgLoad(e.currentTarget)}
                />
              )}
              {/* Máscara circular: lo de fuera se oscurece */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="rounded-full border-2 border-white/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" style={{ width: CIRCLE, height: CIRCLE }} />
              </div>
              {!img && <p className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">Cargando imagen…</p>}
            </div>
            <div className="flex w-full items-center gap-3">
              <span className="text-xs text-muted-foreground">Zoom</span>
              <Slider
                value={[zoom]}
                min={1}
                max={3}
                step={0.05}
                aria-label="Zoom de la imagen"
                onValueChange={(v) => onZoom(v[0] ?? 1)}
                className="flex-1"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setFileUrl(null)}>Cancelar</Button>
            <Button onClick={() => void save()} disabled={!img || saving} className="bg-primary">
              {saving ? 'Guardando…' : 'Guardar foto'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
