'use client'

import { useEffect, useState } from 'react'
import { currentTopicSlug } from '../../lib/faqToc'

type TocTopic = { slug: string; label: string; count: number }

// The reading line sits this far below a section's anchor offset (its scroll-margin-top),
// so a topic opened from its TOC link is current right away at any font size.
const LINE_SLACK = 24
const DESKTOP = '(min-width: 1024px)'

// Desktop table of contents. Server-rendered as plain anchors; once hydrated it
// marks the topic currently being read with aria-current.
export default function AiFaqToc({ topics }: { topics: TocTopic[] }) {
  const [current, setCurrent] = useState<string | null>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const sections = topics.flatMap(({ slug }) => {
        const section = document.getElementById(slug)
        return section ? [{ slug, section }] : []
      })
      if (sections.length === 0) return
      const line = parseFloat(getComputedStyle(sections[0].section).scrollMarginTop) + LINE_SLACK
      const positions = sections.map(({ slug, section }) => ({ slug, top: section.getBoundingClientRect().top }))
      const root = document.documentElement
      const atBottom = window.innerHeight + window.scrollY >= root.scrollHeight - 2
      setCurrent(currentTopicSlug(positions, line, atBottom))
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    // The TOC only shows on desktop: measure sections only while it is visible.
    const desktop = window.matchMedia(DESKTOP)
    const listen = () => {
      if (desktop.matches) {
        update()
        window.addEventListener('scroll', schedule, { passive: true })
        window.addEventListener('resize', schedule)
      } else {
        window.removeEventListener('scroll', schedule)
        window.removeEventListener('resize', schedule)
      }
    }
    listen()
    desktop.addEventListener('change', listen)
    return () => {
      desktop.removeEventListener('change', listen)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [topics])

  return (
    <nav aria-label="Оглавление" className="hidden lg:block">
      <div className="sticky top-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">Темы</p>
        {topics.map((topic) => {
          const isCurrent = current === topic.slug
          return (
            <a
              key={topic.slug}
              href={`#${topic.slug}`}
              aria-current={isCurrent ? 'location' : undefined}
              className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-[var(--surface-2)] ${
                isCurrent ? 'bg-[var(--surface-2)] font-semibold text-[var(--accent-text)]' : 'text-[var(--text)]'
              }`}
            >
              <span>{topic.label}</span>
              <span className="text-[var(--text-muted)]">{topic.count}</span>
            </a>
          )
        })}
      </div>
    </nav>
  )
}
