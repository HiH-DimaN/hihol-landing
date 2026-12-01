import type { Metadata } from 'next'
import AiFaqPage from '../../components/AiFaqPage'
import AiFaqStructuredData from '../../components/AiFaqStructuredData'
import { AI_FAQ_SEO } from '../../lib/aiData'
import { OG_IMAGE, TWITTER_IMAGE } from '../../lib/seo'
import { SITE_NAME } from '../../lib/site'

export const metadata: Metadata = {
  title: AI_FAQ_SEO.title,
  description: AI_FAQ_SEO.description,
  alternates: { canonical: AI_FAQ_SEO.canonical },
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: SITE_NAME,
    title: AI_FAQ_SEO.title,
    description: AI_FAQ_SEO.description,
    url: AI_FAQ_SEO.canonical,
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: AI_FAQ_SEO.title,
    description: AI_FAQ_SEO.description,
    images: [TWITTER_IMAGE],
  },
}

export default function Page() {
  return (
    <>
      <AiFaqStructuredData />
      <AiFaqPage />
    </>
  )
}
