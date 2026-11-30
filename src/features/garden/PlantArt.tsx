import { useId, type CSSProperties, type ReactNode } from 'react'

import { PLANT_MINUTES, type SpeciesId } from '@/domain/garden'

/**
 * Una planta en su maceta, dibujada en SVG a partir de los minutos que ha
 * recibido. Cada parte (tallo, hojas, flor) aparece y crece por su cuenta con
 * una transición CSS de escala: el dibujo cambia de tamaño, no de forma, así
 * que crece suave minuto a minuto y sin coste (solo `transform`).
 *
 * Con «Reducir movimiento», las transiciones y el balanceo se quitan en CSS.
 */

/** Color de la flor en estudio libre, por especie. */
export const SPECIES_COLOR: Record<SpeciesId, string> = {
  margarita: '#ff6f91',
  tulipan: '#ff453a',
  cactus: '#ff9f0a',
  lavanda: '#a78bfa',
  girasol: '#ffc400',
  monstera: '#30d158',
  bonsai: '#ff7eb3',
  cerezo: '#ff9ec4',
}


function ramp(g: number, a: number, b: number): number {
  return Math.min(1, Math.max(0, (g - a) / (b - a)))
}

/** Suaviza la aparición: arranca rápido y se posa. */
function ease(t: number): number {
  return 1 - (1 - t) ** 3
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

/** Hoja apuntando hacia arriba desde (0,0), girada `a` grados. */
function Leaf({
  x,
  y,
  a,
  len,
  w,
  fill,
  s = 1,
  vein = true,
}: {
  x: number
  y: number
  a: number
  len: number
  w: number
  fill: string
  s?: number
  vein?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <Grow s={s} x={0} y={0}>
        <path
          d={`M0 0 C${w} ${-len * 0.28} ${w * 0.9} ${-len * 0.72} 0 ${-len} C${-w * 0.9} ${-len * 0.72} ${-w} ${-len * 0.28} 0 0Z`}
          fill={fill}
        />
        {vein && <path d={`M0 -1 L0 ${-len * 0.85}`} stroke="#fff" strokeOpacity={0.28} strokeWidth={0.8} strokeLinecap="round" />}
      </Grow>
    </g>
  )
}

/** Pétalos alrededor de un centro. */
function Petals({
  cx,
  cy,
  n,
  rx,
  ry,
  off,
  fill,
  rotate = 0,
}: {
  cx: number
  cy: number
  n: number
  rx: number
  ry: number
  off: number
  fill: string
  rotate?: number
}) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <ellipse
          key={i}
          cx={cx}
          cy={cy - off}
          rx={rx}
          ry={ry}
          fill={fill}
          transform={`rotate(${(360 / n) * i + rotate} ${cx} ${cy})`}
        />
      ))}
    </g>
  )
}

/** Brillo blanco encima de un color: da volumen sin degradados por color. */
function Sheen({ children }: { children: ReactNode }) {
  return (
    <g fill="#fff" opacity={0.28} style={{ mixBlendMode: 'soft-light' }}>
      {children}
    </g>
  )
}

interface Ink {
  leaf: string
  leafDark: string
  stem: string
  color: string
}

function Margarita({ g, ink }: { g: number; ink: Ink }) {
  const flower = ramp(g, 0.82, 1)
  return (
    <>
      <path d="M50 95 C49 78 52 58 50 38" stroke={ink.stem} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Leaf x={50} y={93} a={-68} len={20} w={6.5} fill={ink.leafDark} s={ramp(g, 0.1, 0.3)} />
      <Leaf x={50} y={93} a={64} len={19} w={6.5} fill={ink.leafDark} s={ramp(g, 0.14, 0.34)} />
      <Leaf x={50} y={78} a={-48} len={20} w={7} fill={ink.leaf} s={ramp(g, 0.3, 0.55)} />
      <Leaf x={51} y={66} a={46} len={18} w={6.5} fill={ink.leaf} s={ramp(g, 0.45, 0.7)} />
      <Grow s={ramp(g, 0.6, 0.82)} x={50} y={40}>
        <ellipse cx={50} cy={34} rx={4.5} ry={6} fill={ink.leaf} />
      </Grow>
      <Grow s={flower} x={50} y={34}>
        <Petals cx={50} cy={34} n={12} rx={3.6} ry={9} off={10} fill={ink.color} />
        <Sheen>
          <Petals cx={50} cy={34} n={12} rx={1.4} ry={6} off={11} fill="#fff" />
        </Sheen>
        <circle cx={50} cy={34} r={6.2} fill="#ffcf33" />
        <circle cx={50} cy={34} r={6.2} fill="none" stroke="#f0a500" strokeWidth={1.2} />
        <circle cx={48.4} cy={32.6} r={1.6} fill="#fff" opacity={0.55} />
      </Grow>
    </>
  )
}

