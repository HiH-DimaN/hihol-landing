import { ImageResponse } from 'next/og'

export const runtime = 'nodejs'
export const alt = 'Автоматизация закупок и учёта для торговых компаний - HIHOL'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Text kept ASCII-safe: next/og has no bundled Cyrillic glyphs and constraint 6
// forbids a CDN font. The rendered cover is intentionally simple.
function OgBrand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '20px', fontSize: '28px' }}>
      <div
        style={{
          width: '64px',
          height: '64px',
          borderRadius: '10px',
          backgroundColor: '#4ade80',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#08130c',
          fontSize: '40px',
          fontWeight: 800,
        }}
      >
        H
      </div>
      <span style={{ color: '#9aa5b1', fontWeight: 600 }}>hihol.ru</span>
    </div>
  )
}

function OgHeadline() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div style={{ fontSize: '68px', fontWeight: 800, lineHeight: 1.05, color: '#e8eaed' }}>
        Purchasing and accounting automation for trade companies
      </div>
      <div
        style={{
          fontSize: '38px',
          fontWeight: 600,
          lineHeight: 1.2,
          color: '#4ade80',
          maxWidth: '960px',
        }}
      >
        Invoices, orders, reconciliations - no manual entry
      </div>
    </div>
  )
}

function OgProofs() {
  return (
    <div style={{ display: 'flex', gap: '16px', fontSize: '24px' }}>
      {['2-week pilot', 'Ongoing support', 'Your code, your access'].map((text) => (
        <span
          key={text}
          style={{
            padding: '12px 24px',
            borderRadius: '10px',
            backgroundColor: '#1a2129',
            border: '1px solid #2a3441',
            color: '#e8eaed',
            fontWeight: 600,
          }}
        >
          {text}
        </span>
      ))}
    </div>
  )
}

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '80px',
          backgroundColor: '#0f1419',
          backgroundImage:
            'linear-gradient(to right, rgba(74,222,128,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(74,222,128,0.06) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          color: '#e8eaed',
          fontFamily: 'sans-serif',
        }}
      >
        <OgBrand />
        <OgHeadline />
        <OgProofs />
      </div>
    ),
    { ...size },
  )
}
