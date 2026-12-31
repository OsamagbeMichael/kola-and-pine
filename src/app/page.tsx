import Link from 'next/link'
import { CartonRow, MissingSixty, Noticed } from '@/components/cartons'
import { Desk } from '@/components/desk'
import { OwnLines } from '@/components/own-lines'
import score from '@/data/score.json'
import { loadDesk } from '@/lib/desk'
import { marks, viewOf, type StepView } from '@/lib/view'

export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string | string[] }> }) {
  const { s } = await searchParams
  const desk = await loadDesk()
  const crates = await marks(desk)
  if (s === undefined) return <Poster />
  const own = s === 'own'
  const slug = own ? 'own' : crates.find((c) => c.slug === s)?.slug ?? crates[0].slug
  const view = await viewOf(slug, desk)
  const tab = 'shrink-0 bg-pine px-4 py-3 text-cream hover:bg-[#17573f] aria-[current]:bg-gold aria-[current]:text-pine'

  return (
    <>
      <header className="on-pine bg-pine text-cream">
        <CartonRow />
        <div className="wrap flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 py-4">
          <Link href="/" className="font-stencil text-4xl leading-none font-black text-gold">KOLA &amp; PINE</Link>
          <p>This is a demo business I created. The system is real. Try it.</p>
        </div>
        <nav aria-label="Shipments" className="wrap flex overflow-x-auto [scrollbar-color:#5d8374_transparent]">
          {crates.map((c) => (
            <Link key={c.slug} href={`/?s=${c.slug}`} scroll={false} aria-current={c.slug === slug ? 'page' : undefined} className={tab}>
              <span className="block font-stencil text-3xl leading-none font-black">{c.mark}</span>
              <span className="mt-1 block text-sm font-medium">{c.from}: {c.says.toLowerCase()}</span>
            </Link>
          ))}
          <Link href="/?s=own" scroll={false} aria-current={own ? 'page' : undefined} className={tab}>
            <span className="block font-stencil text-3xl leading-none font-black uppercase">Your lines</span>
            <span className="mt-1 block text-sm font-medium">Type an order and an invoice</span>
          </Link>
        </nav>
      </header>

      <main>
        {own && (
          <div className="bg-cream"><div className="wrap py-10">
            {!view && <h1 className="shout mb-8 text-4xl md:text-6xl">Type two papers and see what doesn’t agree</h1>}
            <OwnLines key={JSON.stringify(desk.own)} own={desk.own} />
            {view?.withoutAi && <p className="mt-4 max-w-[70ch]">The AI isn’t available right now. Names that are spelled the same were matched by code, and you decide the others.</p>}
          </div></div>
        )}
        {view && <Desk key={`${slug}${own ? JSON.stringify(desk.own) : ''}`} view={view} />}

        <About steps={view?.steps ?? []} />
      </main>
      <Foot />
    </>
  )
}

/** The first screen: a wall with room for 480 cartons and 60 of them missing. */
function Poster() {
  return (
    <>
      <main>
        <MissingSixty />
        <div className="bg-cream">
          <div className="wrap flex flex-col gap-x-10 gap-y-5 py-6 md:flex-row md:items-end md:justify-between md:py-[1.6vw]">
            <div>
              <h1 className="shout text-[3.1rem] md:text-[clamp(2.2rem,4.6vw,4.4rem)]">You’re billed for 480. They packed 420.</h1>
              <p className="mt-2 text-lg font-medium md:text-[max(1rem,1.55vw)]">Order K&amp;P 2210, shelled egusi, Lagos. The gap is worth US$3,120.</p>
              <p className="mt-1 font-semibold">This is a demo business I created. The system is real. Try it.</p>
            </div>
            <Link href="/?s=2210" className="btn btn-main min-h-14 shrink-0 px-7 text-xl">Find the 60 cartons</Link>
          </div>
        </div>
        <About steps={[]} />
      </main>
      <Foot />
    </>
  )
}

const Foot = () => <footer className="bg-pine text-cream"><p className="wrap py-8">Kola &amp; Pine Imports is invented, and nothing is really sent. A Bytes and Blueprints demo.</p></footer>

function About({ steps }: { steps: StepView[] }) {
  const { blind, changed } = score
  return (
    <>
      <section className="on-pine bg-pine text-cream">
        <div className="wrap grid gap-x-16 gap-y-12 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <h2 className="shout text-5xl text-gold md:text-7xl">How it works</h2>
            <p className="mt-6 max-w-[60ch] text-lg">AI points at each number and says which names mean the same food. Code reads the numbers and does all the maths. When the AI isn’t sure about a name, it asks. It never says which paper is right.</p>
            {steps.length > 0 && (
              <details className="mt-4">
                <summary className="min-h-11 py-2 font-bold">What the AI did for this shipment</summary>
                <ul className="mt-1 grid gap-3">
                  {steps.map((step, i) => <li key={i}><span className="font-semibold">{step.what}.</span> {step.said}. {step.when}, {step.who}.</li>)}
                </ul>
              </details>
            )}
            <p className="mt-4 max-w-[60ch] text-lg">The papers on this page are invented. They were scanned and read once, and that recording is what you see. Your changes are checked fresh each time.</p>
          </div>
          <div>
            <h2 className="shout text-5xl text-gold md:text-7xl">Why it matters in Canada</h2>
            <p className="mt-6 max-w-[60ch] text-lg">An importer who has reason to believe a customs declaration is wrong has <a className="font-semibold underline" href="https://www.cbsa-asfc.gc.ca/import/guide-7-eng.html">90 days to correct it</a>. This demo compares papers only. It doesn’t file anything or give customs advice, so ask a customs broker.</p>
          </div>
        </div>
      </section>
      <section className="bg-cream">
        <Noticed tried={changed.tried} caught={changed.caught} />
        <div className="wrap py-12 lg:py-20">
          <h2 className="shout text-5xl md:text-7xl">We changed {changed.tried} numbers. It noticed {changed.caught}.</h2>
          <div className="mt-8 grid gap-x-12 gap-y-6 text-lg md:grid-cols-3">
            <p>One tile is one number, changed on its own. The {changed.tried - changed.caught} holes were on lines it had already marked as unreadable, or as missing from another paper.</p>
            <p>On {blind.papers} papers it had never seen, it found {blind.found} of {blind.planted} planted mistakes and raised {blind.falseAlarms || 'no'} false alarms.</p>
            <p>{blind.joins} times, a food had a different name on another paper. It matched {blind.joined} by itself, asked about {blind.askedOk}, and got {blind.wrong || 'none'} wrong.</p>
          </div>
          <p className="mt-6 text-lg">This is a small test on papers written by an AI, not by real suppliers.</p>
        </div>
      </section>
    </>
  )
}
