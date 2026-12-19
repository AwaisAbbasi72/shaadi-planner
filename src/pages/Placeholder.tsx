import { Link } from 'react-router'

export default function Placeholder({ title }: { title: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-bold tracking-tight text-maroon">{title}</h1>
      <p className="text-ink/70">Coming in the next build step.</p>
      <Link to="/" className="tap inline-flex min-h-11 items-center font-semibold text-maroon underline">
        Back home
      </Link>
    </main>
  )
}
