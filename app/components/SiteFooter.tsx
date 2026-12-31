import Link from 'next/link'
import { LEAD_FORMS_ENABLED } from '../lib/leadForms'
import { nichePageList } from '../lib/nichePages'
import { EMAIL, TELEGRAM_CHANNEL_URL, TELEGRAM_URL } from '../lib/site'
import { TRADE_GOALS, TRADE_TELEGRAM_HREF } from '../lib/tradeHomeData'
import ContactIcon from './ContactIcon'
import TrackedLink from './TrackedLink'

const PRIVACY_HREF = '/politika-obrabotki-personalnyh-dannyh'

type Variant = 'light' | 'dark'
type Direction = 'compliance' | 'ai' | 'trade' | 'neutral'

// Services that left the home page's main menu stay reachable from every page here.
// A niche whose canonical points elsewhere (the old trade page) is not listed.
const OTHER_SERVICES = [
  { label: 'Автоматизация для торговых компаний', href: '/' },
  { label: 'Проверка 152-ФЗ', href: '/audit-152-fz' },
  { label: 'AI-решения', href: '/ai' },
  ...nichePageList.filter((page) => !page.canonical).map((page) => ({ label: page.title, href: `/${page.slug}` })),
]

const styles: Record<Variant, { footer: string; muted: string; link: string; privacy: string }> = {
  light: {
    footer: 'border-t border-[color:var(--site-line)] bg-[var(--site-paper)] px-5 py-8 text-[var(--site-ink)] sm:px-8',
    muted: 'text-[var(--site-muted)]',
    link: 'inline-flex items-center gap-2 font-semibold hover:text-[var(--accent-text)]',
    privacy: 'font-semibold underline underline-offset-4 hover:text-[var(--accent-text)]',
  },
  dark: {
    footer: 'border-t border-white/10 bg-[#0b1712] px-5 py-8 text-white sm:px-8',
    muted: 'text-slate-400',
    link: 'inline-flex items-center gap-2 font-semibold hover:text-emerald-200',
    privacy: 'font-semibold underline underline-offset-4 hover:text-emerald-200',
  },
}

const content: Record<Direction, { description: string; note: string }> = {
  compliance: {
    description: 'Технический аудит сайтов, форм, cookie, аналитики, чат-ботов и маршрутов персональных данных по 152-ФЗ.',
    note: 'Аудит носит характер технического экспертного заключения и не является юридической консультацией.',
  },
  ai: {
    description: 'AI-ассистенты, RAG, CRM-интеграции, Telegram Mini Apps, голосовые сценарии и автоматизация процессов.',
    note: 'Объём, этапы, критерии приёмки, права на код и порядок поддержки фиксируются до начала проекта.',
  },
  trade: {
    description: 'Автоматизация закупок и учёта для торговых компаний: счета, заказы, сверки, отчёты маркетплейсов. Пилот, затем постоянная разработка.',
    note: 'Объём пилота, цена, условия постоянной разработки и права на код фиксируются до начала работ. Яндекс.Метрика загружается только после явного согласия в cookie-баннере.',
  },
  neutral: {
    description: 'HIHOL объединяет технический аудит цифровых контуров и разработку AI-автоматизации для бизнеса.',
    note: LEAD_FORMS_ENABLED
      ? 'Собственная AI-диагностика собирает только данные обращения. Яндекс.Метрика загружается только после явного согласия в cookie-баннере.'
      : 'Заявки принимаются в Telegram и по почте, форм на сайте нет. Яндекс.Метрика загружается только после явного согласия в cookie-баннере.',
  },
}

export default function SiteFooter({
  variant = 'light',
  direction = 'neutral',
}: {
  variant?: Variant
  direction?: Direction
}) {
  const s = styles[variant]
  const copy = content[direction]
  const year = new Date().getFullYear()
  return (
    <footer className={s.footer}>
      <div className="mx-auto grid max-w-7xl gap-6 text-sm md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1fr] lg:items-start">
        <div>
          <p className="text-base font-semibold">HIHOL · Дмитрий Хихол</p>
          <p className={`mt-2 max-w-xl leading-relaxed ${s.muted}`}>{copy.description}</p>
        </div>
        <div className={`grid gap-2 ${s.muted}`}>
          <p>Работаю удалённо по РФ и с русскоязычными командами.</p>
          <p>Самозанятый · НПД · ИНН 683306354810.</p>
          <p>Договор, NDA, реквизиты и чек НПД — по проекту.</p>
        </div>
        <nav aria-label="Другие услуги" className="grid content-start gap-2">
          <p className="font-semibold">Другие услуги</p>
          {OTHER_SERVICES.map((item) => (
            <Link key={item.href} href={item.href} className={`${s.muted} underline-offset-4 hover:underline`}>{item.label}</Link>
          ))}
        </nav>
        <div className="grid gap-2 lg:justify-items-end">
          {direction === 'trade'
            ? <TrackedLink href={TRADE_TELEGRAM_HREF} target="_blank" rel="noopener noreferrer" goalName={TRADE_GOALS.footerTelegram} className={s.link}><ContactIcon type="telegram" />Telegram</TrackedLink>
            : <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={s.link}><ContactIcon type="telegram" />Telegram</a>}
          <a href={TELEGRAM_CHANNEL_URL} target="_blank" rel="noopener noreferrer" className={s.link}><ContactIcon type="telegram" />Telegram-канал</a>
          <a href={`mailto:${EMAIL}`} className={s.link}><ContactIcon type="email" />{EMAIL}</a>
          <Link href="/ai/faq" className={s.link}>FAQ</Link>
          <Link href={PRIVACY_HREF} className={s.privacy}>Политика обработки данных</Link>
        </div>
      </div>
      <div className={`mx-auto mt-6 grid max-w-7xl gap-2 text-xs leading-relaxed ${s.muted}`}>
        <p>{copy.note}</p>
        <p>© {year} HIHOL</p>
      </div>
    </footer>
  )
}
