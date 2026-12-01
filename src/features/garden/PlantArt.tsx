import { useId, type CSSProperties, type ReactNode } from 'react'

import { PLANT_DROPS, type SpeciesId } from '@/domain/garden'

/**
 * Una planta en su maceta, dibujada en SVG a partir de las gotas que ha
 * recibido. Se busca que parezca de verdad: pétalos con degradado desde la
 * base, hojas con nervios, tallos con volumen y la semilla de girasol en
 * espiral áurea.
 *
 * Cada parte (tallo, hojas, flor) aparece y crece por su cuenta con una
 * transición CSS de escala: crece suave y sin coste (solo `transform`).
 * Con «Reducir movimiento», las transiciones y el balanceo se quitan en CSS.
 */

/** Color de la flor sin asignatura, por especie. */
export const SPECIES_COLOR: Record<SpeciesId, string> = {
  margarita: '#ff7aa2',
  tulipan: '#ff4d4f',
  lavanda: '#9b7cf0',
  cactus: '#ff8fb1',
  girasol: '#ffc21a',
  monstera: '#f3ecd2',
  bonsai: '#ffb3c8',
  cerezo: '#ffb7cf',
}

function ramp(g: number, a: number, b: number): number {
  return Math.min(1, Math.max(0, (g - a) / (b - a)))
}

function ease(t: number): number {
  return 1 - (1 - t) ** 3
}

/** Números «aleatorios» fijos: el mismo dibujo cada vez. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Escala alrededor de un punto (en unidades del dibujo). */
function Grow({ s, x, y, children }: { s: number; x: number; y: number; children: ReactNode }) {
  const style: CSSProperties = { transform: `scale(${ease(s)})`, transformOrigin: `${x}px ${y}px` }
  return (
    <g className="plant-part" style={style} opacity={s <= 0 ? 0 : 1}>
      {children}
    </g>
  )
}

interface Ink {
  uid: string
  color: string
}

const url = (ink: Ink, id: string) => `url(#${ink.uid}-${id})`

/**
 * Hoja desde (0,0) hacia arriba, girada `a` grados: borde asimétrico, punta
 * que se curva, nervio central y nervios laterales.
 */
function Leaf({
  x,
  y,
  a,
  len,
  w,
  s = 1,
  ink,
  tone = 'leaf',
  curl = 0,
  veins = true,
}: {
  x: number
  y: number
  a: number
  len: number
  w: number
  s?: number
  ink: Ink
  tone?: 'leaf' | 'leafD' | 'glauca' | 'gris'
  curl?: number
  veins?: boolean
}) {
  const tip = curl
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <Grow s={s} x={0} y={0}>
        <path
          d={`M0 0 C${w} ${-len * 0.18} ${w * 1.08} ${-len * 0.66} ${tip} ${-len} C${-w * 0.86} ${-len * 0.62} ${-w * 0.95} ${-len * 0.16} 0 0Z`}
          fill={url(ink, tone)}
        />
        {/* La mitad de sombra: da el pliegue del nervio. */}
        <path
          d={`M0 0 C${-w * 0.95} ${-len * 0.16} ${-w * 0.86} ${-len * 0.62} ${tip} ${-len} Q${tip * 0.3} ${-len * 0.5} 0 0Z`}
          fill="#0b3d17"
          opacity={0.16}
        />
        {veins && (
          <g stroke="#e9ffe0" strokeLinecap="round" fill="none">
            <path d={`M0 -0.5 Q${tip * 0.3} ${-len * 0.5} ${tip * 0.96} ${-len * 0.95}`} strokeOpacity={0.45} strokeWidth={0.6} />
            {[0.28, 0.48, 0.68].map((k) => (
              <g key={k} strokeOpacity={0.22} strokeWidth={0.45}>
                <path d={`M${tip * 0.3 * k} ${-len * k} q${w * 0.45} ${-len * 0.06} ${w * 0.7} ${-len * 0.13}`} />
                <path d={`M${tip * 0.3 * k} ${-len * k} q${-w * 0.45} ${-len * 0.06} ${-w * 0.7} ${-len * 0.13}`} />
              </g>
            ))}
          </g>
        )}
      </Grow>
    </g>
  )
}

/** Pétalo desde (0,0) hacia arriba. `round`: punta redonda; si no, apuntada. */
function petalPath(len: number, w: number, round: boolean): string {
  return round
    ? `M0 0 C${w} ${-len * 0.22} ${w * 1.05} ${-len * 0.92} 0 ${-len} C${-w * 1.05} ${-len * 0.92} ${-w} ${-len * 0.22} 0 0Z`
    : `M0 0 C${w} ${-len * 0.25} ${w * 0.7} ${-len * 0.75} 0 ${-len} C${-w * 0.7} ${-len * 0.75} ${-w} ${-len * 0.25} 0 0Z`
}

/** Corona de pétalos alrededor de un centro. */
function Ring({
  cx,
  cy,
  n,
  len,
  w,
  off = 0,
  fill,
  rotate = 0,
  round = true,
  crease = true,
  tilt = 1,
}: {
  cx: number
  cy: number
  n: number
  len: number
  w: number
  off?: number
  fill: string
  rotate?: number
  round?: boolean
  crease?: boolean
  /** <1 aplasta la corona: la flor se ve un poco de lado. */
  tilt?: number
}) {
  const d = petalPath(len, w, round)
  return (
    <g transform={`translate(${cx} ${cy}) scale(1 ${tilt})`}>
      {Array.from({ length: n }, (_, i) => (
        // Cada pétalo, un pelo girado y de largo distinto (±4°, ±6 %): la
        // simetría perfecta delata el dibujo.
        <g
          key={i}
          transform={`rotate(${(360 / n) * i + rotate + (((i * 37) % 9) - 4)}) translate(0 ${-off}) scale(${1 + (((i * 53) % 7) - 3) * 0.02})`}
        >
          <path d={d} fill={fill} />
          {crease && <path d={`M0 -1 L0 ${-len * 0.8}`} stroke="#fff" strokeOpacity={0.35} strokeWidth={0.35} strokeLinecap="round" />}
        </g>
      ))}
    </g>
  )
}

