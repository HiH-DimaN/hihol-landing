import { EMAIL } from '../lib/site'
import TrackedLink from './TrackedLink'

const QUESTIONS = [
  'какой процесс отнимает время и как часто он повторяется;',
  'в каких системах он идёт сейчас;',
  'какой результат нужен.',
]

// Shown instead of a lead form where the forms are switched off (app/lib/leadForms.ts).
export default function DirectContact({ telegramHref, goalName }: { telegramHref: string; goalName: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-sm sm:p-8">
      <h2 className="text-2xl font-semibold">Напишите напрямую</h2>
      <p className="mt-4 leading-relaxed text-[var(--text-muted)]">Для предварительного разбора хватит короткого сообщения:</p>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-[var(--text-muted)]">
        {QUESTIONS.map((item) => <li key={item}>{item}</li>)}
      </ul>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <TrackedLink href={telegramHref} target="_blank" rel="noopener noreferrer" goalName={goalName} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--accent)] px-6 font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-strong)]">Написать в Telegram</TrackedLink>
        <a href={`mailto:${EMAIL}`} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--border)] px-6 font-semibold hover:border-[var(--accent-text)]">{EMAIL}</a>
      </div>
      <p className="mt-5 text-sm leading-relaxed text-[var(--text-muted)]">Не присылайте персональные данные клиентов, пароли и конфиденциальные документы.</p>
    </div>
  )
}