function Tulipan({ g, ink }: { g: number; ink: Ink }) {
  return (
    <>
      <Leaf x={50} y={94} a={-20} len={46} w={9} fill={ink.leafDark} s={ramp(g, 0.1, 0.4)} />
      <Leaf x={50} y={94} a={22} len={40} w={8.5} fill={ink.leaf} s={ramp(g, 0.16, 0.46)} />
      <Grow s={ramp(g, 0.3, 0.7)} x={50} y={95}>
        <path d="M50 95 C51 80 49 60 50 42" stroke={ink.stem} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      </Grow>
      <Grow s={ramp(g, 0.62, 1)} x={50} y={44}>
        <path d="M50 16 C59 21 61 34 50 45 C39 34 41 21 50 16Z" fill={ink.color} />
        <path d="M50 45 C37 43 34 28 39 18 C45 23 50 32 50 45Z" fill={ink.color} />
        <path d="M50 45 C63 43 66 28 61 18 C55 23 50 32 50 45Z" fill={ink.color} />
        <Sheen>
          <path d="M50 18 C55 22 56 31 50 41 C46 31 46 23 50 18Z" />
        </Sheen>
        <path d="M50 45 C37 43 34 28 39 18 C45 23 50 32 50 45Z" fill="#000" opacity={0.1} />
      </Grow>
    </>
  )
}

function Cactus({ g, ink }: { g: number; ink: Ink }) {
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.85)} x={50} y={96}>
        <rect x={37} y={38} width={26} height={60} rx={13} fill={ink.leaf} />
        <rect x={37} y={38} width={26} height={60} rx={13} fill="#000" opacity={0.1} style={{ clipPath: 'inset(0 0 0 60%)' }} />
        {[44, 50, 56].map((x) => (
          <path key={x} d={`M${x} 46 L${x} 92`} stroke={ink.leafDark} strokeOpacity={0.5} strokeWidth={1} strokeLinecap="round" />
        ))}
        {[
          [41, 54],
          [47, 62],
          [53, 50],
          [59, 66],
          [41, 76],
          [53, 80],
          [47, 46],
          [59, 86],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={0.9} fill="#fff" opacity={0.8} />
        ))}
      </Grow>
      <Grow s={ramp(g, 0.45, 0.75)} x={62} y={74}>
        <path d="M61 74 H69 a5 5 0 0 0 5 -5 V56" stroke={ink.leaf} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Grow>
      <Grow s={ramp(g, 0.55, 0.85)} x={38} y={80}>
        <path d="M39 80 H34 a4 4 0 0 1 -4 -4 V68" stroke={ink.leafDark} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Grow>
      <Grow s={ramp(g, 0.84, 1)} x={50} y={38}>
        <Petals cx={50} cy={34} n={7} rx={3.2} ry={6.5} off={5.5} fill={ink.color} />
        <circle cx={50} cy={34} r={3} fill="#ffe08a" />
      </Grow>
    </>
  )
}

function Lavanda({ g, ink }: { g: number; ink: Ink }) {
  const stems: { d: string; top: [number, number]; a: number; t: number }[] = [
    { d: 'M50 95 C48 74 44 52 41 30', top: [41, 30], a: -9, t: 0.6 },
    { d: 'M50 95 C50 72 50 46 50 20', top: [50, 20], a: 0, t: 0.66 },
    { d: 'M50 95 C52 74 56 52 59 32', top: [59, 32], a: 9, t: 0.72 },
  ]
  return (
    <>
      {[-42, -18, 16, 40].map((a, i) => (
        <Leaf key={a} x={50} y={94} a={a} len={22 - Math.abs(a) / 6} w={3.4} fill={i % 2 ? ink.leaf : ink.leafDark} s={ramp(g, 0.1 + i * 0.04, 0.32 + i * 0.04)} vein={false} />
      ))}
      <Grow s={ramp(g, 0.25, 0.65)} x={50} y={95}>
        {stems.map((s) => (
          <path key={s.d} d={s.d} stroke={ink.stem} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        ))}
      </Grow>
      {stems.map((s) => (
        <g key={s.d} transform={`translate(${s.top[0]} ${s.top[1]}) rotate(${s.a})`}>
          <Grow s={ramp(g, s.t, s.t + 0.3)} x={0} y={18}>
            {Array.from({ length: 8 }, (_, i) => (
              <ellipse key={i} cx={i % 2 ? 1.8 : -1.8} cy={i * 2.4} rx={2.5} ry={3.1} fill={ink.color} opacity={1 - i * 0.04} />
            ))}
            <Sheen>
              <ellipse cx={-1} cy={4} rx={0.9} ry={5} />
            </Sheen>
          </Grow>
        </g>
      ))}
    </>
  )
}

