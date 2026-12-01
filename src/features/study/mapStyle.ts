/**
 * Estilos de mapa del modo estudio, hechos a mano.
 *
 * Los estilos de serie (Positron, Dark) traen carreteras, vías de tren,
 * rótulos de calles y pueblos: para estudiar es ruido. Estos usan las mismas
 * teselas de OpenFreeMap pero dibujan solo lo que importa —tierra, agua,
 * bosques, fronteras y, si se quiere, los nombres de países y grandes
 * ciudades—, con colores pensados para que las hojas de cristal se separen
 * bien del mapa.
 *
 * - Minimalista: vectorial, claro u oscuro.
 * - Relieve: el sombreado de Natural Earth (montañas y mares con volumen).
 *
 * Los dos se pueden ver como esfera (proyección «globe» de MapLibre) o
 * planos. En la esfera, el cielo lleva atmósfera y el espacio de alrededor
 * es noche estrellada (lo pinta el CSS del contenedor: `.study-map.is-globe`).
 */

import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'

export const MAP_KINDS = ['minimal', 'relieve'] as const
export type MapKind = (typeof MAP_KINDS)[number]
export type MapTone = 'light' | 'dark'
export const MAP_LABEL_LAYERS = ['mar', 'ciudad', 'pais'] as const

export interface MapLookOptions {
  kind: MapKind
  tone: MapTone
  labels: boolean
  /** Esfera (3D) en vez de plano. */
  globe: boolean
}

const NAME: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:es'],
  ['get', 'name:latin'],
  ['get', 'name'],
]

interface Palette {
  land: string
  water: string
  wood: string
  ice: string
  border: string
  label: string
  labelStrong: string
  halo: string
  /** Halo translúcido de los países: legible de día y discreto de noche. */
  haloSoft: string
  waterLabel: string
}

const PALETTE: Record<MapTone, Palette> = {
  // Planeta, no plano gris: océano azul con cuerpo y tierra clara y cálida,
  // para que los continentes se lean como forma (dic. 2026).
  light: {
    land: '#ece6d8',
    water: '#5487c6',
    wood: '#dde2cc',
    ice: '#f7f8fa',
    border: '#b4aa94',
    label: '#6b6862',
    labelStrong: '#3d3b37',
    halo: 'rgba(236, 230, 216, 0.9)',
    haloSoft: 'rgba(236, 230, 216, 0.5)',
    waterLabel: '#d4e4f6',
  },
  // Noche azul: mar azul profundo y tierra azul pizarra con costas marcadas
  // (antes, negro sobre negro: no se leía la forma de los continentes).
  dark: {
    land: '#2f4263',
    water: '#08172e',
    wood: '#2f4658',
    ice: '#3a4558',
    border: '#5a77a3',
    label: '#a7b3c6',
    labelStrong: '#dbe3ef',
    halo: 'rgba(47, 66, 99, 0.92)',
    haloSoft: 'rgba(47, 66, 99, 0.55)',
    waterLabel: '#6f93bd',
  },
}

/** Mar del relieve: azul más vivo, que case con los verdes y ocres. */
const RELIEF_WATER: Record<MapTone, string> = { light: '#9ccbea', dark: '#0e2236' }

const ATTRIBUTION_OSM =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'

/** Descriptor (TileJSON) de las teselas vectoriales de OpenFreeMap. */
export const VECTOR_TILEJSON = 'https://tiles.openfreemap.org/planet'

