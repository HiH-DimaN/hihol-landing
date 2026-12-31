import Link from 'next/link'
import { LEAD_FORMS_ENABLED } from '../lib/leadForms'
import { nichePages } from '../lib/nichePages'
import {
  TRADE_CASE,
  TRADE_CASE_PDF_HREF,
  TRADE_FAQ,
  TRADE_GOALS,
  TRADE_HERO,
  TRADE_METHOD,
  TRADE_NAV,
  TRADE_ONE_OFF,
  TRADE_PAINS,
  TRADE_RETAINER,
  TRADE_STEPS,
  TRADE_TELEGRAM_HREF,
} from '../lib/tradeHomeData'
import { AuthorSection, FaqSection } from './NicheLandingPage'
import DirectContact from './DirectContact'
import SiteFooter from './SiteFooter'
import TrackedLink from './TrackedLink'
import TradeLeadForm from './trade/TradeLeadForm'
import TradeStructuredData from './trade/TradeStructuredData'

const primaryButton =
  'inline-flex min-h-[52px] items-center justify-center rounded-xl bg-[var(--accent)] px-6 font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-strong)]'
const ghostButton =
  'inline-flex min-h-[52px] items-center justify-center rounded-xl border border-white/20 px-6 font-semibold hover:bg-white/10'

function TradeHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[color:color-mix(in_srgb,var(--bg)_95%,transparent)] backdrop-blur-sm">
      <nav className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="text-lg font-bold tracking-tight text-[var(--text)]">HIHOL</Link>
        <div className="hidden items-center gap-6 lg:flex">
          {TRADE_NAV.map((item) => (
            <a key={item.href} href={item.href} className="text-sm text-[var(--text-muted)] hover:text-[var(--text)]">{item.label}</a>
          ))}
        </div>
        <a href="#contact" className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-strong)]">
          Разобрать процесс
        </a>
      </nav>
    </header>
  )
}

function CaseFigures({ compact = false }: { compact?: boolean }) {
  return (
    <dl className={compact ? 'grid grid-cols-3 gap-2 sm:gap-4' : 'grid gap-5 sm:grid-cols-3'}>
      {TRADE_CASE.figures.map((item) => (
        <div
          key={item.value}
          className={compact ? 'rounded-xl border border-white/15 bg-white/[0.07] p-2 sm:p-5' : 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6'}
        >
          <dt className={compact ? 'text-base font-semibold leading-tight text-teal-200 sm:text-2xl sm:whitespace-nowrap lg:text-3xl' : 'text-3xl font-semibold text-[var(--accent-text)]'}>{item.value}</dt>
          <dd className={compact ? 'mt-1 text-xs leading-snug text-slate-300 sm:text-sm' : 'mt-3 text-sm leading-relaxed text-[var(--text-muted)]'}>{item.label}</dd>
        </div>
      ))}
    </dl>
  )
}

function Hero() {
  return (
    <section id="hero" className="ai-home-hero relative overflow-hidden px-4 py-6 text-white sm:px-6 sm:py-20">
      <div className="compliance-home-grid absolute inset-0 opacity-30" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1120px]">
        <p className="hidden text-xs font-semibold uppercase tracking-[0.18em] text-teal-200 sm:block">{TRADE_HERO.eyebrow}</p>
        <h1 className="text-balance text-3xl font-semibold leading-[1.08] sm:mt-4 md:text-6xl">{TRADE_HERO.h1}</h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-300 sm:mt-6 md:text-xl">{TRADE_HERO.lead}</p>
        <div className="mt-6 max-w-3xl">
          <CaseFigures compact />
          <p className="mt-2 text-xs leading-snug text-slate-400">{TRADE_CASE.client}</p>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <TrackedLink href={TRADE_TELEGRAM_HREF} target="_blank" rel="noopener noreferrer" goalName={TRADE_GOALS.heroTelegram} className={primaryButton}><span className="text-center">{TRADE_HERO.telegramLabel}</span></TrackedLink>
          <TrackedLink href={TRADE_CASE_PDF_HREF} download goalName={TRADE_GOALS.pdfDownload} className={ghostButton}>{TRADE_HERO.pdfLabel}</TrackedLink>
        </div>
      </div>
    </section>
  )
}

function Pains() {
  return (
    <section id="pains" className="px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1120px]">
      <h2 className="text-3xl font-semibold md:text-4xl">Где теряются часы</h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {TRADE_PAINS.map((pain) => (
          <li key={pain} className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 leading-relaxed text-[var(--text-muted)]">
            <span aria-hidden="true" className="font-semibold text-[var(--accent-text)]">—</span>
            <span>{pain}</span>
          </li>
        ))}
      </ul>
      </div>
    </section>
  )
}

