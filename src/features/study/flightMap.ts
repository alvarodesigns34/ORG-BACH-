/**
 * El mapa del modo estudio, sobre MapLibre.
 *
 * Es un controlador imperativo y no un componente declarativo: el mapa es un
 * objeto con estado propio (cámara, estilo cargado, marcadores) y la vista le
 * da órdenes por etapa — «enseña el alcance», «sigue al avión» —. Intentar
 * reconciliarlo con React en cada render solo añadiría trabajo y tirones.
 *
 * Mapas: OpenFreeMap (gratis, sin claves; datos © OpenStreetMap).
 */

import type { FeatureCollection } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  Map as MapLibreMap,
  Marker,
  type EaseToOptions,
  type FlyToOptions,
  type GeoJSONSource,
  type ImageSource,
  type LngLatBoundsLike,
  setWorkerUrl,
} from 'maplibre-gl'
// MapLibre 6 trae el «worker» (el que decodifica las teselas) en un archivo
// aparte. Vite no lo localiza solo: se le da la URL del archivo publicado.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

setWorkerUrl(workerUrl)

// El mapa satélite se retiró: libera lo que guardaba en el dispositivo.
if (typeof caches !== 'undefined') void caches.delete('orbita-mapa-satelite-v1').catch(() => {})

/**
 * Deja en caché (HTTP y Service Worker) lo que el mapa pide nada más crearse:
 * el worker y el descriptor de las teselas vectoriales. No arranca workers ni
 * WebGL: solo descarga, para no gastar memoria si al final no se abre Estudio.
 */
export async function warmUpMapAssets(): Promise<void> {
  await Promise.allSettled([
    fetch(workerUrl, { credentials: 'same-origin' }),
    fetch(VECTOR_TILEJSON, { mode: 'cors', credentials: 'omit' }),
    // Las letras de los nombres (países, mares): MapLibre las pedía solo
    // después de las teselas, otra vuelta de red antes de ver el globo.
    ...['Noto Sans Bold', 'Noto Sans Italic', 'Noto Sans Regular'].map((font) =>
      fetch(`https://tiles.openfreemap.org/fonts/${encodeURIComponent(font)}/0-255.pbf`, {
        mode: 'cors',
        credentials: 'omit',
      }),
    ),
  ])
}

import { buildStyle, MAP_LABEL_LAYERS, VECTOR_TILEJSON, type MapLookOptions } from './mapStyle'
import { MERCATOR_MAX_LAT, paintNight, type NightInk } from './daylight'
import {
  arc,
  bearing,
  circle,
  interpolate,
  type Airport,
  type Destination,
  type LatLon,
} from '@/domain/flights'

export type { MapLookOptions }
export type MapStatus = 'cargando' | 'listo' | 'sin_cartografia' | 'no_disponible' | 'sin_webgl'

/** Colores de lo que se dibuja encima, según el mapa de debajo. */
function inkFor(look: MapLookOptions) {
  if (look.tone === 'dark') {
    return { accent: '#4da3ff', route: '#ffffff', muted: 'rgba(255, 255, 255, 0.42)', history: 'rgba(255,255,255,0.28)' }
  }
  return { accent: '#0064d2', route: '#0064d2', muted: 'rgba(0, 100, 210, 0.5)', history: 'rgba(0, 70, 150, 0.32)' }
}

const sameLook = (a: MapLookOptions, b: MapLookOptions) =>
  a.kind === b.kind && a.tone === b.tone && a.labels === b.labels && a.globe === b.globe

/** Inclinación de la cámara en vuelo sobre la esfera: se ve el horizonte. */
const FLIGHT_PITCH = 42
/** Lo que el avión puede separarse del centro antes de reencuadrar. */
const FOLLOW_SLACK_PX = 18
/** Al despegar y aterrizar, más inclinada: como mirar por la ventanilla. */
const LOW_PITCH = 58

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

/**
 * Día y noche sobre la esfera: solo con el globo alejado (como Apple Maps).
 * A partir de este zoom se desvanece; desde `NIGHT_HIDE` ya no se dibuja.
 */
const NIGHT_FADE = 3.2
const NIGHT_HIDE = 4.6
/** Tamaño de la imagen de la noche: el crepúsculo ocupa ~10 píxeles. */
const NIGHT_SIZE = 256

