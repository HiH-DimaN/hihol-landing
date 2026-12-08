export const YM_ID = process.env.NEXT_PUBLIC_YM_ID ?? '108695727'

declare global {
  interface Window {
    ym?: (
      counterId: string | number,
      method: string,
      ...args: unknown[]
    ) => void
  }
}

export function trackGoal(
  goal: string,
  params?: Record<string, unknown>,
): void {
  if (typeof window === 'undefined') return
  if (!YM_ID) return
  // Analytics never breaks the caller: a goal fires after a lead is saved, and an error
  // here must not turn that saved lead into a visible failure (and a duplicate resubmit).
  try {
    window.ym?.(YM_ID, 'reachGoal', goal, params)
  } catch {
    // ignore
  }
}