/** Flor pequeña de cinco pétalos (cerezo, bonsái). */
function Blossom({ x, y, r, ink, rot = 0 }: { x: number; y: number; r: number; ink: Ink; rot?: number }) {
  const d = `M0 0 C${r * 0.55} ${-r * 0.2} ${r * 0.62} ${-r * 0.9} ${r * 0.18} ${-r} L0 ${-r * 0.86} L${-r * 0.18} ${-r} C${-r * 0.62} ${-r * 0.9} ${-r * 0.55} ${-r * 0.2} 0 0Z`
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} d={d} transform={`rotate(${a})`} fill={url(ink, 'pet2')} />
      ))}
      <circle r={r * 0.22} fill="#ffe08a" />
      <circle r={r * 0.36} fill="none" stroke="#c2185b" strokeOpacity={0.35} strokeWidth={r * 0.08} strokeDasharray={`${r * 0.08} ${r * 0.18}`} />
    </g>
  )
}

/** Tallo con volumen. */
function Stem({ d, width, ink }: { d: string; width: number; ink: Ink }) {
  return (
    <>
      <path d={d} stroke="#2a6f35" strokeWidth={width} fill="none" strokeLinecap="round" />
      <path d={d} stroke={url(ink, 'stem')} strokeWidth={width * 0.62} fill="none" strokeLinecap="round" transform="translate(-0.25 0)" />
    </>
  )
}

/** Capullo verde con sépalos, antes de abrir. */
function Bud({ x, y, h, ink }: { x: number; y: number; h: number; ink: Ink }) {
  return (
    <g>
      <path d={`M${x} ${y} C${x + h * 0.42} ${y - h * 0.3} ${x + h * 0.32} ${y - h * 0.85} ${x} ${y - h} C${x - h * 0.32} ${y - h * 0.85} ${x - h * 0.42} ${y - h * 0.3} ${x} ${y}Z`} fill={url(ink, 'pet')} />
      <path d={`M${x} ${y} C${x + h * 0.5} ${y - h * 0.2} ${x + h * 0.35} ${y - h * 0.6} ${x + h * 0.1} ${y - h * 0.7} C${x + h * 0.1} ${y - h * 0.4} ${x} ${y - h * 0.2} ${x} ${y}Z`} fill={url(ink, 'leafD')} />
      <path d={`M${x} ${y} C${x - h * 0.5} ${y - h * 0.2} ${x - h * 0.35} ${y - h * 0.6} ${x - h * 0.1} ${y - h * 0.7} C${x - h * 0.1} ${y - h * 0.4} ${x} ${y - h * 0.2} ${x} ${y}Z`} fill={url(ink, 'leaf')} />
    </g>
  )
}

// ---------------------------------------------------------------------------
// Especies
// ---------------------------------------------------------------------------

function Margarita({ g, ink }: { g: number; ink: Ink }) {
  const open = ramp(g, 0.8, 1)
  return (
    <>
      <Leaf x={50} y={94} a={-72} len={21} w={6} ink={ink} tone="leafD" curl={-2} s={ramp(g, 0.1, 0.3)} />
      <Leaf x={50} y={94} a={70} len={20} w={6} ink={ink} tone="leafD" curl={2} s={ramp(g, 0.14, 0.34)} />
      <Grow s={ramp(g, 0.18, 0.62)} x={50} y={95}>
        <Stem d="M50 95 C48.5 78 52 60 50 36" width={2.6} ink={ink} />
      </Grow>
      <Leaf x={50} y={80} a={-46} len={19} w={6.5} ink={ink} curl={-1.5} s={ramp(g, 0.3, 0.55)} />
      <Leaf x={50.6} y={66} a={44} len={16} w={5.5} ink={ink} curl={1.5} s={ramp(g, 0.45, 0.7)} />
      <Grow s={ramp(g, 0.6, 0.8) * (1 - open)} x={50} y={38}>
        <Bud x={50} y={38} h={11} ink={ink} />
      </Grow>
      <Grow s={open} x={50} y={33}>
        <Ring cx={50} cy={33} n={18} len={14} w={2.6} off={4} fill={url(ink, 'pet')} rotate={10} tilt={0.92} />
        <Ring cx={50} cy={33} n={14} len={11.5} w={2.9} off={4} fill={url(ink, 'pet2')} tilt={0.92} />
        <circle cx={50} cy={33} r={6} fill={url(ink, 'disco')} />
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2
          return <circle key={i} cx={50 + Math.cos(a) * 4.6} cy={33 + Math.sin(a) * 4.4} r={0.75} fill="#ffd23f" />
        })}
        <circle cx={48.6} cy={31.6} r={1.5} fill="#fff" opacity={0.25} />
      </Grow>
    </>
  )
}

