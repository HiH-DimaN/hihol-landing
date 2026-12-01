import { AI_FAQ_SEO, AI_SEO } from '../lib/aiData'
import { faqTopics } from '../lib/faqs'

export default function AiFaqStructuredData() {
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'AI-решения', item: AI_SEO.canonical },
      { '@type': 'ListItem', position: 2, name: 'FAQ', item: AI_FAQ_SEO.canonical },
    ],
  }
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqTopics.flatMap((topic) =>
      topic.items.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    ),
  }
  return (
    <>
      {[breadcrumbSchema, faqSchema].map((schema) => (
        <script key={schema['@type']} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      ))}
    </>
  )
}
