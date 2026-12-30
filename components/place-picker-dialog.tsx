'use client'

// Selector de lugar con mapa (como "Seleccionar lugar" de la app de referencia).
// - Búsqueda de lugares con Nominatim/OpenStreetMap (gratis, sin clave de API)
// - "Usar mi ubicación" con geolocalización del navegador
// - Vista previa del mapa con marcador (iframe de OpenStreetMap)
// - Lugares recientes reutilizados de movimientos anteriores
// - Entrada manual: funciona incluso sin internet (el nombre se guarda igual)

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { MapPin, Search, Loader2, Crosshair, X, Check, MapPinned } from 'lucide-react'

export interface PlaceValue {
  place: string
  lat: number | null
  lng: number | null
}

interface SearchHit {
  display: string
  short: string
  lat: number
  lng: number
}

const NOMINATIM = 'https://nominatim.openstreetmap.org'

function mapEmbedUrl(lat: number, lng: number): string {
  const d = 0.004
  const bbox = [lng - d, lat - d, lng + d, lat + d].join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat},${lng}`
}

export function PlacePickerDialog({
  open,
  onOpenChange,
  value,
  recentPlaces = [],
  onSave,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  value: PlaceValue | null
  recentPlaces?: string[]
  onSave: (v: PlaceValue | null) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const [selected, setSelected] = useState<PlaceValue | null>(null)
  const [manual, setManual] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  // al abrir, precarga el valor actual
  useEffect(() => {
    if (open) {
      setSelected(value)
      setQuery('')
      setResults([])
      setSearchError(false)
      setManual(false)
    }
  }, [open, value])

  // búsqueda con debounce (Nominatim pide máximo 1 petición por segundo)
  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (q.length < 3 || manual) {
      setResults([])
      setSearchError(false)
      return
    }
    const t = setTimeout(async () => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setSearching(true)
      setSearchError(false)
      try {
        const res = await fetch(
          `${NOMINATIM}/search?format=json&limit=6&accept-language=es&q=${encodeURIComponent(q)}`,
          { signal: ctrl.signal, headers: { Accept: 'application/json' } },
        )
        const json = (await res.json()) as { display_name: string; lat: string; lon: string; name?: string }[]
        setResults(json.map((r) => ({
          display: r.display_name,
          short: r.name || r.display_name.split(',')[0],
          lat: Number(r.lat),
          lng: Number(r.lon),
        })))
      } catch {
        if (!ctrl.signal.aborted) setSearchError(true)
      } finally {
        setSearching(false)
      }
    }, 700)
    return () => clearTimeout(t)
  }, [query, open, manual])

  function pick(hit: SearchHit) {
    setSelected({ place: hit.short, lat: hit.lat, lng: hit.lng })
  }

  function useMyLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        let name = `Mi ubicación (${lat.toFixed(4)}, ${lng.toFixed(4)})`
        try {
          const res = await fetch(`${NOMINATIM}/reverse?format=json&accept-language=es&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } })
          const json = (await res.json()) as { address?: Record<string, string>; display_name?: string }
          const a = json.address ?? {}
          name = [a.neighbourhood || a.suburb || a.village || a.town, a.city || a.state].filter(Boolean).join(', ') || json.display_name?.split(',').slice(0, 2).join(',') || name
        } catch { /* sin internet: se usan las coordenadas */ }
        setSelected({ place: name, lat, lng })
        setLocating(false)
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  function confirm() {
    if (!selected || !selected.place.trim()) return
    onSave({ place: selected.place.trim(), lat: selected.lat, lng: selected.lng })
    onOpenChange(false)
  }

  const recents = useMemo(() => {
    const cur = value?.place?.trim().toLowerCase()
    return recentPlaces.filter((p) => p.trim() && p.trim().toLowerCase() !== cur).slice(0, 6)
  }, [recentPlaces, value])

  const hasCoords = selected?.lat != null && selected?.lng != null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> Seleccionar lugar</DialogTitle>
          <DialogDescription>Busca el lugar, usa tu ubicación actual o escríbelo manualmente.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Búsqueda */}
          <div className="flex items-center gap-2 rounded-xl border px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setManual(false) }}
              placeholder="Buscar lugar (ej. Plaza de Armas, Cusco)"
              aria-label="Buscar lugar"
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
            {searching && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
          </div>

          {/* Resultados */}
          {results.length > 0 && (
            <ul className="max-h-44 divide-y overflow-y-auto rounded-lg border scrollbar-thin">
              {results.map((hit, i) => (
                <li key={i}>
                  <button
                    className={cn(
                      'flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                      selected?.lat === hit.lat && selected?.lng === hit.lng && 'bg-muted font-medium',
                    )}
                    onClick={() => pick(hit)}
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{hit.short}</span>
                      <span className="block truncate text-xs text-muted-foreground">{hit.display}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searchError && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              Sin conexión con el buscador de mapas. Puedes escribir el nombre del lugar manualmente o usar tu ubicación.
            </p>
          )}

          {/* Mi ubicación */}
          <Button variant="outline" onClick={useMyLocation} disabled={locating} className="w-full gap-2">
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4 text-primary" />}
            {locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}
          </Button>

          {/* Lugares recientes */}
          {recents.length > 0 && !selected && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Lugares recientes</p>
              <div className="flex flex-wrap gap-1.5">
                {recents.map((p) => (
                  <button
                    key={p}
                    className="rounded-full border px-2.5 py-1 text-xs transition-colors hover:bg-muted"
                    onClick={() => setSelected({ place: p, lat: null, lng: null })}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Mapa */}
          {hasCoords ? (
            <div className="overflow-hidden rounded-xl border">
              <iframe
                key={`${selected!.lat},${selected!.lng}`}
                src={mapEmbedUrl(selected!.lat!, selected!.lng!)}
                title="Mapa del lugar"
                className="h-44 w-full border-0"
                loading="lazy"
              />
            </div>
          ) : (
            <div className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed text-muted-foreground">
              <MapPinned className="h-6 w-6" />
              <p className="text-xs">El mapa aparece al elegir un lugar con coordenadas</p>
            </div>
          )}

          {/* Nombre del lugar (editable) */}
          {selected && (
            <div className="rounded-lg border p-3">
              <label className="mb-1.5 block text-sm font-medium">Nombre del lugar</label>
              <Input
                value={selected.place}
                onChange={(e) => setSelected({ ...selected, place: e.target.value })}
                placeholder="Ej. Mercado Wanchaq"
                aria-label="Nombre del lugar"
              />
              {hasCoords && (
                <p className="mt-1.5 text-xs text-muted-foreground">Coordenadas: {selected.lat!.toFixed(5)}, {selected.lng!.toFixed(5)}</p>
              )}
            </div>
          )}

          {/* Lugar guardado */}
          {value?.place && (
            <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <MapPin className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">Actual: <span className="font-medium">{value.place}</span></span>
              <Button
                size="sm" variant="ghost"
                className="h-7 gap-1 text-destructive hover:text-destructive"
                onClick={() => { setSelected(null); onSave(null); onOpenChange(false) }}
              >
                <X className="h-3.5 w-3.5" /> Quitar
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={confirm} disabled={!selected?.place?.trim()} className="gap-1.5 bg-primary">
            <Check className="h-4 w-4" /> Guardar lugar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