function Tulipan({ g, ink }: { g: number; ink: Ink }) {
  const open = ramp(g, 0.62, 1)
  return (
    <>
      <Grow s={ramp(g, 0.28, 0.66)} x={50} y={95}>
        <Stem d="M50 95 C51 80 49 62 50 44" width={2.8} ink={ink} />
      </Grow>
      <Leaf x={50} y={95} a={-17} len={50} w={8.5} ink={ink} tone="glauca" curl={-6} s={ramp(g, 0.1, 0.4)} />
      <Leaf x={50} y={95} a={21} len={42} w={8} ink={ink} tone="glauca" curl={5} s={ramp(g, 0.16, 0.46)} />
      <Grow s={open} x={50} y={46}>
        {/* Pétalos de atrás, más oscuros. */}
        <path d="M50 14 C58 17 62 28 60 40 C57 46 43 46 40 40 C38 28 42 17 50 14Z" fill={url(ink, 'pet')} />
        <path d="M50 14 C58 17 62 28 60 40 C57 46 43 46 40 40 C38 28 42 17 50 14Z" fill="#000" opacity={0.18} />
        <path d="M50 47 C40 47 33.5 39 34.5 27 C35 21 38 16.5 41.5 15 C44 25 47 35 50 47Z" fill={url(ink, 'pet')} />
        <path d="M50 47 C60 47 66.5 39 65.5 27 C65 21 62 16.5 58.5 15 C56 25 53 35 50 47Z" fill={url(ink, 'pet')} />
        <path d="M50 47 C60 47 66.5 39 65.5 27 C65 21 62 16.5 58.5 15 C56 25 53 35 50 47Z" fill="#000" opacity={0.1} />
        {/* Pétalo de delante. */}
        <path d="M50 48 C42.5 47 39.5 38.5 40.5 28.5 C41.5 21.5 45.5 16.5 50 14.5 C54.5 16.5 58.5 21.5 59.5 28.5 C60.5 38.5 57.5 47 50 48Z" fill={url(ink, 'pet2')} />
        <g stroke="#fff" strokeLinecap="round" fill="none">
          <path d="M50 46 C49 36 49 26 50 17" strokeOpacity={0.35} strokeWidth={0.6} />
          <path d="M46 44 C44 35 44 27 46 20" strokeOpacity={0.2} strokeWidth={0.5} />
          <path d="M54 44 C56 35 56 27 54 20" strokeOpacity={0.2} strokeWidth={0.5} />
        </g>
        <path d="M44 24 C45 20 47 18 49 17 C47 22 46 28 46 34 C44.5 31 44 27 44 24Z" fill="#fff" opacity={0.28} />
      </Grow>
      <Grow s={ramp(g, 0.5, 0.64) * (1 - open)} x={50} y={46}>
        <Bud x={50} y={46} h={14} ink={ink} />
      </Grow>
    </>
  )
}

function Lavanda({ g, ink }: { g: number; ink: Ink }) {
  const stems = [
    { d: 'M50 95 C47 76 42 56 37 34', top: [37, 34], a: -14, t: 0.5 },
    { d: 'M50 95 C49 74 46 50 44 24', top: [44, 24], a: -6, t: 0.56 },
    { d: 'M50 95 C51 72 52 46 53 20', top: [53, 20], a: 2, t: 0.6 },
    { d: 'M50 95 C52 74 57 52 61 28', top: [61, 28], a: 10, t: 0.66 },
    { d: 'M50 95 C53 78 59 60 66 40', top: [66, 40], a: 18, t: 0.72 },
  ] as const
  return (
    <>
      {[-58, -40, -24, -10, 8, 22, 38, 56].map((a, i) => (
        <Leaf key={a} x={50} y={95} a={a} len={24 - Math.abs(a) / 5} w={2.4} ink={ink} tone="gris" curl={a / 12} veins={false} s={ramp(g, 0.08 + i * 0.025, 0.3 + i * 0.025)} />
      ))}
      <Grow s={ramp(g, 0.25, 0.6)} x={50} y={95}>
        {stems.map((s) => (
          <path key={s.d} d={s.d} stroke="#6f8f72" strokeWidth={1.3} fill="none" strokeLinecap="round" />
        ))}
      </Grow>
      {stems.map((s, k) => (
        <g key={s.d} transform={`translate(${s.top[0]} ${s.top[1]}) rotate(${s.a})`}>
          <Grow s={ramp(g, s.t, s.t + 0.28)} x={0} y={20}>
            {Array.from({ length: 9 }, (_, i) => {
              const y = i * 2.3
              const r = 1.5 + (i / 9) * 0.6
              return (
                <g key={i}>
                  <ellipse cx={-1.4} cy={y} rx={r} ry={r * 1.25} fill={url(ink, (i + k) % 2 ? 'pet' : 'pet2')} />
                  <ellipse cx={1.4} cy={y + 0.9} rx={r} ry={r * 1.25} fill={url(ink, (i + k) % 2 ? 'pet2' : 'pet')} />
                  <circle cx={0} cy={y + 0.4} r={0.55} fill="#4a2f73" opacity={0.55} />
                </g>
              )
            })}
            <ellipse cx={0} cy={-1.6} rx={1.1} ry={1.5} fill={url(ink, 'pet2')} />
          </Grow>
        </g>
      ))}
    </>
  )
}

