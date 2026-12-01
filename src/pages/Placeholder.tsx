import { Construction } from 'lucide-react'

export default function Placeholder({ title }: { title: string }) {
  return (
    <div>
      <h1 className="font-display text-3xl font-bold">{title}</h1>
      <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl p-16 text-muted glass">
        <Construction className="size-8 text-brand" />
        <p>Coming up next in the build plan.</p>
      </div>
    </div>
  )
}
