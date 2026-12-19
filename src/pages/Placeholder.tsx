import { Link } from 'react-router'
import Backdrop from '../components/Backdrop'
import ShaadiCompanion from '../components/ShaadiCompanion'

export default function Placeholder({ title, message }: { title: string; message: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <Backdrop />
      <section className="surface flex w-full max-w-md flex-col items-center gap-4 rounded-[2rem] p-8 text-center">
        <ShaadiCompanion state="reassuring" size={112} eager say={message} bubble="bottom" />
        <h1 className="display text-4xl font-semibold text-maroon">{title}</h1>
        <Link to="/" className="tap btn-primary w-full">
          Back home
        </Link>
      </section>
    </main>
  )
}
