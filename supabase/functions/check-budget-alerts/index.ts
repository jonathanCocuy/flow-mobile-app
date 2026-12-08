// Supabase Edge Function — check-budget-alerts
// Runs on a daily CRON schedule (see pg_cron job "revisar-presupuestos-diario").
// Checks every user's budget usage and, when the 80% or 100% threshold is
// first crossed this month, writes a row to `notifications`. That insert is
// what puts the alert in the app's Notifications sheet, and the existing
// `send_push_on_notification` DB trigger picks it up from there and sends an
// Expo push notification (phone notification bar) to the user's devices —
// this function no longer sends anything by email.
// Deploy: supabase functions deploy check-budget-alerts
// Secrets: supabase secrets set CRON_SECRET=<secret>

import { createClient } from 'jsr:@supabase/supabase-js@2'

const SUPABASE_URL     = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SVC_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CRON_SECRET      = Deno.env.get('CRON_SECRET') ?? ''

interface Budget {
  id: string
  user_id: string
  category: string
  monthly_limit: number
}

Deno.serve(async (req: Request) => {
  const incomingSecret = req.headers.get('x-cron-secret') ?? ''
  if (CRON_SECRET && incomingSecret !== CRON_SECRET) {
    return json({ error: 'Unauthorized' }, 401)
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SVC_KEY)

    const now        = new Date()
    const year       = now.getUTCFullYear()
    const month      = now.getUTCMonth()
    const currentMon = `${year}-${String(month + 1).padStart(2, '0')}`
    const monthStart = `${currentMon}-01`
    // Last day of current month
    const monthEnd   = new Date(Date.UTC(year, month + 1, 0)).toISOString().split('T')[0]

    // ── 1. Fetch every budget ─────────────────────────────────────────────────
    const { data: budgets, error: budgetsErr } = await supabase
      .from('budgets')
      .select('id, user_id, category, monthly_limit')

    if (budgetsErr) throw budgetsErr
    if (!budgets?.length) return json({ sent: 0, month: currentMon })

    // Group budgets by user so spending is only computed once per user.
    const budgetsByUser = new Map<string, Budget[]>()
    for (const b of budgets as Budget[]) {
      const list = budgetsByUser.get(b.user_id) ?? []
      list.push(b)
      budgetsByUser.set(b.user_id, list)
    }

    let sent = 0

    for (const [userId, userBudgets] of budgetsByUser) {
      // ── 2. Compute current month spending per category ───────────────────
      const { data: transactions } = await supabase
        .from('transactions')
        .select('category, amount')
        .eq('user_id', userId)
        .eq('type', 'expense')
        .gte('date', monthStart)
        .lte('date', monthEnd)

      const spendingByCategory: Record<string, number> = {}
      for (const tx of transactions ?? []) {
        spendingByCategory[tx.category] = (spendingByCategory[tx.category] ?? 0) + tx.amount
      }

      // ── 3. Check each budget ───────────────────────────────────────────────
      for (const budget of userBudgets) {
        const spent     = spendingByCategory[budget.category] ?? 0
        const pct       = budget.monthly_limit > 0 ? (spent / budget.monthly_limit) * 100 : 0
        const threshold = pct >= 100 ? 100 : pct >= 80 ? 80 : null

        if (threshold === null) continue

        // ── 4. Skip if already notified at this threshold this month ─────────
        const { data: existing } = await supabase
          .from('notification_logs')
          .select('id')
          .eq('user_id', userId)
          .eq('budget_id', budget.id)
          .eq('threshold', threshold)
          .eq('month', currentMon)
          .maybeSingle()

        if (existing) continue

        // ── 5. Write the in-app notification (triggers the push send) ────────
        const title = threshold === 100
          ? `Superaste tu presupuesto en ${budget.category}`
          : `Alerta de presupuesto: ${budget.category}`
        const body = threshold === 100
          ? `Gastaste ${fmtCurrency(spent)} de ${fmtCurrency(budget.monthly_limit)} en ${budget.category}.`
          : `Llevas el ${Math.round(pct)}% de tu presupuesto en ${budget.category} (${fmtCurrency(spent)} de ${fmtCurrency(budget.monthly_limit)}).`

        const { error: notifErr } = await supabase.from('notifications').insert({
          user_id: userId,
          type: 'budget_alert',
          title,
          body,
          data: { budget_id: budget.id, category: budget.category, threshold },
        })

        if (notifErr) {
          console.error(`[check-budget-alerts] notification insert error for user ${userId}:`, notifErr.message)
          continue
        }

        // ── 6. Log notification to prevent duplicates ────────────────────────
        await supabase.from('notification_logs').insert({
          user_id:   userId,
          budget_id: budget.id,
          threshold,
          month:     currentMon,
        })

        sent++
      }
    }

    return json({ sent, month: currentMon })

  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[check-budget-alerts] Fatal error:', message)
    return json({ error: message }, 500)
  }
})

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function fmtCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}
