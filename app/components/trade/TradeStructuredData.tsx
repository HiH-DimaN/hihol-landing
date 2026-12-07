import { DATE_MODIFIED, DATE_PUBLISHED, SITE_URL } from '../../lib/site'
import { TRADE_FAQ, TRADE_HERO, TRADE_ONE_OFF, TRADE_SEO, TRADE_STEPS, type TradeStep } from '../../lib/tradeHomeData'

// Home page JSON-LD as one @graph: Service (one Offer per step), WebPage, FAQPage.
// Person and the business entity are published site-wide (components/StructuredData.tsx)
// and referenced by @id. Price ranges mirror TRADE_STEPS and TRADE_ONE_OFF.
const PERSON_ID = `${SITE_URL}/#person`
const ORG_ID = `${SITE_URL}/#business`
const SERVICE_ID = `${SITE_URL}/#service-trade`
const PAGE_ID = `${SITE_URL}/#page`

function offer({ name, minPrice, maxPrice, monthly }: Pick<TradeStep, 'name' | 'minPrice' | 'maxPrice' | 'monthly'>) {
  if (maxPrice === 0) return { '@type': 'Offer', name, price: '0', priceCurrency: 'RUB' }
  const unitText = monthly ? 'MON' : undefined
  return {
    '@type': 'Offer',
    name,
    priceCurrency: 'RUB',
    priceSpecification: {
      '@type': unitText ? 'UnitPriceSpecification' : 'PriceSpecification',
      priceCurrency: 'RUB',
      minPrice,
      maxPrice,
      ...(unitText ? { unitText } : {}),
    },
  }
}

export default function TradeStructuredData() {
  const service = {
    '@type': 'Service',
    '@id': SERVICE_ID,
    serviceType: 'Автоматизация закупок и учёта для торговых компаний',
    name: TRADE_HERO.h1,
    description: TRADE_SEO.description,
    areaServed: { '@type': 'Country', name: 'RU' },
    provider: { '@id': PERSON_ID },
    url: TRADE_SEO.canonical,
    offers: [...TRADE_STEPS, TRADE_ONE_OFF].map(offer),
  }
  const webPage = {
    '@type': 'WebPage',
    '@id': PAGE_ID,
    name: TRADE_SEO.title,
    description: TRADE_SEO.description,
    url: TRADE_SEO.canonical,
    inLanguage: 'ru-RU',
    datePublished: DATE_PUBLISHED,
    dateModified: DATE_MODIFIED,
    author: { '@id': PERSON_ID },
    publisher: { '@id': ORG_ID },
    about: { '@id': SERVICE_ID },
  }
  const faqPage = {
    '@type': 'FAQPage',
    mainEntity: TRADE_FAQ.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': [service, webPage, faqPage] }) }}
    />
  )
}
