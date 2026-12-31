/** Three printed cartons that repeat to make a wall. Everything here is counted: one tile is one carton. */
const W = 48, H = 38, FOREST = '#0b3a2a', CREAM = '#fff3d8', EDGE = '#5a1405'

function Carton({ kind }: { kind: number }) {
  const edge = <rect x={0.75} y={0.75} width={W - 1.5} height={H - 1.5} fill="none" stroke={EDGE} strokeWidth={1.5} />
  if (kind === 0) return <><rect width={W} height={H} fill="#f4661b" /><circle cx={24} cy={19} r={14.5} fill="#ffd23c" /><ellipse cx={24} cy={19} rx={5.4} ry={9.6} fill={CREAM} stroke="#8c1d0a" strokeWidth={2.4} />{edge}</>
  if (kind === 1) return <><rect width={W} height={H} fill="#ffc02e" />{Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx={24} cy={8.5} rx={3.6} ry={7.4} fill={i % 2 ? '#d63a12' : FOREST} transform={`rotate(${i * 45} 24 19)`} />)}<circle cx={24} cy={19} r={4} fill={CREAM} />{edge}</>
  return <><rect width={W} height={H} fill="#c7300f" />{[0, 1, 2].map((i) => <path key={i} d={`M3 ${14 + i * 10}L13.5 ${5 + i * 10}L24 ${14 + i * 10}L34.5 ${5 + i * 10}L45 ${14 + i * 10}`} fill="none" stroke={i % 2 ? '#f7b7a0' : '#ffc02e'} strokeWidth={4.2} />)}{edge}</>
}
const kindAt = (x: number, y: number) => (x + y * 2) % 3

/** A 3 by 3 block of cartons is enough: the browser repeats it. */
function Block({ id }: { id: string }) {
  return <pattern id={id} width={W * 3} height={H * 3} patternUnits="userSpaceOnUse">{Array.from({ length: 9 }, (_, i) => <g key={i} transform={`translate(${(i % 3) * W} ${Math.floor(i / 3) * H})`}><Carton kind={kindAt(i % 3, Math.floor(i / 3))} /></g>)}</pattern>
}

/** The cells of a 6 and a 0, thirty each: the 60 cartons that are not there. */
function sixty(left: number, right: number, top: number) {
  const cells: [number, number][] = []
  for (let y = 0; y < 11; y++) for (let x = 0; x < 6; x++) {
    if (x === 0 || y === 0 || y === 10 || y === 5 || (x === 5 && y > 5)) cells.push([left + x, top + y])
    if (x === 0 || y === 0 || y === 10 || x === 5) cells.push([right + x, top + y])
  }
  return cells
}

function Wall({ id, columns, rows, holes }: { id: string; columns: number; rows: number; holes: [number, number][] }) {
  return (
    <>
      <defs><Block id={id} /></defs>
      <rect width={columns * W} height={rows * H} fill={`url(#${id})`} />
      {holes.map(([x, y], i) => (
        <g key={i} transform={`translate(${x * W} ${y * H})`}>
          <rect x={-0.5} y={-0.5} width={W + 1} height={H + 1} fill={FOREST} />
          <rect className="gone" x={6} y={6} width={W - 12} height={H - 12} fill="none" stroke="#3f9a73" strokeWidth={2} strokeDasharray="6 5" />
          <g className="leaving" style={{ animationDelay: `${(700 + ((i * 37) % 60) * 18)}ms` }}><Carton kind={kindAt(x, y)} /></g>
        </g>
      ))}
    </>
  )
}

/** 480 places on the wall and 420 cartons: 30 by 16 on a wide screen, 20 by 24 on a phone. */
export function MissingSixty() {
  return (
    <div aria-hidden className="overflow-hidden">
      <svg viewBox={`0 0 ${30 * W} ${16 * H}`} preserveAspectRatio="none" className="hidden h-[max(32vw,min(42.2vw,100svh-14vw))] w-full md:block"><Wall id="wide" columns={30} rows={16} holes={sixty(8, 16, 2)} /></svg>
      <svg viewBox={`0 0 ${20 * W} ${24 * H}`} preserveAspectRatio="none" className="block aspect-[20/21] w-full md:hidden"><Wall id="tall" columns={20} rows={24} holes={sixty(3, 11, 6)} /></svg>
    </div>
  )
}

/** One row of cartons, for the top of the working screens. */
export function CartonRow() {
  return <svg aria-hidden width="100%" height={H} className="block"><defs><Block id="row" /></defs><rect width="100%" height={H} fill="url(#row)" /></svg>
}

/** Every number we changed, one tile each. The holes are the ones it did not notice. */
export function Noticed({ tried, caught }: { tried: number; caught: number }) {
  const columns = 87, rows = Math.ceil(tried / columns), missed = tried - caught
  return (
    <svg aria-hidden viewBox={`0 0 ${columns * W} ${rows * H * 1.3}`} preserveAspectRatio="none" className="block h-32 w-full sm:h-44">
      <g transform="scale(1 1.3)"><defs><Block id="tried" /></defs><rect width={columns * W} height={rows * H} fill="url(#tried)" />
        {Array.from({ length: missed }, (_, i) => <rect key={i} x={((i * 31 + 9) % columns) * W} y={((i * 5 + 2) % rows) * H} width={W} height={H} fill={CREAM} />)}
        {rows * columns > tried && <rect x={(columns - (rows * columns - tried)) * W} y={(rows - 1) * H} width={(rows * columns - tried) * W} height={H} fill={CREAM} />}
      </g>
    </svg>
  )
}