function Cactus({ g, ink }: { g: number; ink: Ink }) {
  const areoles: [number, number][] = [
    [40.5, 52], [45, 46], [50, 43], [55, 46], [59.5, 52],
    [40, 64], [45, 60], [50, 58], [55, 60], [60, 64],
    [40, 76], [45, 73], [50, 72], [55, 73], [60, 76],
    [40.5, 88], [45, 86], [50, 85], [55, 86], [59.5, 88],
  ]
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.8)} x={50} y={97}>
        <path d="M38 97 L38 54 C38 42 62 42 62 54 L62 97Z" fill={url(ink, 'cactus')} />
        {[42.5, 46.5, 50, 53.5, 57.5].map((x, i) => (
          <path key={x} d={`M${x} ${47 + Math.abs(2 - i) * 1.2} C${x + (x - 50) * 0.1} 70 ${x + (x - 50) * 0.08} 85 ${x} 97`} stroke="#1f5e2c" strokeOpacity={0.35} strokeWidth={0.7} fill="none" />
        ))}
        <path d="M44 50 C43 62 43 80 44 96" stroke="#fff" strokeOpacity={0.22} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        {areoles.map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r={0.85} fill="#fff8e6" />
            <path d={`M${x} ${y} l-1.8 -1.2 M${x} ${y} l1.8 -1.2 M${x} ${y} l0 -2.2`} stroke="#f3e7c4" strokeWidth={0.3} strokeLinecap="round" />
          </g>
        ))}
      </Grow>
      <Grow s={ramp(g, 0.42, 0.72)} x={62} y={76}>
        <path d="M61 79 L66 79 C68 79 69 78 69 76 L69 62 C69 56.5 77 56.5 77 62 L77 76 C77 83 72 86 66 86 L61 86Z" fill={url(ink, 'cactus')} />
        <path d="M71 61 C70.5 66 70.5 72 71 77" stroke="#fff" strokeOpacity={0.22} strokeWidth={1.2} fill="none" strokeLinecap="round" />
        {[[73, 62], [73, 69], [73, 76], [66, 82.5]].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={0.75} fill="#fff8e6" />
        ))}
      </Grow>
      <Grow s={ramp(g, 0.82, 1)} x={50} y={44}>
        <Ring cx={50} cy={40} n={12} len={7.5} w={1.9} fill={url(ink, 'pet')} round={false} tilt={0.75} />
        <Ring cx={50} cy={40} n={9} len={5.5} w={1.8} fill={url(ink, 'pet2')} round={false} rotate={18} tilt={0.75} />
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={i} cx={50 + Math.cos(i * 0.8) * 1.3} cy={40 + Math.sin(i * 0.8) * 1} r={0.55} fill="#ffe26a" />
        ))}
      </Grow>
    </>
  )
}

function Girasol({ g, ink }: { g: number; ink: Ink }) {
  const open = ramp(g, 0.7, 1)
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.6)} x={50} y={95}>
        <Stem d="M50 95 C50 74 51.5 54 50 33" width={3.8} ink={ink} />
      </Grow>
      <Leaf x={50} y={84} a={-64} len={25} w={12} ink={ink} tone="leafD" curl={-3} s={ramp(g, 0.2, 0.45)} />
      <Leaf x={50.5} y={70} a={60} len={23} w={11} ink={ink} curl={3} s={ramp(g, 0.35, 0.6)} />
      <Leaf x={50.5} y={56} a={-52} len={16} w={8} ink={ink} curl={-2} s={ramp(g, 0.5, 0.72)} />
      <Grow s={ramp(g, 0.58, 0.72) * (1 - open)} x={50} y={34}>
        <circle cx={50} cy={30} r={6} fill={url(ink, 'leafD')} />
        <Ring cx={50} cy={30} n={12} len={5} w={1.6} off={4} fill={url(ink, 'leaf')} round={false} crease={false} />
      </Grow>
      <Grow s={open} x={50} y={30}>
        <Ring cx={50} cy={29} n={22} len={12.5} w={2.5} off={9} fill={url(ink, 'pet')} round={false} rotate={8} tilt={0.94} />
        <Ring cx={50} cy={29} n={22} len={11} w={2.6} off={9} fill={url(ink, 'pet2')} round={false} tilt={0.94} />
        <ellipse cx={50} cy={29} rx={10.5} ry={10} fill={url(ink, 'disco')} />
        {Array.from({ length: 110 }, (_, i) => {
          const r = 0.94 * Math.sqrt(i)
          const a = i * 2.39996
          return (
            <circle
              key={i}
              cx={50 + Math.cos(a) * r}
              cy={29 + Math.sin(a) * r * 0.95}
              r={0.42 + i / 600}
              fill={i > 88 ? '#c98d1c' : i % 3 ? '#2a1606' : '#5b3810'}
            />
          )
        })}
        <ellipse cx={47} cy={25.5} rx={3.2} ry={2} fill="#fff" opacity={0.08} />
      </Grow>
    </>
  )
}

