'use client'

// Visor de comprobantes con carga diferida: la imagen solo se descarga al abrirlo.
// El contenido se remonta por clave para que cada foto se cargue fresca.
import { useEffect, useState } from 'react'
import { useApp } from '@/lib/store'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtBytes } from '@/lib/image'

function PhotoContent({ txId, title }: { txId: string; title: string }) {
  const [photo, setPhoto] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    fetch(`/api/photo?id=${encodeURIComponent(txId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Sin comprobante'))))
      .then((j) => { if (alive) setPhoto(j.photo) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [txId])

  return (
    <>
      <div className="flex min-h-64 items-center justify-center rounded-lg bg-muted/50 p-2">
        {!photo && !failed && <Skeleton className="h-64 w-full" />}
        {photo && (
           
          <img src={photo} alt={`Comprobante de ${title}`} className="max-h-[60dvh] w-auto rounded-md object-contain" loading="lazy" />
        )}
        {failed && <p className="text-sm text-muted-foreground">No se pudo cargar el comprobante.</p>}
      </div>
      {photo && <p className="mt-1 text-right text-xs text-muted-foreground">Tamaño optimizado: {fmtBytes(Math.round((photo.split(',')[1]?.length ?? 0) * 0.75))}</p>}
    </>
  )
}

export function PhotoViewerDialog() {
  const { photoViewer, closePhoto } = useApp()

  return (
    <Dialog open={photoViewer.open} onOpenChange={(o) => { if (!o) closePhoto() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{photoViewer.title || 'Comprobante'}</DialogTitle>
          <DialogDescription>Carga diferida: solo se descarga cuando lo abres.</DialogDescription>
        </DialogHeader>
        {photoViewer.txId && <PhotoContent key={photoViewer.txId} txId={photoViewer.txId} title={photoViewer.title || 'comprobante'} />}
      </DialogContent>
    </Dialog>
  )
}
