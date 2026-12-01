import type { Faq } from '../../lib/faqs'

export default function AiFaqItem({ item }: { item: Faq }) {
  return (
    <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 p-5 font-semibold [&::-webkit-details-marker]:hidden">
        <span>{item.q}</span>
        <span aria-hidden="true" className="text-2xl text-[var(--accent-text)] transition group-open:rotate-45">+</span>
      </summary>
      <div className="border-t border-[var(--border)] px-5 pb-5 pt-4 leading-relaxed text-[var(--text-muted)]">{item.a}</div>
    </details>
  )
}
