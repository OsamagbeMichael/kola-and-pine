'use client'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap pt-14">
      <h1 className="text-4xl font-bold tracking-tight">The papers could not be opened</h1>
      <p className="mt-3 text-lg">Wait a few seconds and try again.</p>
      <button type="button" className="btn btn-main mt-6" onClick={reset}>Try again</button>
    </main>
  )
}
