import type { Metadata } from 'next'
import Compliance152Landing from '../components/Compliance152Landing'
import Compliance152StructuredData from '../components/Compliance152StructuredData'
import { SEO_152 } from '../lib/complianceData'
import { OG_IMAGE, TWITTER_IMAGE } from '../lib/seo'
import { SITE_NAME } from '../lib/site'

export const metadata: Metadata = {
  title: SEO_152.title,
  description: SEO_152.description,
  alternates: { canonical: SEO_152.canonical },
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: SITE_NAME,
    title: SEO_152.title,
    description: SEO_152.description,
    url: SEO_152.canonical,
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: SEO_152.title,
    description: SEO_152.description,
    images: [TWITTER_IMAGE],
  },
}

export default function Audit152Page() {
  return (
    <>
      <Compliance152StructuredData />
      <Compliance152Landing />
    </>
  )
}