function Girasol({ g, ink }: { g: number; ink: Ink }) {
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.6)} x={50} y={95}>
        <path d="M50 95 C50 72 51 52 50 32" stroke={ink.stem} strokeWidth={3.6} fill="none" strokeLinecap="round" />
      </Grow>
      <Leaf x={50} y={84} a={-62} len={24} w={12} fill={ink.leafDark} s={ramp(g, 0.2, 0.45)} />
      <Leaf x={50} y={70} a={60} len={23} w={11.5} fill={ink.leaf} s={ramp(g, 0.35, 0.6)} />
      <Leaf x={50} y={56} a={-50} len={17} w={9} fill={ink.leaf} s={ramp(g, 0.5, 0.72)} />
      <Grow s={ramp(g, 0.7, 1)} x={50} y={30}>
        <Petals cx={50} cy={28} n={18} rx={3.4} ry={9} off={13} fill={ink.color} />
        <Petals cx={50} cy={28} n={18} rx={2.6} ry={7} off={11} fill={ink.color} rotate={10} />
        <circle cx={50} cy={28} r={10.5} fill="#5a3818" />
        <circle cx={50} cy={28} r={7} fill="#7a4d22" />
        {Array.from({ length: 10 }, (_, i) => (
          <circle key={i} cx={50 + Math.cos(i * 2.4) * (i * 0.6)} cy={28 + Math.sin(i * 2.4) * (i * 0.6)} r={0.7} fill="#3b230d" />
        ))}
      </Grow>
    </>
  )
}

function Monstera({ g, ink, uid }: { g: number; ink: Ink; uid: string }) {
  const leaves: { x: number; y: number; a: number; s: number; t: number; fill: string }[] = [
    { x: 40, y: 58, a: -52, s: 0.95, t: 0.12, fill: ink.leafDark },
    { x: 61, y: 50, a: 44, s: 1.05, t: 0.3, fill: ink.leaf },
    { x: 50, y: 40, a: -6, s: 1.1, t: 0.5, fill: ink.leaf },
    { x: 64, y: 74, a: 70, s: 0.75, t: 0.68, fill: ink.leafDark },
  ]
  return (
    <>
      <defs>
        <mask id={`${uid}-slits`} maskUnits="userSpaceOnUse" x={-30} y={-40} width={60} height={50}>
          <rect x={-30} y={-40} width={60} height={50} fill="#fff" />
          {[0.3, 0.5, 0.7].flatMap((k) => [
            <path key={`l${k}`} d={`M-18 ${-30 * k + 2} L-6 ${-30 * k - 1}`} stroke="#000" strokeWidth={1.6} strokeLinecap="round" />,
            <path key={`r${k}`} d={`M18 ${-30 * k + 2} L6 ${-30 * k - 1}`} stroke="#000" strokeWidth={1.6} strokeLinecap="round" />,
          ])}
          <circle cx={-6} cy={-14} r={1.3} fill="#000" />
          <circle cx={7} cy={-20} r={1.1} fill="#000" />
        </mask>
      </defs>
      {leaves.map((l) => (
        <Grow key={`p${l.x}`} s={ramp(g, l.t, l.t + 0.2)} x={50} y={95}>
          <path d={`M50 95 Q${(50 + l.x) / 2} ${(95 + l.y) / 2 + 6} ${l.x} ${l.y}`} stroke={ink.stem} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        </Grow>
      ))}
      {leaves.map((l) => (
        <g key={`h${l.x}`} transform={`translate(${l.x} ${l.y}) rotate(${l.a}) scale(${l.s})`}>
          <Grow s={ramp(g, l.t + 0.08, l.t + 0.3)} x={0} y={0}>
            <path
              d="M0 0 C16 -2 19 -22 0 -30 C-19 -22 -16 -2 0 0Z"
              fill={l.fill}
              mask={`url(#${uid}-slits)`}
            />
            <path d="M0 -1 L0 -27" stroke="#fff" strokeOpacity={0.25} strokeWidth={0.8} strokeLinecap="round" />
          </Grow>
        </g>
      ))}
      <Grow s={ramp(g, 0.88, 1)} x={50} y={70}>
        <path d="M50 72 C46 66 47 58 51 54 C54 59 54 66 50 72Z" fill={ink.color} opacity={0.95} />
        <path d="M50 70 L51 58" stroke="#fff2c2" strokeWidth={2} strokeLinecap="round" />
      </Grow>
    </>
  )
}

