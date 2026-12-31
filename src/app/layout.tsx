import type { Metadata, Viewport } from 'next'
import { Archivo, Big_Shoulders_Stencil } from 'next/font/google'
import './globals.css'

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], variable: '--font-archivo' })
const stencil = Big_Shoulders_Stencil({ subsets: ['latin'], weight: ['700', '900'], variable: '--font-big-shoulders' })

export const metadata: Metadata = {
  title: 'Kola & Pine Imports: shipping paper check demo',
  description: 'A demo with an invented importer. Four shipping papers are read, lined up and compared, and the numbers that disagree are marked.',
}
export const viewport: Viewport = { themeColor: '#0b3a2a' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={`${archivo.variable} ${stencil.variable}`}>
      <body>{children}</body>
    </html>
  )
}
