# CLAUDE.md — hihol-landing

## Что это

Лендинг HiHol. Next.js 14 (App Router) + TypeScript + Tailwind CSS. Прод-хост: страницы без форм — `82.23.250.23` (Caddy, `deploy/install-static-host.sh`); прежний Хостленд `185.221.213.104` не отвечает с 31.12.2026, см. `docs/RUNBOOK.md`, раздел 0.

## Стек (фиксированный)

- **Framework:** Next.js 14, App Router (v14.2.35, latest 14.2.x патч)
- **Язык:** TypeScript, strict
- **Стили:** Tailwind CSS
- **Шрифт:** Inter через `next/font/google`
- **Palette:** фон `slate-950`, текст белый, акцент `cyan-500`

> Этот проект **отступает** от глобального стека (Vue/Vite) из `~/projects/.claude/CLAUDE.md`. Стек зафиксирован пользователем явно в первой сессии 2026-04-20. Не переключать без явной просьбы.

## Карта сайта

Статический экспорт (`out/`). Указатели на код, детали — в самих файлах.

| Маршрут | Что | Компонент | Данные |
|---------|-----|-----------|--------|
| `/` | Автоматизация закупок и учёта для торговых компаний: кейс, разбор → пилот → постоянная разработка, цены, FAQ, короткая форма в `/api/leads` (`source` = `trade-home`) | `app/components/TradeHomePage.tsx` (форма — `app/components/trade/TradeLeadForm.tsx`, JSON-LD — `app/components/trade/TradeStructuredData.tsx`; блоки автора и FAQ — из `app/components/NicheLandingPage.tsx`) | `app/lib/tradeHomeData.ts` (формулировка кейса согласована с заказчиком; PDF-кейс `public/case_trade_automation_hihol.pdf` собирает `scripts/generate_trade_case_pdf.py`, нужен reportlab) |
| `/audit-152-fz` | Аудит сайта по 152-ФЗ | `app/components/Compliance152Landing.tsx` (секции в `app/components/compliance/`), JSON-LD `app/components/Compliance152StructuredData.tsx` | `app/lib/complianceData.ts` (`PRICING`, `FAQ`, `SEO_152`) |
| `/ai` | AI-автоматизация: решения, процесс, цены, FAQ | `app/components/AiSolutionsPage.tsx` (секции в `app/components/ai/`), JSON-LD `app/components/AiStructuredData.tsx` | `app/lib/aiData.ts` (`AI_PRICE_GROUPS`, `AI_FAQ`, `AI_SEO`) |
| `/ai/faq` | Вопросы об AI-автоматизации: 46 вопросов в 8 темах | `app/components/AiFaqPage.tsx`, вопрос — `app/components/ai/AiFaqItem.tsx`, оглавление с подсветкой темы — `app/components/ai/AiFaqToc.tsx`, JSON-LD `app/components/AiFaqStructuredData.tsx` | `app/lib/faqs.ts` (`faqTopics`), выбор текущей темы — `app/lib/faqToc.ts` |
| `/ai-diagnostika` | Анкета AI-диагностики, шлёт заявку в `/api/leads` | `app/ai-diagnostika/page.tsx` + `app/components/AiDiagnosticForm.tsx` | `app/lib/aiIntakeData.ts`; API — `backend/` (FastAPI, см. `backend/README.md`) |
| `/b2b-automation`, `/ai-assistant-business`, `/ai-crm`, `/telegram-mini-app`, `/voice-bot`, `/ai-for-experts`, `/avtomatizaciya-ucheta` | Нишевые лендинги; у `/avtomatizaciya-ucheta` canonical → `/` (поле `canonical`), поэтому её нет в sitemap и в футере | `app/components/NicheLandingPage.tsx` | `app/lib/nichePages.ts` (`nichePages`, `nichePageList`) |
| `/skolko-stoit-ai-bot`, `/kak-vnedrit-rag`, `/telegram-mini-app-dlya-biznesa`, `/golosovoy-bot-dlya-vhodyaschih-zvonkov` | Гайды | `app/components/GuidePage.tsx` | `app/lib/guidePages.ts` (`guidePages`, `guidePageList`) |
| `/politika-obrabotki-personalnyh-dannyh` | Политика ПДн | `app/components/PrivacyPolicy.tsx` | `app/lib/site.ts` |

`page.tsx` маршрута обычно задаёт только metadata и рендерит компонент из таблицы. Исключение — `/ai-diagnostika`: заголовок, вводный текст и JSON-LD анкеты лежат в самом `app/ai-diagnostika/page.tsx`.

Общее:

- Контакты, имя сайта, даты публикации/изменения — `app/lib/site.ts`.
- SEO-хелперы и OG/Twitter-картинки — `app/lib/seo.ts`; картинки `app/opengraph-image.tsx`, `app/twitter-image.tsx`, иконки `app/icon.tsx` (`/icon`), `app/apple-icon.tsx` (`/apple-icon`); `app/sitemap.ts` (собирает ниши и гайды из списков выше), `app/robots.ts`, `public/llms.txt`.
- Цены: торговые компании — `TRADE_STEPS` и `TRADE_ONE_OFF` в `app/lib/tradeHomeData.ts` (JSON-LD и PDF повторяют их, сверяет `tests/trade-home.test.mjs`); 152-ФЗ — `PRICING` в `app/lib/complianceData.ts`; AI — `AI_PRICE_GROUPS` в `app/lib/aiData.ts`; ниши и гайды держат свои строки цен в своих модулях.
- FAQ: `TRADE_FAQ` (`/` и `/avtomatizaciya-ucheta`), `FAQ` (`/audit-152-fz`), `AI_FAQ` (`/ai`), `faqTopics` (`/ai/faq`, тексты в `faqs`), поле `faq` у ниш и гайдов; тип `Faq` — `app/lib/faqs.ts`.
- Общий layout, Метрика и cookie-баннер — `app/layout.tsx`, `app/components/YandexMetrika.tsx`, `app/components/CookieConsent.tsx`; глобальный JSON-LD — `app/components/StructuredData.tsx`; футер — `app/components/SiteFooter.tsx` (блок «Другие услуги» — все услуги, ушедшие из меню главной); шапка AI-страниц — `app/components/ai/AiHeader.tsx`.

Тесты, читающие собранный `out/` (сначала `npm run build`): `tests/trade-home.test.mjs`, `tests/legacy-pages-refactor.test.mjs`, `tests/seo-consistency.test.mjs`, `tests/ai-faq.test.mjs`. Браузерные проверки (`tests/trade-home-browser-check.cjs` для `/`, `tests/browser-check.cjs` для `/audit-152-fz`, `tests/ai-browser-check.cjs`, `tests/ai-intake-browser-check.cjs`) ходят на `TARGET_URL` (по умолчанию dev-сервер на 3100); `tests/static-server.cjs` умеет отдавать `out/` локально; `node tests/run-browser-checks.cjs` (после build) поднимает его на свободном порту и гоняет все четыре проверки против `out/`, скриншоты — в `browser-evidence/`. Карту сверяет с `app/` тест `tests/claude-md-map.test.mjs`. CI — `.github/workflows/ci.yml`: на каждый PR и push в `main` гоняет `npm ci` → `npm run lint` → `npm run build` → `node --test tests/*.test.mjs` → браузерные проверки (`npx playwright install --with-deps chromium` → `node tests/run-browser-checks.cjs`, скриншоты — артефакт `browser-evidence`). Pre-commit хук `.githooks/pre-commit` (ставится сам при `npm install`/`npm ci` через `prepare` → `core.hooksPath`) гоняет ESLint по подготовленной (staged) версии изменённых файлов и `tsc --noEmit`, если среди них есть TypeScript; обход — `git commit --no-verify`. ESLint запрещает в `className` прозрачность у цвета из CSS-переменной (`bg-[var(--x)]/NN` — Tailwind 3 не генерирует для неё CSS); вместо неё `bg-[color:color-mix(in_srgb,var(--x)_NN%,transparent)]`.

## Правила

1. Все ответы — на русском.
2. Для любых значимых изменений кода — вызывать `/review` перед коммитом (>2 файлов). Перед коммитом прогонять `npm run lint` (ESLint, `next/core-web-vitals`, конфиг `.eslintrc.json`), `npm run build` и `node --test tests/*.test.mjs` (часть тестов читает `out/`, поэтому сначала build).
3. После новых feature-блоков — `/test`.
4. В конце каждой сессии или значимого блока — `/session-save` (обязательно).
5. Прод-хост: `82.23.250.23`, выкладка — `docs/RUNBOOK.md`, раздел 0. Формы (`/api/leads`) есть только в сборке по умолчанию; сборка для этого сервера идёт без них (`NEXT_PUBLIC_LEAD_FORMS=off`, `app/lib/leadForms.ts`), вместо них `app/components/DirectContact.tsx`. Старый адрес `155.212.185.216` из глобального CLAUDE.md — недоступен, не использовать.
6. **Dev-порт = `3100`.** Порт `3000` локально занят продакшн-продуктом **Скутер Докс** (skutr.tech) — отдельный проект пользователя, не трогать. `package.json` скрипт `dev` жёстко зафиксирован на `-p 3100`.

## Инциденты и деплой

`docs/RUNBOOK.md` — операционная инструкция: нормальный деплой, диагностика
«сайт не открывается», лестница восстановления (Restart Proxy → Restart App →
Rollback), какие логи снимать при рецидиве, мониторинг. При инциденте идти
туда, а не импровизировать. Внешний uptime-контроль —
`.github/workflows/uptime.yml` (независим от сервера, где живёт Coolify).

## Security note

`next@14.2.35` — последний патч линейки 14.2.x. Фиксирует critical CVE из 14.2.15 (security-update-2025-12-11). Остаётся 1 high severity advisory (DoS via image optimizer / HTTP smuggling / RSC deserialization), пофикшен только в `next@16.2.4` — миграция на Next.js 16 отложена по явному решению пользователя оставаться на линейке 14.

## Agent skills

### Issue tracker

Issues ведутся в GitHub Issues репозитория `HiH-DimaN/hihol-landing` через `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Пять стандартных меток: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: один `GLOSSARY.md` и `docs/adr/` в корне репозитория. See `docs/agents/domain.md`.