function Monstera({ g, ink }: { g: number; ink: Ink }) {
  const leaves = [
    { x: 38, y: 60, a: -55, s: 0.92, t: 0.1, tone: 'leafD' as const },
    { x: 62, y: 52, a: 46, s: 1.02, t: 0.28, tone: 'leaf' as const },
    { x: 49, y: 40, a: -8, s: 1.12, t: 0.46, tone: 'leaf' as const },
    { x: 66, y: 76, a: 72, s: 0.72, t: 0.64, tone: 'leafD' as const },
    { x: 33, y: 80, a: -78, s: 0.66, t: 0.78, tone: 'leaf' as const },
  ]
  return (
    <>
      <defs>
        <mask id={`${ink.uid}-slits`} maskUnits="userSpaceOnUse" x={-30} y={-40} width={60} height={50}>
          <rect x={-30} y={-40} width={60} height={50} fill="#fff" />
          {[0.34, 0.56, 0.76].flatMap((k) => [
            <path key={`l${k}`} d={`M-20 ${-30 * k + 2.5} Q-15 ${-30 * k + 1} -10 ${-30 * k - 0.5}`} stroke="#000" strokeWidth={1.3} strokeLinecap="round" fill="none" />,
            <path key={`r${k}`} d={`M20 ${-30 * k + 2.5} Q15 ${-30 * k + 1} 10 ${-30 * k - 0.5}`} stroke="#000" strokeWidth={1.3} strokeLinecap="round" fill="none" />,
          ])}
          <ellipse cx={-6.5} cy={-12} rx={0.9} ry={1.6} fill="#000" />
          <ellipse cx={7} cy={-18} rx={0.85} ry={1.4} fill="#000" />
        </mask>
      </defs>
      {leaves.map((l) => (
        <Grow key={`p${l.x}`} s={ramp(g, l.t, l.t + 0.2)} x={50} y={95}>
          <path d={`M50 95 Q${(50 + l.x) / 2} ${(95 + l.y) / 2 + 8} ${l.x} ${l.y}`} stroke="#2f7a3c" strokeWidth={1.9} fill="none" strokeLinecap="round" />
          <path d={`M50 95 Q${(50 + l.x) / 2} ${(95 + l.y) / 2 + 8} ${l.x} ${l.y}`} stroke="#7cc98a" strokeOpacity={0.5} strokeWidth={0.6} fill="none" strokeLinecap="round" />
        </Grow>
      ))}
      {leaves.map((l) => (
        <g key={`h${l.x}`} transform={`translate(${l.x} ${l.y}) rotate(${l.a}) scale(${l.s})`}>
          <Grow s={ramp(g, l.t + 0.08, l.t + 0.3)} x={0} y={0}>
            <g mask={`url(#${ink.uid}-slits)`}>
              <path d="M0 0 C9 1 19 -6 19 -16 C19 -26 9 -31 0 -30 C-9 -31 -19 -26 -19 -16 C-19 -6 -9 1 0 0Z" fill={url(ink, l.tone)} />
              <path d="M0 0 C-9 1 -19 -6 -19 -16 C-19 -26 -9 -31 0 -30 Z" fill="#0b3d17" opacity={0.12} />
              <path d="M-10 -24 C-6 -27 -2 -28 2 -28 C-3 -25 -7 -21 -9 -17 Z" fill="#fff" opacity={0.18} />
            </g>
            <path d="M0 -1 L0 -28" stroke="#d9f7d0" strokeOpacity={0.45} strokeWidth={0.7} strokeLinecap="round" />
          </Grow>
        </g>
      ))}
    </>
  )
}

function Bonsai({ g, ink }: { g: number; ink: Ink }) {
  const pads = [
    { cx: 32, cy: 58, rx: 13, ry: 7, t: 0.3, seed: 1 },
    { cx: 67, cy: 47, rx: 14, ry: 7.5, t: 0.45, seed: 2 },
    { cx: 49, cy: 31, rx: 16, ry: 8.5, t: 0.6, seed: 3 },
  ]
  const bloom = ramp(g, 0.86, 1)
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.55)} x={50} y={96}>
        <path d="M44 97 C44 88 37 80 42 70 C46 62 55 60 53 50 C52.5 46 53 43 54.5 41 L57 42 C56 46 58 52 56 58 C53 66 47 70 49 78 C50.5 85 56 90 56 97Z" fill={url(ink, 'tronco')} />
        <path d="M45 69 C40 65 36 62 31 59" stroke="#6b4a33" strokeWidth={3.4} fill="none" strokeLinecap="round" />
        <path d="M54 56 C59 52 63 49 67 47" stroke="#6b4a33" strokeWidth={3} fill="none" strokeLinecap="round" />
        <g stroke="#3e2a1c" strokeOpacity={0.35} strokeWidth={0.5} fill="none" strokeLinecap="round">
          <path d="M47 95 C46 88 42 82 44 74" />
          <path d="M52 94 C52 88 49 82 50 76" />
          <path d="M51 64 C53 60 55 56 54.5 50" />
        </g>
        <path d="M46 92 C45 86 41 80 44 72" stroke="#fff" strokeOpacity={0.16} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      </Grow>
      {pads.map((p) => {
        const r = rng(p.seed * 97)
        const puffs = Array.from({ length: 11 }, () => ({
          x: p.cx + (r() - 0.5) * p.rx * 1.6,
          y: p.cy + (r() - 0.6) * p.ry * 1.2,
          rad: 2.6 + r() * 2.8,
        }))
        return (
          <Grow key={p.cx} s={ramp(g, p.t, p.t + 0.25)} x={p.cx} y={p.cy + p.ry}>
            <ellipse cx={p.cx} cy={p.cy + 1.5} rx={p.rx} ry={p.ry * 0.8} fill="#1f5a2b" />
            {puffs.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r={c.rad} fill={url(ink, i % 3 ? 'leaf' : 'leafD')} />
            ))}
            {puffs.slice(0, 4).map((c, i) => (
              <circle key={`h${i}`} cx={c.x - c.rad * 0.3} cy={c.y - c.rad * 0.35} r={c.rad * 0.35} fill="#fff" opacity={0.12} />
            ))}
          </Grow>
        )
      })}
      <Grow s={bloom} x={50} y={45}>
        {[
          [26, 55], [36, 56], [31, 51], [60, 44], [70, 45], [74, 49], [41, 28], [52, 25], [58, 31], [47, 35],
        ].map(([x, y], i) => (
          <Blossom key={i} x={x} y={y} r={1.8} ink={ink} rot={i * 23} />
        ))}
      </Grow>
    </>
  )
}

