import Link from 'next/link'
import { LEAD_FORMS_ENABLED } from '../../lib/leadForms'
import { AI_FAQ } from '../../lib/aiData'
import { aiIntakeHref } from '../../lib/aiIntakeData'
import { TELEGRAM_URL } from '../../lib/site'
import TrackedLink from '../TrackedLink'
import AiFaqItem from './AiFaqItem'
import AiSectionHeading from './AiSectionHeading'

export function AiPrivacyBridge() {
  return (
    <section className="mx-auto max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
      <div className="grid gap-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div><p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">Privacy-aware AI</p><h2 className="mt-3 text-3xl font-semibold">Маршрут данных проектируется вместе с автоматизацией</h2></div>
        <div><p className="leading-relaxed text-[var(--text-muted)]">Фиксируем источники данных, внешние сервисы, доступы, журналы и точки передачи человеку. Это не заменяет юридическую оценку, но делает технический контур наблюдаемым.</p><Link href="/" className="mt-5 inline-flex font-semibold text-[var(--accent-text)] underline underline-offset-4">Проверка сайта и интеграций по 152-ФЗ →</Link></div>
      </div>
    </section>
  )
}
export function AiFaq() {
  return (
    <section id="faq-ai" className="mx-auto max-w-[1120px] px-4 pb-16 sm:px-6 sm:pb-20">
      <AiSectionHeading eyebrow="FAQ" title="Вопросы до старта" />
      <div className="mt-8 grid gap-3 lg:grid-cols-2 lg:items-start">
        {AI_FAQ.map((item) => <AiFaqItem key={item.q} item={item} />)}
      </div>
      <Link href="/ai/faq" className="mt-6 inline-flex font-semibold text-[var(--accent-text)] underline underline-offset-4">Все вопросы →</Link>
    </section>
  )
}

export function AiFinalCta() {
  return (
    <section id="contacts-ai" className="ai-final-panel px-4 py-16 text-white sm:px-6 sm:py-20">
      <div className="mx-auto max-w-4xl text-center"><p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-200">Первый шаг</p><h2 className="mt-3 text-balance text-3xl font-semibold sm:text-5xl">Разберём один процесс и определим границы пилота</h2><p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">{LEAD_FORMS_ENABLED ? 'Структурированная анкета соберёт данные для карты процесса, возможного первого контура и предварительного диапазона бюджета.' : 'Опишите процесс в Telegram или по почте: определим возможный первый контур и предварительный диапазон бюджета.'}</p><div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row"><TrackedLink href={aiIntakeHref('ai_final')} goalName="ai_final_diagnostic" className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-[var(--accent)] px-7 font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-strong)]">Получить предварительный разбор</TrackedLink><TrackedLink href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" goalName="ai_final_telegram" className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-white/20 px-7 font-semibold hover:bg-white/10">Написать в Telegram</TrackedLink></div></div>
    </section>
  )
}
