'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { trackGoal } from '../../lib/metrika'
import {
  TRADE_GOALS,
  TRADE_LEAD_SOURCE,
  TRADE_LEAD_UNKNOWN,
  TRADE_TELEGRAM_HREF,
} from '../../lib/tradeHomeData'

// Short fallback form for visitors without Telegram. Posts to the same
// /api/leads as /ai-diagnostika; the fields it does not ask default to
// «пока не знаю», which backend/app/schemas.py accepts.

type Values = {
  process: string
  desired_result: string
  name: string
  contact: string
  company: string
  consent_personal: boolean
  website: string
}
type Field = keyof Values
type Errors = Partial<Record<Field, string>>
type Status = 'idle' | 'sending' | 'success' | 'error'

const INITIAL: Values = {
  process: '',
  desired_result: '',
  name: '',
  contact: '',
  company: '',
  consent_personal: false,
  website: '',
}

const inputClass =
  'mt-2 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--text)] outline-none transition placeholder:text-slate-400 focus:border-[var(--accent-text)] focus:ring-2 focus:ring-teal-100'

function validate(values: Values): Errors {
  const errors: Errors = {}
  if (values.process.trim().length < 20) errors.process = 'Опишите процесс хотя бы в 20 символах.'
  if (values.desired_result.trim().length < 10) errors.desired_result = 'Опишите результат хотя бы в 10 символах.'
  if (values.name.trim().length < 2) errors.name = 'Укажите, как к вам обращаться.'
  if (values.contact.trim().length < 3) errors.contact = 'Укажите Telegram или телефон.'
  if (!values.consent_personal) errors.consent_personal = 'Без согласия отправить заявку нельзя.'
  return errors
}

async function sendLead(values: Values): Promise<number> {
  const response = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...values,
      frequency: TRADE_LEAD_UNKNOWN,
      time_spent: TRADE_LEAD_UNKNOWN,
      budget: TRADE_LEAD_UNKNOWN,
      source: TRADE_LEAD_SOURCE,
      service_context: null,
    }),
  })
  if (!response.ok) {
    throw new Error(response.status === 429
      ? 'Слишком много попыток. Подождите несколько минут.'
      : 'Не удалось отправить заявку. Ответы остались в форме — попробуйте ещё раз.')
  }
  const result = await response.json() as { id?: number }
  if (typeof result.id !== 'number') throw new Error('Сервис вернул некорректный ответ. Попробуйте ещё раз.')
  return result.id
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return <p id={id} className="mt-2 text-sm font-medium text-red-700" role="alert">{message}</p>
}

function TextField({ id, label, value, error, multiline, maxLength, autoComplete, onChange }: {
  id: Field
  label: string
  value: string
  error?: string
  multiline?: boolean
  maxLength: number
  autoComplete?: string
  onChange: (value: string) => void
}) {
  const errorId = `trade-${id}-error`
  const common = {
    id: `trade-${id}`,
    name: id,
    value,
    maxLength,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? errorId : undefined,
    className: inputClass,
  }
  return (
    <div>
      <label htmlFor={`trade-${id}`} className="text-sm font-semibold">{label}</label>
      {multiline
        ? <textarea {...common} rows={3} onChange={(event) => onChange(event.target.value)} />
        : <input {...common} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} />}
      <FieldError id={errorId} message={error} />
    </div>
  )
}

export default function TradeLeadForm() {
  const [values, setValues] = useState(INITIAL)
  const [errors, setErrors] = useState<Errors>({})
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState('')
  const [leadId, setLeadId] = useState<number | null>(null)

  const setValue = (field: Field, value: string | boolean) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    if (status === 'error') setStatus('idle')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status === 'sending') return
    const nextErrors = validate(values)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }
    setStatus('sending')
    setMessage('')
    let id: number
    try {
      id = await sendLead(values)
    } catch (error) {
      setStatus('error')
      setMessage(error instanceof Error ? error.message : 'Не удалось отправить заявку.')
      return
    }
    setLeadId(id)
    setStatus('success')
    // The lead is saved: a failing analytics call must not show an error and invite a duplicate.
    try {
      trackGoal(TRADE_GOALS.formSubmit)
    } catch {
      // ignore
    }
  }

  if (status === 'success') {
    return (
      <div className="rounded-2xl border border-teal-200 bg-teal-50 p-6 text-[var(--text)] sm:p-8" role="status">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">Заявка сохранена</p>
        <h3 className="mt-3 text-2xl font-semibold">Спасибо{leadId ? `, заявка №${leadId}` : ''}</h3>
        <p className="mt-4 leading-relaxed text-[var(--text-muted)]">Посмотрю описание процесса и свяжусь по указанному контакту, чтобы договориться о разборе.</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Короткая заявка" className="relative grid gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-sm sm:p-8">
      <input type="text" name="website" value={values.website} onChange={(event) => setValue('website', event.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
      <TextField id="process" label="Какой процесс отнимает время? *" value={values.process} error={errors.process} multiline maxLength={2000} onChange={(value) => setValue('process', value)} />
      <TextField id="desired_result" label="Что хотите получить? *" value={values.desired_result} error={errors.desired_result} multiline maxLength={1500} onChange={(value) => setValue('desired_result', value)} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField id="name" label="Имя *" value={values.name} error={errors.name} maxLength={255} autoComplete="name" onChange={(value) => setValue('name', value)} />
        <TextField id="contact" label="Telegram или телефон *" value={values.contact} error={errors.contact} maxLength={255} autoComplete="tel" onChange={(value) => setValue('contact', value)} />
      </div>
      <TextField id="company" label="Компания" value={values.company} maxLength={255} autoComplete="organization" onChange={(value) => setValue('company', value)} />
      <label className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-muted)]">
        <input type="checkbox" name="consent_personal_ui" checked={values.consent_personal} onChange={(event) => setValue('consent_personal', event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-teal-700" />
        <span>Согласен(а) на обработку указанных данных для ответа на заявку в соответствии с <Link href="/politika-obrabotki-personalnyh-dannyh" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">Политикой обработки персональных данных</Link>. *</span>
      </label>
      <FieldError id="trade-consent-error" message={errors.consent_personal} />
      {status === 'error' && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800" role="alert">
          {message} Можно написать напрямую:{' '}
          <a href={TRADE_TELEGRAM_HREF} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">Открыть Telegram</a>
        </div>
      )}
      <button type="submit" disabled={status === 'sending'} className="min-h-12 rounded-xl bg-[var(--accent)] px-6 font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-strong)] disabled:cursor-not-allowed disabled:opacity-50">
        {status === 'sending' ? 'Отправляю…' : 'Отправить заявку'}
      </button>
    </form>
  )
}
