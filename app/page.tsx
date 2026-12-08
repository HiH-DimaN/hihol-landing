import type { Metadata } from 'next'
import TradeHomePage from './components/TradeHomePage'
import { TRADE_SEO } from './lib/tradeHomeData'
import { SITE_NAME } from './lib/site'

export const metadata: Metadata = {
  title: TRADE_SEO.title,
  description: TRADE_SEO.description,
  alternates: { canonical: TRADE_SEO.canonical },
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: SITE_NAME,
    title: TRADE_SEO.title,
    description: TRADE_SEO.description,
    url: TRADE_SEO.canonical,
  },
  twitter: {
    card: 'summary_large_image',
    title: TRADE_SEO.title,
    description: TRADE_SEO.description,
  },
}

export default function Home() {
  return <TradeHomePage />
}
