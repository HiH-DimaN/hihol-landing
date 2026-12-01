'use client'

import { useEffect, useState } from 'react'
import { currentTopicSlug } from '../../lib/faqToc'

type TocTopic = { slug: string; label: string; count: number }

// Reading line in px from the viewport top: a bit below the 96px anchor offset (scroll-mt-24).
const READING_LINE = 120

// Desktop table of contents. Server-rendered as plain anchors; once hydrated it
// marks the topic currently being read with aria-current.
export default function AiFaqToc({ topics }: { topics: TocTopic[] }) {
  const [current, setCurrent] = useState<string | null>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const positions = topics.flatMap(({ slug }) => {
        const section = document.getElementById(slug)
        return section ? [{ slug, top: section.getBoundingClientRect().top }] : []
      })
      const root = document.documentElement
      const atBottom = window.innerHeight + window.scrollY >= root.scrollHeight - 2
      setCurrent(currentTopicSlug(positions, READING_LINE, atBottom))
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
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