function nightInkFor(look: MapLookOptions): NightInk {
  if (look.tone === 'dark') return { r: 0, g: 2, b: 10, alpha: 0.62 }
  // 0,42 (antes 0,58): de día, la noche tapaba media Europa en gris pizarra.
  // Noche azulada (no gris) sobre la tierra clara y el mar azul.
  return { r: 14, g: 30, b: 78, alpha: 0.42 }
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

/**
 * Avión de línea visto desde arriba: fuselaje, alas en flecha con motores,
 * estabilizadores y luces de navegación (roja a babor, verde a estribor y el
 * destello blanco de la cola). Una copia difuminada hace de sombra en el
 * suelo: separada del avión, se nota que vuela.
 */
const PLANE_SHAPE = `<path d="M32 2.5c2.4 0 3.9 3 3.9 7.2V25l21.6 13.4c.9.6 1.4 1.5 1.4 2.5v2.6L35.9 36.4v13.4l7 5.2c.5.4.8.9.8 1.5v2.4L32 56.2l-11.7 2.7v-2.4c0-.6.3-1.1.8-1.5l7-5.2V36.4L5.1 43.5v-2.6c0-1 .5-1.9 1.4-2.5L28.1 25V9.7c0-4.2 1.5-7.2 3.9-7.2z"/><path d="M17.6 31.2h3.6v6.6a1.8 1.8 0 0 1-3.6 0zM42.8 31.2h3.6v6.6a1.8 1.8 0 0 1-3.6 0z"/>`
const PLANE_SVG = `<svg class="fm-plane-shadow" viewBox="0 0 64 64" aria-hidden="true">${PLANE_SHAPE}</svg><svg class="fm-plane-body" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="fm-sheen" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".42" stop-color="#fff" stop-opacity=".0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs><g fill="currentColor">${PLANE_SHAPE}</g><path fill="url(#fm-sheen)" d="M32 2.5c2.4 0 3.9 3 3.9 7.2v40.1L32 56.2l-3.9-6.4V9.7c0-4.2 1.5-7.2 3.9-7.2z"/><circle class="fm-light fm-light-port" cx="5.9" cy="42.2" r="1.6"/><circle class="fm-light fm-light-starboard" cx="58.1" cy="42.2" r="1.6"/><circle class="fm-light fm-light-strobe" cx="32" cy="57.6" r="1.4"/></svg>`

const ll = (p: LatLon): [number, number] => [p.lon, p.lat]

function boundsOf(points: [number, number][]): LngLatBoundsLike {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return [
    [minX, minY],
    [maxX, maxY],
  ]
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export class FlightMap {
  readonly map: MapLibreMap
  private look: MapLookOptions
  private ready = false
  private loadTimeout = 0
  private revealFrame = 0
  private hasTiles = false
  private routeKey = ''

  // Lo dibujado, para volver a ponerlo si cambia el estilo.
  private range: [number, number][] | null = null
  private routeDone: [number, number][] = []
  private routeTodo: [number, number][] = []

  private originMarker: Marker | null = null
  private destMarker: Marker | null = null
  private planeMarker: Marker | null = null
  private pins = new Map<string, Marker>()

  private climbUntil = 0

  /** El avión se desliza entre dos avisos de posición en vez de saltar. */
  private glideFrame = 0
  private planeAt: LatLon | null = null

  private nightPixels: ImageData | null = null
  private nightTimer = 0
  private onVisible = () => {
    if (document.visibilityState === 'visible') this.paintNight()
  }

  /** El usuario ha movido el mapa a mano: deja de seguir al avión. */
  onUserMove: (() => void) | null = null

  constructor(
    container: HTMLElement,
    look: MapLookOptions,
    center: LatLon,
    zoom: number,
    private onStatus: (status: MapStatus) => void,
  ) {
    this.look = look
    container.classList.toggle('is-globe', look.globe)
    // El mapa aparece con un fundido cuando ya tiene teselas, no como un
    // lienzo gris que se va rellenando a trozos.
    container.style.opacity = '0'
    this.map = new MapLibreMap({
      container,
      style: buildStyle(look),
      center: ll(center),
      zoom,
      attributionControl: { compact: true },
      // Estudio, no navegación: sin girar ni inclinar con dos dedos.
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      fadeDuration: 150,
      maxPitch: 65,
    })
    this.map.touchZoomRotate.disableRotation()
    // Para inspeccionar la cámara desde las pruebas del navegador.
    if (import.meta.env.DEV) (window as unknown as { __flightMap?: FlightMap }).__flightMap = this
    this.map.on('style.load', () => {
      this.addLayers()
      this.ready = true
    })
    this.map.on('sourcedata', (event) => {
      // MapLibre 6 incluye la tesela y su coordenada al cargarla. El subtipo
      // «content» se usa para cambios de fuente y puede faltar en ese evento.
      if (this.hasTiles || !event.coord || !event.tile?.hasData?.()) return
      if (event.source?.type !== 'vector' && event.source?.type !== 'raster') return
      this.hasTiles = true
      window.clearTimeout(this.loadTimeout)
      this.revealFrame = window.requestAnimationFrame(() => {
        container.style.opacity = '1'
        this.onStatus('listo')
      })
    })
    this.map.on('error', () => {
      // Una tesela puede fallar sin invalidar las demás. El plazo permite
      // que llegue el resto antes de mostrar el estado de conexión.
      if (!navigator.onLine && !this.hasTiles) this.onStatus('sin_cartografia')
    })
    this.map.on('webglcontextlost', () => {
      this.hasTiles = false
      window.cancelAnimationFrame(this.revealFrame)
      container.style.opacity = '0'
      this.onStatus('no_disponible')
    })
    this.map.on('webglcontextrestored', () => this.waitForTiles())
    this.waitForTiles()
    // La noche avanza ~0,25° por minuto: con repintarla cada minuto basta.
    this.nightTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') this.paintNight()
    }, 60000)
    document.addEventListener('visibilitychange', this.onVisible)
    for (const event of ['dragstart', 'wheel', 'touchstart'] as const) {
      this.map.on(event, (e: unknown) => {
        if ((e as { originalEvent?: Event }).originalEvent) this.onUserMove?.()
      })
    }
  }

  destroy(): void {
    window.cancelAnimationFrame(this.glideFrame)
    window.clearTimeout(this.loadTimeout)
    window.cancelAnimationFrame(this.revealFrame)
    window.clearInterval(this.nightTimer)
    document.removeEventListener('visibilitychange', this.onVisible)
    this.map.remove()
  }

  private waitForTiles(): void {
    window.clearTimeout(this.loadTimeout)
    this.onStatus(navigator.onLine ? 'cargando' : 'sin_cartografia')
    // Con red, una conexión móvil lenta puede tardar más de 5 s en traer las
    // primeras teselas: antes eso se anunciaba como «no disponible» con el
    // mapa a punto de llegar. Se espera más, y si llegan después igualmente
    // se muestran (el aviso de `sourcedata` no depende de este plazo).
    this.loadTimeout = window.setTimeout(
      () => {
        if (!this.hasTiles) this.onStatus('sin_cartografia')
      },
      navigator.onLine ? 15000 : 5000,
    )
  }

  resize(): void {
    this.map.resize()
  }

  setLook(look: MapLookOptions): void {
    if (sameLook(look, this.look)) return
    if (sameLook({ ...look, labels: this.look.labels }, this.look) && this.ready) {
      for (const id of MAP_LABEL_LAYERS) {
        this.map.setLayoutProperty(id, 'visibility', look.labels ? 'visible' : 'none')
      }
      this.look = look
      return
    }
    const flat = !look.globe && this.look.globe
    this.look = look
    this.ready = false
    this.hasTiles = false
    window.cancelAnimationFrame(this.revealFrame)
    this.waitForTiles()
    this.map.getContainer().classList.toggle('is-globe', look.globe)
    this.map.setStyle(buildStyle(look), { diff: false })
    // En plano no se inclina la cámara: se endereza si venía de la esfera.
    if (flat) this.map.jumpTo({ pitch: 0, bearing: 0 })
  }

  private addLayers() {
    const map = this.map
    const ink = inkFor(this.look)
    map.getContainer().dataset.look =
      this.look.tone === 'dark' ? 'dark' : 'light'

    if (this.look.globe) this.addNight()

    map.addSource('history', { type: 'geojson', data: this.historyData() })
    map.addSource('range', { type: 'geojson', data: this.rangeData() })
    map.addSource('route-done', { type: 'geojson', data: this.lineData(this.routeDone) })
    map.addSource('route-todo', { type: 'geojson', data: this.lineData(this.routeTodo) })

    map.addLayer({
      id: 'history',
      type: 'line',
      source: 'history',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.history, 'line-width': 1.6 },
    })
    map.addLayer({
      id: 'range-fill',
      type: 'fill',
      source: 'range',
      paint: { 'fill-color': ink.accent, 'fill-opacity': 0.09 },
    })
    map.addLayer({
      id: 'range-line',
      type: 'line',
      source: 'range',
      paint: { 'line-color': ink.accent, 'line-opacity': 0.55, 'line-width': 1.25 },
    })
    map.addLayer({
      id: 'route-todo',
      type: 'line',
      source: 'route-todo',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.muted, 'line-width': 2, 'line-dasharray': [1.2, 2.2] },
    })
    // La estela: un halo ancho y difuso bajo una línea nítida.
    map.addLayer({
      id: 'route-glow',
      type: 'line',
      source: 'route-done',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.route, 'line-width': 8, 'line-opacity': 0.14, 'line-blur': 4 },
    })
    map.addLayer({
      id: 'route-done',
      type: 'line',
      source: 'route-done',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.route, 'line-width': 2.5, 'line-opacity': 0.95 },
    })
  }

  /**
   * La sombra de la noche: una imagen del mundo entero, bajo los nombres de
   * lugares y la ruta. No pide nada a la red: funciona sin conexión.
   */
  private addNight() {
    const map = this.map
    map.addSource('night', {
      type: 'image',
      coordinates: [
        [-180, MERCATOR_MAX_LAT],
        [180, MERCATOR_MAX_LAT],
        [180, -MERCATOR_MAX_LAT],
        [-180, -MERCATOR_MAX_LAT],
      ],
    })
    map.addLayer(
      {
        id: 'night',
        type: 'raster',
        source: 'night',
        maxzoom: NIGHT_HIDE,
        paint: {
          'raster-opacity': ['interpolate', ['linear'], ['zoom'], NIGHT_FADE, 1, NIGHT_HIDE, 0],
          'raster-resampling': 'linear',
          'raster-fade-duration': 0,
        },
      },
      MAP_LABEL_LAYERS[0],
    )
    this.paintNight()
  }

  private paintNight() {
    if (!this.look.globe) return
    const source = this.map.getSource('night') as ImageSource | undefined
    if (!source?.updateImage) return
    const pixels = (this.nightPixels ??= new ImageData(NIGHT_SIZE, NIGHT_SIZE))
    paintNight(pixels.data, NIGHT_SIZE, NIGHT_SIZE, new Date(), nightInkFor(this.look))
    source.updateImage({ image: pixels })
  }

  private history: [number, number][][] = []

  private historyData(): FeatureCollection {
    return {
      type: 'FeatureCollection',
      features: this.history.map((coordinates) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates },
      })),
    }
  }

  /** Todas las rutas voladas, finas, para el diario y el pasaporte. */
  setHistory(routes: { from: LatLon; to: LatLon }[]): void {
    if (routes.length === 0 && this.history.length === 0) return
    this.history = routes.map((r) => arc(r.from, r.to, 0, 1, 48))
    if (this.ready) this.source('history')?.setData(this.historyData())
  }

  /** Encuadra un conjunto de puntos (el pasaporte entero). */
  fitPoints(points: LatLon[], padding: Padding): void {
    if (points.length === 0) return
    if (points.length === 1) {
      this.showPlace(points[0], 5, padding)
      return
    }
    const camera = this.map.cameraForBounds(boundsOf(points.map(ll)), { padding, maxZoom: 6.5 })
    if (camera) this.move({ ...camera, pitch: 0, bearing: 0, duration: 1200 }, true)
  }

  private rangeData(): FeatureCollection {
    if (!this.range) return EMPTY
    return {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [this.range] } },
      ],
    }
  }

  private lineData(points: [number, number][]): FeatureCollection {
    if (points.length < 2) return EMPTY
    return {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points } },
      ],
    }
  }

  private source(id: string): GeoJSONSource | undefined {
    return this.map.getSource(id) as GeoJSONSource | undefined
  }

  // -------------------------------------------------------------------------
  // Contenido
  // -------------------------------------------------------------------------

  setOrigin(origin: Airport | null): void {
    if (!origin) {
      this.originMarker?.remove()
      this.originMarker = null
      return
    }
    if (!this.originMarker) {
      const el = document.createElement('div')
      el.className = 'fm-origin'
      el.innerHTML = '<span class="fm-origin-pulse"></span><span class="fm-origin-dot"></span>'
      this.originMarker = new Marker({ element: el }).setLngLat(ll(origin)).addTo(this.map)
    } else {
      this.originMarker.setLngLat(ll(origin))
    }
  }

  setRange(origin: LatLon | null, km: number): void {
    if (!origin && !this.range) return
    this.range = origin && km > 0 ? circle(origin, km) : null
    if (this.ready) this.source('range')?.setData(this.rangeData())
  }

  private onPinPick: ((iata: string) => void) | null = null

  /** Destinos posibles como cápsulas con el código del aeropuerto. */
  setPins(all: Destination[], selected: string | null, onPick: (iata: string) => void): void {
    this.onPinPick = onPick
    // Los 14 mejores (y el elegido): más cápsulas se pisan unas a otras.
    const list = all.filter((d, i) => i < 14 || d.airport.iata === selected)
    const keep = new Set(list.map((d) => d.airport.iata))
    for (const [iata, marker] of this.pins) {
      if (!keep.has(iata)) {
        marker.remove()
        this.pins.delete(iata)
      }
    }
    for (const d of list) {
      let marker = this.pins.get(d.airport.iata)
      if (!marker) {
        // MapLibre coloca el marcador con `transform` en este elemento: la
        // cápsula (que escala al elegirla) va dentro, en uno propio.
        const el = document.createElement('div')
        el.className = 'fm-pin-anchor'
        const pin = document.createElement('button')
        pin.type = 'button'
        pin.className = 'fm-pin'
        pin.innerHTML = `<span class="fm-pin-code">${d.airport.iata}</span><span class="fm-pin-city"></span>`
        el.appendChild(pin)
        pin.addEventListener('click', (event) => {
          event.stopPropagation()
          this.onPinPick?.(d.airport.iata)
        })
        marker = new Marker({ element: el }).setLngLat(ll(d.airport)).addTo(this.map)
        this.pins.set(d.airport.iata, marker)
      }
      const el = marker.getElement()
      const isSelected = d.airport.iata === selected
      const pin = el.querySelector('.fm-pin')
      pin?.classList.toggle('is-selected', isSelected)
      pin?.setAttribute('aria-pressed', String(isSelected))
      // Se actualiza siempre: el destino se conserva al cambiar la duración y
      // VoiceOver leía los minutos antiguos.
      pin?.setAttribute('aria-label', `${d.airport.city}, ${d.minutes} minutos`)
      el.style.zIndex = isSelected ? '3' : '1'
      const city = el.querySelector('.fm-pin-city')
      if (city) city.textContent = isSelected ? d.airport.city : ''
    }
  }

  clearPins(): void {
    for (const marker of this.pins.values()) marker.remove()
    this.pins.clear()
  }

  /**
   * La ruta: recorrida (línea continua) y por recorrer (discontinua). Con
   * `progress` = 0, toda discontinua.
   */
  setRoute(origin: LatLon | null, dest: Airport | null, progress = 0, label = true): void {
    const fraction = Math.floor(Math.min(1, Math.max(0, progress)) * 200) / 200
    const key = origin && dest ? `${origin.lon}:${origin.lat}:${dest.iata}:${fraction}:${label}` : ''
    if (key === this.routeKey) return
    this.routeKey = key
    if (!label) {
      this.destMarker?.remove()
      this.destMarker = null
    }
    if (!origin || !dest) {
      this.routeDone = []
      this.routeTodo = []
      this.destMarker?.remove()
      this.destMarker = null
    } else {
      const p = fraction
      this.routeDone = p > 0 ? arc(origin, dest, 0, p) : []
      this.routeTodo = p < 1 ? arc(origin, dest, p, 1) : []
      if (!label) {
        // Sin etiqueta: en la reserva ya la pone la cápsula del destino.
      } else if (!this.destMarker) {
        const el = document.createElement('div')
        el.className = 'fm-dest'
        el.textContent = dest.iata
        // Encima del punto, no sobre él: el avión aterriza justo ahí.
        this.destMarker = new Marker({ element: el, anchor: 'bottom', offset: [0, -10] })
          .setLngLat(ll(dest))
          .addTo(this.map)
      } else {
        this.destMarker.setLngLat(ll(dest))
        this.destMarker.getElement().textContent = dest.iata
      }
    }
    if (this.ready) {
      this.source('route-done')?.setData(this.lineData(this.routeDone))
      this.source('route-todo')?.setData(this.lineData(this.routeTodo))
    }
  }

  /** El avión en la fracción `progress` de la ruta, apuntando hacia donde va. */
  setPlane(origin: LatLon | null, dest: LatLon | null, progress: number): LatLon | null {
    if (!origin || !dest) {
      window.cancelAnimationFrame(this.glideFrame)
      this.planeMarker?.remove()
      this.planeMarker = null
      this.planeAt = null
      return null
    }
    const p = Math.min(1, Math.max(0, progress))
    const here = interpolate(origin, dest, p)
    const ahead = p < 0.999 ? interpolate(origin, dest, Math.min(1, p + 0.002)) : dest
    const heading = p < 0.999 ? bearing(here, ahead) : bearing(interpolate(origin, dest, 0.99), dest)
    if (!this.planeMarker) {
      const el = document.createElement('div')
      el.className = 'fm-plane'
      el.innerHTML = PLANE_SVG
      this.planeMarker = new Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' })
        .setLngLat(ll(here))
        .addTo(this.map)
      this.planeAt = here
    } else {
      this.glideTo(here)
    }
    this.planeMarker.setRotation(heading)
    return here
  }

  /**
   * Del sitio anterior al nuevo en un segundo, a velocidad constante: el reloj
   * avisa una vez por segundo y el avión no debe moverse a tirones. Un salto
   * grande (abrir la vista a mitad de vuelo, volver de segundo plano) es
   * directo.
   */
  private glideTo(target: LatLon) {
    const marker = this.planeMarker
    if (!marker) return
    window.cancelAnimationFrame(this.glideFrame)
    const from = this.planeAt ?? target
    this.planeAt = target
    const jump = Math.abs(from.lat - target.lat) + Math.abs(from.lon - target.lon)
    if (reduced() || document.hidden || jump > 0.6 || jump === 0) {
      marker.setLngLat(ll(target))
      return
    }
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 1000)
      marker.setLngLat([from.lon + (target.lon - from.lon) * t, from.lat + (target.lat - from.lat) * t])
      if (t < 1) this.glideFrame = window.requestAnimationFrame(step)
    }
    this.glideFrame = window.requestAnimationFrame(step)
  }

  // -------------------------------------------------------------------------
  // Cámara
  // -------------------------------------------------------------------------

  get globe(): boolean {
    return this.look.globe
  }

  /** La cámara está inclinada (en vuelo sobre la esfera). */
  get tilted(): boolean {
    return this.map.getPitch() > 5
  }

  private move(options: EaseToOptions | FlyToOptions, fly = false) {
    if (reduced()) {
      this.map.jumpTo(options as Parameters<MapLibreMap['jumpTo']>[0])
      return
    }
    if (fly) this.map.flyTo({ ...options, essential: true })
    else this.map.easeTo({ ...options, essential: true })
  }

  /** Fuera del vuelo, la cámara mira de frente y con el norte arriba. */
  private static readonly LEVEL = { pitch: 0, bearing: 0 }

  /**
   * Centrar un punto dentro del hueco libre. Con `offset` y no con `padding`:
   * el padding se queda guardado en el mapa y luego se sumaba al de los
   * encuadres siguientes (la reserva salía el doble de alejada).
   */
  showPlace(place: LatLon, zoom = 5.4, padding?: Padding): void {
    const offset: [number, number] = padding
      ? [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2]
      : [0, 0]
    this.move({ center: ll(place), zoom, offset, duration: 1600, ...FlightMap.LEVEL }, true)
  }

  fitRange(origin: LatLon, km: number, padding: Padding, duration = 700): void {
    const ring = circle(origin, Math.max(km, 120), 48)
    const camera = this.map.cameraForBounds(boundsOf(ring), { padding, maxZoom: 7.5 })
    if (!camera) return
    this.move({ ...camera, ...FlightMap.LEVEL, duration, easing: (t: number) => 1 - Math.pow(1 - t, 3) })
  }

  fitRoute(origin: LatLon, dest: LatLon, padding: Padding, duration = 1400): void {
    const camera = this.map.cameraForBounds(boundsOf(arc(origin, dest, 0, 1, 32)), {
      padding,
      maxZoom: 8,
    })
    if (!camera) return
    this.move({ ...camera, ...FlightMap.LEVEL, duration }, duration > 1000)
  }

  /**
   * Seguir al avión (sin animar si ya está cerca: evita encadenar curvas).
   * Sobre la esfera la cámara va inclinada y orientada con la ruta, como
   * siguiendo al avión desde detrás; en plano, cenital y con el norte arriba.
   */
  follow(place: LatLon, heading = 0, zoom?: number, duration = 2400): void {
    // Mientras dura la subida del despegue, seguir al avión la cortaría.
    if (Date.now() < this.climbUntil) return
    // Con un reencuadre en marcha, no se encadena otro.
    if (this.map.isMoving()) return
    // En crucero el avión avanza menos de un píxel por segundo: mover la
    // cámara cada segundo obligaba a redibujar el mapa entero sin parar
    // (medido en Chromium: +50 % de hilo principal frente a no seguir). Solo
    // se reencuadra cuando se ha separado del centro o ha girado.
    if (zoom === undefined) {
      const drift = this.map.project(ll(place)).dist(this.map.project(this.map.getCenter()))
      const turn = Math.abs(((heading - this.map.getBearing() + 540) % 360) - 180)
      if (drift < FOLLOW_SLACK_PX && (!this.look.globe || turn < 4)) return
    }
    const tilt = this.look.globe ? { pitch: FLIGHT_PITCH, bearing: heading } : FlightMap.LEVEL
    this.move({
      center: ll(place),
      zoom: zoom ?? this.map.getZoom(),
      ...tilt,
      duration,
      easing: (t: number) => t * t * (3 - 2 * t),
    })
  }

  /** «Seguir al avión» tras mirar otra cosa: vuelve con un vuelo de cámara. */
  rejoin(place: LatLon, heading: number, zoom: number, padding: Padding): void {
    if (!this.look.globe) {
      this.showPlace(place, zoom, padding)
      return
    }
    this.move(
      { center: ll(place), zoom, pitch: FLIGHT_PITCH, bearing: heading, duration: 1800 },
      true,
    )
  }

  /**
   * Despegue: la cámara empieza pegada al avión, baja y mirando hacia
   * delante, y sube mientras se aleja. Sobre la esfera, además, se va
   * levantando el horizonte hasta ver la curvatura.
   */
  takeoff(place: LatLon, finalZoom: number, heading = 0): void {
    const globe = this.look.globe
    const end = globe
      ? { center: ll(place), zoom: finalZoom, pitch: FLIGHT_PITCH, bearing: heading }
      : { center: ll(place), zoom: finalZoom, ...FlightMap.LEVEL }
    if (reduced()) {
      this.map.jumpTo(end)
      return
    }
    this.climbUntil = Date.now() + 7600
    this.map.jumpTo({
      center: ll(place),
      zoom: Math.min(globe ? 12 : 11, finalZoom + (globe ? 5.2 : 4.5)),
      ...(globe ? { pitch: LOW_PITCH + 4, bearing: heading - 18 } : FlightMap.LEVEL),
    })
    this.map.easeTo({
      ...end,
      duration: 7400,
      easing: (t: number) => 1 - Math.pow(1 - t, 2.4),
      essential: true,
    })
  }

  /**
   * Aterrizaje: la cámara baja sobre el destino. Sobre la esfera, inclinada
   * y girando un poco alrededor del aeropuerto mientras se acerca.
   */
  landing(dest: LatLon, heading: number, padding: Padding): void {
    if (!this.look.globe) {
      this.showPlace(dest, 7, padding)
      return
    }
    const offset: [number, number] = [
      (padding.left - padding.right) / 2,
      (padding.top - padding.bottom) / 2,
    ]
    this.climbUntil = 0
    this.move(
      { center: ll(dest), zoom: 9.2, pitch: LOW_PITCH, bearing: heading + 25, offset, duration: 3600 },
      true,
    )
  }

  /** Zoom que deja ver la ruta entera, para «Ver ruta». */
  routeZoom(origin: LatLon, dest: LatLon, padding: Padding): number {
    const camera = this.map.cameraForBounds(boundsOf(arc(origin, dest, 0, 1, 32)), { padding })
    return camera?.zoom ?? 5
  }
}