function Cerezo({ g, ink }: { g: number; ink: Ink }) {
  const clusters: [number, number, number][] = [
    [30, 44, 10],
    [70, 41, 10],
    [50, 26, 12],
    [38, 30, 9],
    [62, 28, 9],
    [50, 44, 8],
  ]
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.5)} x={50} y={96}>
        <path d="M46 97 C47 86 47.5 74 48 62 C48.5 58 51.5 58 52 62 C52.5 74 53 86 54 97Z" fill={url(ink, 'tronco')} />
        <g stroke="#5a3d2a" fill="none" strokeLinecap="round">
          <path d="M49 63 C43 55 37 49 30 44" strokeWidth={3} />
          <path d="M51 61 C57 53 63 47 70 41" strokeWidth={3} />
          <path d="M50 60 C50 49 50 38 50 27" strokeWidth={2.6} />
          <path d="M41 52 C39 46 38 40 38 32" strokeWidth={1.6} />
          <path d="M60 50 C61 44 62 37 62 30" strokeWidth={1.6} />
        </g>
        <path d="M48 94 C48.5 84 48.6 74 49 64" stroke="#fff" strokeOpacity={0.15} strokeWidth={1} fill="none" />
      </Grow>
      {clusters.map(([x, y, r], i) => (
        <Grow key={`v${i}`} s={ramp(g, 0.35 + i * 0.05, 0.6 + i * 0.05)} x={x} y={y + r}>
          <circle cx={x} cy={y} r={r * 0.7} fill={url(ink, 'leaf')} opacity={0.85} />
        </Grow>
      ))}
      {clusters.map(([x, y, r], i) => {
        const rand = rng(i * 31 + 7)
        return (
          <Grow key={`f${i}`} s={ramp(g, 0.76 + i * 0.02, 0.92 + i * 0.013)} x={x} y={y}>
            <circle cx={x} cy={y} r={r * 0.8} fill={url(ink, 'pet2')} opacity={0.3} />
            {Array.from({ length: 11 }, (_, k) => {
              const a = rand() * Math.PI * 2
              const d = Math.sqrt(rand()) * r * 0.85
              return <Blossom key={k} x={x + Math.cos(a) * d} y={y + Math.sin(a) * d} r={2 + rand() * 0.9} ink={ink} rot={rand() * 72} />
            })}
          </Grow>
        )
      })}
      <Grow s={ramp(g, 0.95, 1)} x={50} y={60}>
        <path d="M24 70 c1.5 -1 3 -0.4 3 1 c-1.2 0.8 -2.4 0.4 -3 -1Z" fill={url(ink, 'pet2')} />
        <path d="M76 64 c1.5 -1 3 -0.4 3 1 c-1.2 0.8 -2.4 0.4 -3 -1Z" fill={url(ink, 'pet2')} />
      </Grow>
    </>
  )
}

const ART: Record<SpeciesId, (p: { g: number; ink: Ink }) => ReactNode> = {
  margarita: Margarita,
  tulipan: Tulipan,
  lavanda: Lavanda,
  cactus: Cactus,
  girasol: Girasol,
  monstera: Monstera,
  bonsai: Bonsai,
  cerezo: Cerezo,
}

