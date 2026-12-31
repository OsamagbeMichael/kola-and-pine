import Link from 'next/link'
import { Desk } from '@/components/desk'
import { OwnLines } from '@/components/own-lines'
import score from '@/data/score.json'
import { loadDesk } from '@/lib/desk'
import { marks, viewOf } from '@/lib/view'

export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string | string[] }> }) {
  const { s } = await searchParams
  const desk = await loadDesk()
  const crates = await marks(desk)
  const own = s === 'own'
  const slug = own ? 'own' : crates.find((c) => c.slug === s)?.slug ?? crates[0].slug
  const view = await viewOf(slug, desk)
  const { blind, changed } = score

  return (
    <>
      <header className="on-pine bg-pine text-white">
        <div className="wrap flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 pt-5">
          <p className="font-stencil text-3xl font-extrabold text-ochre">Kola &amp; Pine Imports</p>
          <p>This is a demo business I created. The system is real. Try it.</p>
        </div>
        <nav aria-label="Shipments" className="wrap mt-4 flex gap-2 overflow-x-auto pb-4 [scrollbar-color:#5d8374_transparent]">
          {crates.map((c) => (
            <Link key={c.slug} href={`/?s=${c.slug}`} scroll={false} aria-current={c.slug === slug ? 'page' : undefined}
              className="shrink-0 rounded-lg px-4 py-2 hover:bg-[#24503f] aria-[current]:bg-ochre aria-[current]:text-pine">
              <span className="block font-stencil text-2xl leading-tight font-bold">{c.mark}</span>
              <span className="block text-sm">{c.from}: {c.says.toLowerCase()}</span>
            </Link>
          ))}
          <Link href="/?s=own" scroll={false} aria-current={own ? 'page' : undefined} className="shrink-0 rounded-lg px-4 py-2 hover:bg-[#24503f] aria-[current]:bg-ochre aria-[current]:text-pine">
            <span className="block font-stencil text-2xl leading-tight font-bold">Your lines</span>
            <span className="block text-sm">Type an order and an invoice</span>
          </Link>
        </nav>
      </header>

      <main className="wrap pt-6 pb-16">
        {own && (
          <div className={view ? 'mb-12' : ''}>
            {!view && <h1 className="mb-6 text-2xl font-bold tracking-tight md:text-4xl">Type two papers and see what doesn’t agree</h1>}
            <OwnLines key={JSON.stringify(desk.own)} own={desk.own} />
            {view?.withoutAi && <p className="mt-4 max-w-[70ch]">The AI isn’t available right now. Names that are spelled the same were matched by code, and you decide the others.</p>}
          </div>
        )}
        {view && <Desk key={`${slug}${own ? JSON.stringify(desk.own) : ''}`} view={view} />}

        <div className="mt-20 grid gap-x-12 gap-y-12 border-t border-rule pt-12 lg:grid-cols-2">
          <section>
            <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
            <p className="mt-3 max-w-[68ch]">AI points at each number and says which names mean the same food. Code reads the numbers and does all the maths. When the AI isn’t sure about a name, it asks. It never says which paper is right.</p>
            {view && view.steps.length > 0 && (
              <details className="mt-4">
                <summary className="min-h-11 py-2 font-bold">What the AI did for this shipment</summary>
                <ul className="mt-1 grid gap-3">
                  {view.steps.map((step, i) => <li key={i}><span className="font-semibold">{step.what}.</span> {step.said}. <span className="text-soft">{step.when}, {step.who}.</span></li>)}
                </ul>
              </details>
            )}
            <p className="mt-4 max-w-[68ch]">The papers on this page are invented. They were scanned and read once, and that recording is what you see. Your changes are checked fresh each time.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold tracking-tight">How it was tested</h2>
            <ul className="mt-3 grid max-w-[68ch] list-disc gap-2 pl-5 marker:text-soft">
              <li>On {blind.papers} papers it had never seen, it found {blind.found} of {blind.planted} planted mistakes and raised {blind.falseAlarms || 'no'} false alarms.</li>
              <li>{blind.joins} times, a food had a different name on another paper. It matched {blind.joined} by itself, asked about {blind.askedOk}, and got {blind.wrong || 'none'} wrong.</li>
              <li>We changed {changed.tried} numbers, one at a time. It noticed {changed.caught}. The other {changed.tried - changed.caught} were on lines it had already marked as unreadable, or as missing from another paper.</li>
            </ul>
            <p className="mt-4 max-w-[68ch]">This is a small test on papers written by an AI, not by real suppliers.</p>
          </section>
          <section className="lg:col-span-2">
            <h2 className="text-2xl font-bold tracking-tight">Why it matters in Canada</h2>
            <p className="mt-3 max-w-[68ch]">An importer who has reason to believe a customs declaration is wrong has <a className="font-semibold underline" href="https://www.cbsa-asfc.gc.ca/import/guide-7-eng.html">90 days to correct it</a>. This demo compares papers only. It doesn’t file anything or give customs advice, so ask a customs broker.</p>
          </section>
        </div>
      </main>
      <footer className="wrap border-t border-rule py-6 text-soft">A Bytes and Blueprints demo.</footer>
    </>
  )
}
