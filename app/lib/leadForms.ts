// The lead forms store personal data, so they run only where the database is in Russia
// (deploy/intake.compose.yml). A host abroad builds the site with NEXT_PUBLIC_LEAD_FORMS=off
// (scripts/build-static-host.mjs): the pages then offer Telegram and email instead.
export const LEAD_FORMS_ENABLED = process.env.NEXT_PUBLIC_LEAD_FORMS !== 'off'