/** Degradados de una planta: hojas, tallo, pétalos con el color de la flor y maceta. */
function Defs({ uid, color }: { uid: string; color: string }) {
  const mix = (amount: number, other: string) => `color-mix(in srgb, ${color} ${amount}%, ${other})`
  return (
    <defs>
      <linearGradient id={`${uid}-leaf`} x1="0" y1="1" x2="0.35" y2="0">
        <stop offset="0" stopColor="#2c8a3e" />
        <stop offset="0.55" stopColor="#4fb85c" />
        <stop offset="1" stopColor="#8fdb7c" />
      </linearGradient>
      <linearGradient id={`${uid}-leafD`} x1="0" y1="1" x2="0.35" y2="0">
        <stop offset="0" stopColor="#1d6b2e" />
        <stop offset="1" stopColor="#4aa957" />
      </linearGradient>
      <linearGradient id={`${uid}-glauca`} x1="0" y1="1" x2="0.3" y2="0">
        <stop offset="0" stopColor="#3f7f5c" />
        <stop offset="1" stopColor="#8fc2a0" />
      </linearGradient>
      <linearGradient id={`${uid}-gris`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stopColor="#5f8467" />
        <stop offset="1" stopColor="#a9c6ae" />
      </linearGradient>
      <linearGradient id={`${uid}-stem`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#4ea85a" />
        <stop offset="1" stopColor="#7fcf7c" />
      </linearGradient>
      <linearGradient id={`${uid}-cactus`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#2c7a3a" />
        <stop offset="0.4" stopColor="#5cb866" />
        <stop offset="0.7" stopColor="#4aa556" />
        <stop offset="1" stopColor="#23652f" />
      </linearGradient>
      <linearGradient id={`${uid}-tronco`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#5a3d2a" />
        <stop offset="0.45" stopColor="#8a6446" />
        <stop offset="1" stopColor="#4a3122" />
      </linearGradient>
      {/* Pétalo: oscuro en la base, el color en medio, claro en la punta. */}
      <linearGradient id={`${uid}-pet`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" style={{ stopColor: mix(62, '#000') }} />
        <stop offset="0.4" style={{ stopColor: color }} />
        <stop offset="1" style={{ stopColor: mix(72, '#fff') }} />
      </linearGradient>
      <linearGradient id={`${uid}-pet2`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" style={{ stopColor: mix(80, '#000') }} />
        <stop offset="0.5" style={{ stopColor: mix(88, '#fff') }} />
        <stop offset="1" style={{ stopColor: mix(55, '#fff') }} />
      </linearGradient>
      <radialGradient id={`${uid}-disco`} cx="0.42" cy="0.38" r="0.7">
        <stop offset="0" stopColor="#8a5a1a" />
        <stop offset="0.6" stopColor="#4a2c0c" />
        <stop offset="1" stopColor="#2a1606" />
      </radialGradient>
      <linearGradient id={`${uid}-pot`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="var(--plant-pot-a, #f4ece2)" />
        <stop offset="0.55" stopColor="var(--plant-pot-b, #e7d9c8)" />
        <stop offset="1" stopColor="var(--plant-pot-c, #d3c0aa)" />
      </linearGradient>
      <radialGradient id={`${uid}-soil`} cx="0.5" cy="0.3" r="0.7">
        <stop offset="0" stopColor="#7a5338" />
        <stop offset="1" stopColor="#3d2717" />
      </radialGradient>
    </defs>
  )
}

export function PlantArt({
  species,
  drops,
  color,
  size = 120,
  sway = false,
  silhouette = false,
  pot = true,
  empty = false,
  className,
  title,
}: {
  species: SpeciesId
  drops: number
  /** Color de la flor (el de la asignatura); sin él, el de la especie. */
  color?: string
  /** Ancho en píxeles (el alto es 1,3 veces). */
  size?: number
  /** Balanceo leve, solo para la planta grande. */
  sway?: boolean
  /** Especie aún bloqueada: solo la forma, en gris. */
  silhouette?: boolean
  pot?: boolean
  /** Hueco de la estantería: solo la maceta, sin brote. */
  empty?: boolean
  className?: string
  title?: string
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const g = Math.min(1, Math.max(0, drops / PLANT_DROPS))
  const flower = color ?? SPECIES_COLOR[species]
  const ink: Ink = { uid, color: flower }
  const Art = ART[species]
  const seed = g < 0.1

  const svgProps = {
    viewBox: '0 0 100 130',
    width: size,
    height: size * 1.3,
  }
  const back = pot && (
    <>
      <ellipse cx={50} cy={126.5} rx={24} ry={2.6} fill="#000" opacity={0.14} />
      <ellipse cx={50} cy={96} rx={27} ry={3.4} fill={`url(#${uid}-soil)`} />
      {[[40, 95.4], [56, 96.6], [47, 97], [62, 95.6], [35, 96.4]].map(([x, y]) => (
        <circle key={`${x}`} cx={x} cy={y} r={0.5} fill="#2a1a0e" opacity={0.6} />
      ))}
    </>
  )
  const sprout = (
    // Semilla y primer brote, hasta que aparece la especie. Desde la gota 0
    // ya asoma un tallito con dos hojas y una gota de rocío: una maceta sola
    // parecía un error, no una semilla.
    <Grow s={seed ? 1 : 0} x={50} y={95}>
      <ellipse cx={50} cy={94} rx={2.8} ry={1.9} fill="#a0703f" />
      <ellipse cx={49.3} cy={93.4} rx={1} ry={0.6} fill="#fff" opacity={0.3} />
      <Grow s={0.62 + 0.38 * ramp(g, 0, 0.1)} x={50} y={93}>
        <path d="M50 93.5 C50 91 50.5 89 50 86.5" stroke="#4ea85a" strokeWidth={1.5} fill="none" strokeLinecap="round" />
        <Leaf x={50} y={87} a={-58} len={6.5} w={3.2} ink={ink} veins={false} />
        <Leaf x={50} y={87} a={58} len={6.5} w={3.2} ink={ink} tone="leafD" veins={false} />
        <ellipse cx={54.6} cy={83.6} rx={0.95} ry={1.15} fill="#bfe8ff" opacity={0.9} />
        <circle cx={54.3} cy={83.2} r={0.35} fill="#fff" />
      </Grow>
    </Grow>
  )
  const front = pot && (
    <>
      <path d="M26.5 101 L73.5 101 L69.5 123.5 Q69 126 66.5 126 L33.5 126 Q31 126 30.5 123.5Z" fill={`url(#${uid}-pot)`} />
      <path d="M27.4 106 L72.6 106 L72.2 108.4 L27.8 108.4Z" fill={flower} opacity={0.8} />
      <path d="M33 104 L35 124" stroke="#fff" strokeOpacity={0.35} strokeWidth={2} strokeLinecap="round" />
      <rect x={21} y={95.5} width={58} height={7.5} rx={3.2} fill="var(--plant-rim, #efe4d6)" />
      <rect x={21} y={95.5} width={58} height={2} rx={1} fill="#fff" opacity={0.55} />
      <rect x={21} y={101.4} width={58} height={1.6} rx={0.8} fill="#000" opacity={0.08} />
    </>
  )
  const a11y = {
    role: title ? 'img' : undefined,
    'aria-hidden': title ? undefined : true,
    'aria-label': title,
  } as const

  // La planta que se mece va en su propia capa HTML, entre la tierra y la
  // maceta: así el vaivén es un `transform` que compone la GPU. Animado
  // dentro del SVG obligaba a recalcular el dibujo en cada fotograma (~40
  // layouts por segundo en el vuelo, medido): el doble de CPU en reposo.
  if (sway && !seed && !empty) {
    return (
      <span
        {...a11y}
        className={['plant-stack', className].filter(Boolean).join(' ')}
        style={{ width: size, height: size * 1.3 }}
      >
        <svg {...svgProps} className="plant-art" aria-hidden>
          <Defs uid={uid} color={flower} />
          {back}
        </svg>
        <span className="plant-sway" aria-hidden>
          <svg {...svgProps} className="plant-art">
            <Art g={g} ink={ink} />
          </svg>
        </span>
        <svg {...svgProps} className="plant-art" aria-hidden>
          {front}
        </svg>
      </span>
    )
  }

  return (
    <svg
      {...svgProps}
      className={['plant-art', silhouette && 'is-silhouette', className].filter(Boolean).join(' ')}
      {...a11y}
    >
      <Defs uid={uid} color={flower} />
      {back}
      {/* La planta, detrás del borde de la maceta. */}
      {!empty && (
        <>
          <Art g={g} ink={ink} />
          {sprout}
        </>
      )}
      {front}
    </svg>
  )
}

/**
 * Flor dorada: un examen con un 9 o más. Una rosa de oro bajo una campana de
 * cristal, para la vitrina.
 */
export function GoldFlowerArt({ size = 80, title }: { size?: number; title?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const ink: Ink = { uid, color: '#f5c542' }
  return (
    <svg
      viewBox="0 0 100 130"
      width={size}
      height={size * 1.3}
      className="plant-art"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <Defs uid={uid} color="#f5c542" />
      <defs>
        <linearGradient id={`${uid}-oro`} x1="0" y1="1" x2="0.2" y2="0">
          <stop offset="0" stopColor="#b9780a" />
          <stop offset="0.45" stopColor="#f2b52a" />
          <stop offset="1" stopColor="#fff0b0" />
        </linearGradient>
        <radialGradient id={`${uid}-luz`} cx="0.5" cy="0.4" r="0.55">
          <stop offset="0" stopColor="#ffe27a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffe27a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-madera`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a8754c" />
          <stop offset="1" stopColor="#6f4a30" />
        </linearGradient>
      </defs>
      <ellipse cx={50} cy={58} rx={34} ry={40} fill={`url(#${uid}-luz)`} />
      <Stem d="M50 110 C49 96 51 78 50 58" width={2.4} ink={ink} />
      <Leaf x={50} y={92} a={-58} len={13} w={5} ink={ink} curl={-1} />
      <Leaf x={50} y={80} a={56} len={12} w={4.6} ink={ink} tone="leafD" curl={1} />
      {/* Rosa: pétalos exteriores abiertos y el centro enrollado. */}
      <g>
        <path d="M50 62 C37 63 31 52 34 43 C38 46 43 49 50 50 C57 49 62 46 66 43 C69 52 63 63 50 62Z" fill={`url(#${uid}-oro)`} />
        <path d="M50 58 C40 58 36 49 38 40 C42 44 46 46 50 46 C54 46 58 44 62 40 C64 49 60 58 50 58Z" fill={`url(#${uid}-oro)`} />
        <path d="M50 58 C40 58 36 49 38 40 C42 44 46 46 50 46Z" fill="#8a5a00" opacity={0.15} />
        <path d="M41 43 C41 33 59 33 59 43 C55 47 45 47 41 43Z" fill="#f0b02a" />
        <path d="M44 41 C44 35 56 35 56 41 C53 44 47 44 44 41Z" fill="#ffd45a" />
        <path d="M47 40 C47 37 53 37 53 40 C52 41.5 48 41.5 47 40Z" fill="#e8a417" />
        <path d="M49 39 C50 38 51.5 38.5 51 39.5" stroke="#9a6400" strokeWidth={0.7} fill="none" strokeLinecap="round" />
        <path d="M37 47 C40 54 45 57 50 57.5" stroke="#fff7d6" strokeOpacity={0.7} strokeWidth={1} fill="none" strokeLinecap="round" />
      </g>
      {[
        [30, 32, 3],
        [70, 42, 2.4],
        [64, 24, 1.8],
      ].map(([x, y, r]) => (
        <path
          key={`${x}`}
          className="gold-twinkle"
          d={`M${x} ${y - r * 2} Q${x} ${y} ${x + r * 2} ${y} Q${x} ${y} ${x} ${y + r * 2} Q${x} ${y} ${x - r * 2} ${y} Q${x} ${y} ${x} ${y - r * 2}Z`}
          fill="#ffe27a"
        />
      ))}
      {/* Campana de cristal. */}
      <path d="M22 111 L22 52 C22 18 78 18 78 52 L78 111" fill="#ffffff" fillOpacity={0.1} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={1.3} />
      <path d="M22 111 L22 52 C22 18 78 18 78 52 L78 111" fill="none" stroke="#000" strokeOpacity={0.08} strokeWidth={0.6} />
      <path d="M28 58 C28 36 37 27 46 25" stroke="#fff" strokeOpacity={0.7} strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M72 62 C72 52 71 46 69 41" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      <circle cx={50} cy={19.5} r={3.4} fill="#fff" fillOpacity={0.85} stroke="#000" strokeOpacity={0.08} strokeWidth={0.5} />
      <rect x={14} y={109.5} width={72} height={9.5} rx={4.75} fill={`url(#${uid}-madera)`} />
      <rect x={14} y={109.5} width={72} height={2} rx={1} fill="#fff" opacity={0.25} />
      <ellipse cx={50} cy={124} rx={30} ry={2.4} fill="#000" opacity={0.14} />
    </svg>
  )
}