function Bonsai({ g, ink }: { g: number; ink: Ink }) {
  const pads: { cx: number; cy: number; rx: number; ry: number; t: number }[] = [
    { cx: 33, cy: 56, rx: 14, ry: 7.5, t: 0.3 },
    { cx: 66, cy: 46, rx: 15, ry: 8, t: 0.45 },
    { cx: 50, cy: 32, rx: 17, ry: 9, t: 0.6 },
  ]
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.55)} x={50} y={95}>
        <path d="M50 95 C46 84 40 76 46 66 C52 57 58 54 54 42" stroke="#7a5236" strokeWidth={6.5} fill="none" strokeLinecap="round" />
        <path d="M45 68 C40 63 36 61 32 58" stroke="#7a5236" strokeWidth={3.2} fill="none" strokeLinecap="round" />
        <path d="M53 57 C58 53 62 50 66 48" stroke="#7a5236" strokeWidth={3} fill="none" strokeLinecap="round" />
        <path d="M49 92 C46 84 42 78 46 68" stroke="#fff" strokeOpacity={0.18} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      </Grow>
      {pads.map((p) => (
        <Grow key={p.cx} s={ramp(g, p.t, p.t + 0.25)} x={p.cx} y={p.cy + p.ry}>
          <ellipse cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={ink.leafDark} />
          <ellipse cx={p.cx - 2} cy={p.cy - 2} rx={p.rx * 0.8} ry={p.ry * 0.7} fill={ink.leaf} />
          <ellipse cx={p.cx - 4} cy={p.cy - 4} rx={p.rx * 0.35} ry={p.ry * 0.3} fill="#fff" opacity={0.18} />
        </Grow>
      ))}
      <Grow s={ramp(g, 0.86, 1)} x={50} y={45}>
        {[
          [28, 53],
          [38, 55],
          [61, 43],
          [72, 45],
          [44, 29],
          [55, 27],
          [50, 35],
          [66, 50],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={2} fill={ink.color} stroke="#fff" strokeOpacity={0.5} strokeWidth={0.5} />
        ))}
      </Grow>
    </>
  )
}

function Cerezo({ g, ink }: { g: number; ink: Ink }) {
  const clusters: [number, number, number][] = [
    [30, 42, 10],
    [70, 40, 10],
    [50, 26, 12],
    [38, 28, 9],
    [62, 27, 9],
    [50, 44, 8],
  ]
  return (
    <>
      <Grow s={ramp(g, 0.1, 0.5)} x={50} y={95}>
        <path d="M50 95 C49 82 51 70 50 58" stroke="#6b4a35" strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d="M50 62 C44 54 38 48 31 43" stroke="#6b4a35" strokeWidth={3.2} fill="none" strokeLinecap="round" />
        <path d="M50 60 C56 52 62 46 69 41" stroke="#6b4a35" strokeWidth={3.2} fill="none" strokeLinecap="round" />
        <path d="M50 60 C50 48 50 38 50 28" stroke="#6b4a35" strokeWidth={2.8} fill="none" strokeLinecap="round" />
      </Grow>
      {clusters.map(([x, y, r], i) => (
        <Grow key={`v${i}`} s={ramp(g, 0.35 + i * 0.05, 0.6 + i * 0.05)} x={x} y={y + r}>
          <circle cx={x} cy={y} r={r * 0.8} fill={ink.leaf} opacity={0.9} />
        </Grow>
      ))}
      {clusters.map(([x, y, r], i) => (
        <Grow key={`f${i}`} s={ramp(g, 0.78 + i * 0.02, 0.92 + i * 0.015)} x={x} y={y}>
          <circle cx={x} cy={y} r={r} fill={ink.color} />
          <circle cx={x - r * 0.45} cy={y - r * 0.2} r={r * 0.55} fill={ink.color} />
          <circle cx={x + r * 0.5} cy={y + r * 0.15} r={r * 0.5} fill={ink.color} />
          <circle cx={x - r * 0.25} cy={y - r * 0.45} r={r * 0.35} fill="#fff" opacity={0.35} />
          <circle cx={x + r * 0.3} cy={y + r * 0.35} r={r * 0.5} fill="#000" opacity={0.06} />
        </Grow>
      ))}
    </>
  )
}

