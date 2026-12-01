export type TopicPosition = { slug: string; top: number }

// Picks the topic the reader is in: the last section whose top has scrolled past
// the reading line. At the very bottom of the page the last topic wins, because a
// short final section may never reach the line.
export function currentTopicSlug(sections: TopicPosition[], line: number, atBottom: boolean): string | null {
  if (sections.length === 0) return null
  if (atBottom) return sections[sections.length - 1].slug
  let current: string | null = null
  for (const section of sections) {
    if (section.top > line) break
    current = section.slug
  }
  return current
}
