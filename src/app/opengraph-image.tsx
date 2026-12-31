import { ImageResponse } from 'next/og'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Three strips of paper lined up on one red line. They say 480, 480 and 420.'

const strips = [['Order', '480', '#ffffff', 70], ['Invoice', '480', '#fbf0ae', 20], ['Packing list', '420', '#d3ebcd', 110]] as const

/** The picture shown when someone shares the link. */
export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#f6faf3', color: '#17352d', padding: 56, position: 'relative' }}>
      <div style={{ fontSize: 60, letterSpacing: -1.5 }}>Four shipping papers. Two disagree.</div>
      <div style={{ position: 'absolute', left: 797, top: 190, width: 6, height: 384, background: '#c61f17', display: 'flex' }} />
      {strips.map(([name, n, stock, left], i) => (
        <div key={name} style={{ position: 'absolute', top: 190 + i * 132, left: 56 + left, width: 1000, height: 112, background: stock, display: 'flex', alignItems: 'center', border: '1px solid #cbd8cd' }}>
          <div style={{ fontSize: 38, paddingLeft: 32, display: 'flex' }}>{name}</div>
          <div style={{ position: 'absolute', left: 744 - left - 62, width: 124, height: 72, top: 19, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 50, border: '5px solid #c61f17', borderRadius: 8, background: stock }}>{n}</div>
        </div>
      ))}
    </div>,
    size,
  )
}
