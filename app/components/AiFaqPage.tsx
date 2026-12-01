import { faqTopics, faqTopicsTotal } from '../lib/faqs'
import SiteFooter from './SiteFooter'
import AiFaqItem from './ai/AiFaqItem'
import AiHeader from './ai/AiHeader'
import { AiFinalCta } from './ai/AiPrivacyFaq'

// Server-rendered: topic links are plain anchors and answers are <details>,
// so the page works fully without JavaScript.
export default function AiFaqPage() {
  return (
    <div className="compliance-theme compliance-home ai-home min-h-screen">
      <AiHeader linkSectionsToHub />
      <main>
        <div className="mx-auto max-w-[1120px] px-4 pt-12 sm:px-6 sm:pt-16">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
            FAQ · {faqTopicsTotal} вопросов
          </p>
          <h1 className="mt-3 text-balance text-4xl font-semibold leading-tight sm:text-5xl">Вопросы об AI-автоматизации</h1>
        </div>

        <nav
          aria-label="Темы вопросов"
          className="sticky top-16 z-30 mt-8 border-y border-[var(--border)] bg-[var(--bg)] backdrop-blur-sm lg:hidden"
        >
          <div className="flex gap-2 overflow-x-auto px-4 py-3 sm:px-6">
            {faqTopics.map((topic) => (
              <a
                key={topic.slug}
                href={`#${topic.slug}`}
                className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                {topic.label}
              </a>
            ))}
          </div>
        </nav>

        <div className="mx-auto grid max-w-[1120px] gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:py-12">
          <nav aria-label="Оглавление" className="hidden lg:block">
            <div className="sticky top-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">Темы</p>
              {faqTopics.map((topic) => (
                <a
                  key={topic.slug}
                  href={`#${topic.slug}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-[var(--text)] hover:bg-[var(--surface-2)]"
                >
                  <span>{topic.label}</span>
                  <span className="text-[var(--text-muted)]">{topic.items.length}</span>
                </a>
              ))}
            </div>
          </nav>

          <div className="min-w-0">
            {faqTopics.map((topic) => (
              <section key={topic.slug} id={topic.slug} className="mb-12 scroll-mt-36 last:mb-0 lg:scroll-mt-24">
                <h2 className="mb-4 text-2xl font-semibold">{topic.label}</h2>
                <div className="grid gap-3">
                  {topic.items.map((item) => (
                    <AiFaqItem key={item.q} item={item} />
                  ))}
                </div>
                {topic.seeAlso && (
                  <p className="mt-4 text-[var(--text-muted)]">
                    {topic.seeAlso.lead}{' '}
                    {topic.seeAlso.slugs.map((slug, i) => (
                      <span key={slug}>
                        {i > 0 && ' и '}
                        <a href={`#${slug}`} className="font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline">
                          {faqTopics.find((t) => t.slug === slug)?.label}
                        </a>
                      </span>
                    ))}
                    .
                  </p>
                )}
              </section>
            ))}
          </div>
        </div>

        <AiFinalCta />
      </main>
      <SiteFooter direction="ai" />
    </div>
  )
}