const ART: Record<SpeciesId, (p: { g: number; ink: Ink; uid: string }) => ReactNode> = {
  margarita: Margarita,
  tulipan: Tulipan,
  cactus: Cactus,
  lavanda: Lavanda,
  girasol: Girasol,
  monstera: Monstera,
  bonsai: Bonsai,
  cerezo: Cerezo,
}

export function PlantArt({
  species,
  minutes,
  color,
  size = 120,
  sway = false,
  silhouette = false,
  pot = true,
  className,
  title,
}: {
  species: SpeciesId
  minutes: number
  /** Color de la flor (el de la asignatura); sin él, el de la especie. */
  color?: string
  /** Ancho en píxeles (el alto es 1,3 veces). */
  size?: number
  /** Balanceo leve, solo para la planta grande. */
  sway?: boolean
  /** Especie aún bloqueada: solo la forma, en gris. */
  silhouette?: boolean
  pot?: boolean
  className?: string
  title?: string
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const g = Math.min(1, Math.max(0, minutes / PLANT_MINUTES))
  const flower = color ?? SPECIES_COLOR[species]
  const ink: Ink = { leaf: `url(#${uid}-leaf)`, leafDark: '#2f8f46', stem: '#3d9a50', color: flower }
  const Art = ART[species]
  const seed = g < 0.11

  return (
    <svg
      viewBox="0 0 100 130"
      width={size}
      height={size * 1.3}
      className={['plant-art', silhouette && 'is-silhouette', className].filter(Boolean).join(' ')}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={`${uid}-leaf`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7ad76e" />
          <stop offset="1" stopColor="#34a853" />
        </linearGradient>
        <linearGradient id={`${uid}-pot`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--plant-pot-a, #f4ece2)" />
          <stop offset="0.55" stopColor="var(--plant-pot-b, #e7d9c8)" />
          <stop offset="1" stopColor="var(--plant-pot-c, #d3c0aa)" />
        </linearGradient>
      </defs>

      {pot && (
        <>
          <ellipse cx={50} cy={126.5} rx={24} ry={2.6} fill="#000" opacity={0.14} />
          <ellipse cx={50} cy={95.5} rx={27} ry={3} fill="#6b4a33" />
          <ellipse cx={50} cy={96.2} rx={24} ry={2} fill="#4a3222" />
        </>
      )}

      {/* La planta, detrás del borde de la maceta. */}
      <g className={sway && !seed ? 'plant-sway' : undefined}>
        <Art g={g} ink={ink} uid={uid} />
      </g>

      {/* Semilla y primer brote, hasta que aparece la especie. */}
      <Grow s={seed ? 1 : 0} x={50} y={95}>
        <ellipse cx={50} cy={93.5} rx={3.2} ry={2.2} fill="#8a5a33" />
        <Grow s={ramp(g, 0.02, 0.11)} x={50} y={93}>
          <path d="M50 93 L50 86" stroke="#3d9a50" strokeWidth={1.6} strokeLinecap="round" />
          <Leaf x={50} y={87} a={-55} len={6} w={3} fill="#5cc163" vein={false} />
          <Leaf x={50} y={87} a={55} len={6} w={3} fill="#4bb556" vein={false} />
        </Grow>
      </Grow>

      {pot && (
        <>
          <path d="M26 101 L74 101 L69.5 124 Q69 126 67 126 L33 126 Q31 126 30.5 124Z" fill={`url(#${uid}-pot)`} />
          <path d="M28 106 L72 106 L71.3 110 L28.7 110Z" fill={flower} opacity={0.85} />
          <rect x={21} y={96} width={58} height={7} rx={3} fill="var(--plant-rim, #efe4d6)" />
          <rect x={21} y={96} width={58} height={2} rx={1} fill="#fff" opacity={0.6} />
        </>
      )}
    </svg>
  )
}