export function buildStyle({ kind, tone, labels, globe }: MapLookOptions): StyleSpecification {
  const p = PALETTE[tone]

  const sources: StyleSpecification['sources'] = {
    omt: {
      type: 'vector',
      url: VECTOR_TILEJSON,
      attribution: ATTRIBUTION_OSM,
    },
  }
  if (kind === 'relieve') {
    sources.relieve = {
      type: 'raster',
      tiles: ['https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 6,
      attribution: 'Natural Earth',
    }
  }

  const layers: StyleSpecification['layers'] = [
    { id: 'land', type: 'background', paint: { 'background-color': p.land } },
  ]

  if (kind === 'minimal') {
    layers.push(
      {
        id: 'wood',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]],
        paint: {
          'fill-color': p.wood,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.35, 8, 0.6],
        },
      },
      {
        id: 'ice',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'ice'],
        paint: { 'fill-color': p.ice, 'fill-opacity': 0.8 },
      },
    )
  }

  if (kind === 'relieve') {
    layers.push({
      id: 'relieve',
      type: 'raster',
      source: 'relieve',
      // Natural Earth II ya trae los colores de la vegetación (verdes,
      // ocres del desierto, nieve): se realzan en vez de apagarlos.
      paint:
        tone === 'dark'
          ? { 'raster-brightness-max': 0.55, 'raster-saturation': -0.1, 'raster-contrast': 0.18 }
          : { 'raster-saturation': 0.18, 'raster-contrast': 0.08 },
    })
  }

  {
    layers.push({
      id: 'water',
      type: 'fill',
      source: 'omt',
      'source-layer': 'water',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: {
        // Las teselas de relieve traen el mar en blanco: el agua vectorial lo
        // pinta de azul a cualquier zoom (antes el mar quedaba gris).
        'fill-color': kind === 'relieve' ? RELIEF_WATER[tone] : p.water,
        'fill-antialias': true,
      },
    })
  }

  layers.push({
    id: 'border',
    type: 'line',
    source: 'omt',
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': p.border,
      'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.5, 6, 1, 10, 1.6],
      'line-opacity': kind === 'relieve' ? 0.6 : 0.9,
    },
  })

  {
    const text = p.label
    const strong = p.labelStrong
    const halo = p.halo
    const visibility = labels ? 'visible' : 'none'
    layers.push(
      {
        id: 'mar',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'water_name',
        // Con el planeta entero a la vista, los nombres de mares ensuciaban:
        // aparecen al acercarse.
        minzoom: 3.5,
        filter: ['==', ['geometry-type'], 'Point'],
        layout: {
          visibility,
          'text-field': NAME,
          'text-font': ['Noto Sans Italic'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 6, 13],
          'text-letter-spacing': 0.12,
          'text-max-width': 6,
        },
        paint: {
          'text-color': p.waterLabel,
          'text-halo-color': 'rgba(0,0,0,0)',
          'text-halo-width': 1,
        },
      },
      {
        id: 'ciudad',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        minzoom: 3,
        // Solo capitales y ciudades grandes; pueblos, a partir de cerca.
        filter: [
          'any',
          ['all', ['==', ['get', 'class'], 'city'], ['<=', ['get', 'rank'], 6]],
          ['all', ['==', ['get', 'class'], 'town'], ['>=', ['zoom'], 8]],
        ],
        layout: {
          visibility,
          'text-field': NAME,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10, 6, 12, 10, 15],
          'text-max-width': 8,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'pais',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        maxzoom: 8,
        // Con el planeta entero a la vista (zoom < 3,5) salían ~45 países en
        // mayúsculas: solo los de rango 1 (~20); el resto, al acercarse.
        filter: [
          'all',
          ['==', ['get', 'class'], 'country'],
          ['any', ['>=', ['zoom'], 3.5], ['<=', ['get', 'rank'], 1]],
        ],
        layout: {
          visibility,
          'text-field': NAME,
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 5, 14],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.14,
          'text-max-width': 7,
        },
        paint: {
          'text-color': strong,
          'text-opacity': 0.75,
          // Halo a medias: sobre la noche, el halo opaco parecía una pegatina.
          'text-halo-color': p.haloSoft,
          'text-halo-width': 1.2,
        },
      },
    )
  }

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources,
    layers,
    ...(globe
      ? {
          projection: { type: 'globe' },
          sky: SKY[tone],
        }
      : {}),
  }
}

/**
 * Cielo de la esfera. Desde lejos solo se ve la atmósfera (el halo que la
 * rodea); al inclinar la cámara en vuelo, el horizonte y el cielo de arriba.
 * La atmósfera se apaga al acercarse: a ras de suelo sería una neblina.
 */
/** El fondo del espacio alrededor de la esfera (ver `.is-globe` en study.css). */
export const SPACE_COLOR = '#03050c'

const SKY: Record<MapTone, NonNullable<StyleSpecification['sky']>> = {
  light: {
    // Atmósfera fina y azul en el limbo (el halo blanquecino parecía sucio).
    'sky-color': '#6fa6e6',
    'horizon-color': '#9cc6f2',
    'fog-color': '#b9d5f2',
    'sky-horizon-blend': 0.6,
    'horizon-fog-blend': 0.4,
    'fog-ground-blend': 0.85,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 9, 0.35],
  },
  dark: {
    'sky-color': '#081631',
    'horizon-color': '#2f68c4',
    'fog-color': '#10264a',
    'sky-horizon-blend': 0.55,
    'horizon-fog-blend': 0.35,
    'fog-ground-blend': 0.85,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 9, 0.35],
  },
}

/**
 * Color con el que el sistema debe fundir la barra de estado sobre el mapa.
 * iPadOS/iOS tiñen el borde superior de las apps web con el «theme-color»;
 * con el gris claro de la interfaz salía una mancha blanca sobre el mapa.
 */
export function mapEdgeColor(
  { tone, globe }: Pick<MapLookOptions, 'tone' | 'globe'>,
  /**
   * Qué hay en el borde de arriba: el suelo, el cielo (cámara inclinada en
   * vuelo) o el espacio (la esfera entera, desde lejos).
   */
  edge: 'suelo' | 'cielo' | 'espacio' = 'suelo',
): string {
  if (globe && edge === 'espacio') return SPACE_COLOR
  if (globe && edge === 'cielo') return SKY[tone]['sky-color'] as string
  return PALETTE[tone].land
}