function Case() {
  return (
    <section id="case" className="border-y border-[var(--border)] bg-[var(--surface-2)] px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1120px]">
        <h2 className="text-3xl font-semibold md:text-4xl">Кейс в цифрах</h2>
        <p className="mt-5 max-w-3xl text-lg font-semibold leading-relaxed">{TRADE_CASE.client}</p>
        <p className="mt-3 max-w-3xl leading-relaxed text-[var(--text-muted)]">{TRADE_CASE.role}</p>
        <div className="mt-8"><CaseFigures /></div>
        <p className="mt-6 text-sm text-[var(--text-muted)]">{TRADE_CASE.note}</p>
        <TrackedLink href={TRADE_CASE_PDF_HREF} download goalName={TRADE_GOALS.pdfDownload} className="mt-4 inline-flex min-h-[44px] items-center font-semibold text-[var(--accent-text)] hover:underline">
          {TRADE_HERO.pdfLabel} →
        </TrackedLink>
      </div>
    </section>
  )
}

function HowWeWork() {
  return (
    <section id="how" className="scroll-mt-16 px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1120px]">
      <h2 className="text-3xl font-semibold md:text-4xl">Как внедряю автоматизацию</h2>
      <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        {TRADE_METHOD.map(([title, detail], index) => (
          <li key={title} className="border-t border-[var(--border)] pt-4">
            <span className="text-sm font-semibold text-[var(--accent-text)]">0{index + 1}</span>
            <h3 className="mt-2 text-lg font-semibold">{title}</h3>
            <p className="mt-2 leading-relaxed text-[var(--text-muted)]">{detail}</p>
          </li>
        ))}
      </ol>
      <h2 className="mt-14 text-3xl font-semibold md:text-4xl">Как работаю</h2>
      <ol className="mt-8 grid gap-5 lg:grid-cols-3">
        {TRADE_STEPS.map((step, index) => (
          <li key={step.name} className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="text-sm font-semibold text-[var(--accent-text)]">Шаг {index + 1}</p>
            <h3 className="mt-2 text-xl font-semibold">{step.name}</h3>
            <p className="mt-4 text-2xl font-semibold">{step.price}</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{step.terms}</p>
            <p className="mt-4 leading-relaxed text-[var(--text-muted)]">{step.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-6 leading-relaxed text-[var(--text-muted)]">{TRADE_ONE_OFF.text}</p>
      </div>
    </section>
  )
}

function Retainer() {
  return (
    <section id="retainer" className="border-y border-[var(--border)] bg-[var(--surface-2)] px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1120px]">
        <h2 className="text-3xl font-semibold md:text-4xl">{TRADE_RETAINER.title}</h2>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {TRADE_RETAINER.items.map((item) => (
            <li key={item} className="flex gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 leading-relaxed">
              <span aria-hidden="true" className="font-semibold text-[var(--accent-text)]">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Contact() {
  return (
    <section id="contact" className="ai-final-panel px-4 py-16 text-white sm:px-6 sm:py-20">
      <div className="mx-auto grid max-w-[1120px] gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <div>
          <h2 className="text-balance text-3xl font-semibold md:text-5xl">Начнём с разбора процесса</h2>
          <p className="mt-6 text-lg leading-relaxed text-slate-300">30 минут, бесплатно. Напишите в Telegram, какой процесс отнимает больше всего времени, — предложу время для созвона.</p>
          <TrackedLink href={TRADE_TELEGRAM_HREF} target="_blank" rel="noopener noreferrer" goalName={TRADE_GOALS.footerTelegram} className={`${primaryButton} mt-8`}><span className="text-center">{TRADE_HERO.telegramLabel}</span></TrackedLink>
          <p className="mt-6 text-sm leading-relaxed text-slate-400">{LEAD_FORMS_ENABLED ? 'Не пользуетесь Telegram? Оставьте короткую заявку — отвечу по указанному контакту.' : 'Не пользуетесь Telegram? Напишите на почту — отвечу письмом.'}</p>
        </div>
        {LEAD_FORMS_ENABLED ? <TradeLeadForm /> : <DirectContact telegramHref={TRADE_TELEGRAM_HREF} goalName={TRADE_GOALS.footerTelegram} />}
      </div>
    </section>
  )
}

export default function TradeHomePage() {
  return (
    <div className="compliance-theme compliance-home ai-home min-h-screen">
      <TradeHeader />
      <main>
        <TradeStructuredData />
        <Hero />
        <Pains />
        <Case />
        <HowWeWork />
        <Retainer />
        <AuthorSection id="author" author={nichePages.tradeAutomation.author} />
        <FaqSection id="faq" faq={TRADE_FAQ} />
        <Contact />
      </main>
      <SiteFooter direction="trade" />
    </div>
  )
}
