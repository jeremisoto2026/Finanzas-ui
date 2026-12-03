import { createClient } from "npm:@supabase/supabase-js@2.120.0"
import { corsHeaders, handleCors } from "../_shared/cors.ts"

function reply(body: Record<string, unknown>, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin, "POST, OPTIONS"),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}

function tokenAuthTime(token: string): number | null {
  try {
    const payload = token.split(".")[1]
    if (!payload) return null
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/")
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")))
    return Number.isFinite(Number(claims.auth_time)) ? Number(claims.auth_time) : null
  } catch {
    return null
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || ""
  if (!origin) return reply({ error: "Origen no autorizado." }, 403, origin)

  const corsResponse = handleCors(req, "POST, OPTIONS")
  if (corsResponse) return corsResponse
  if (req.method !== "POST") return reply({ error: "Método no permitido." }, 405, origin)

  try {
    const authorization = req.headers.get("Authorization") || ""
    const token = authorization.replace(/^Bearer\s+/i, "").trim()
    if (!token) return reply({ error: "Debes iniciar sesión de nuevo para continuar." }, 401, origin)

    const supabaseUrl = Deno.env.get("SUPABASE_URL")
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY")
    if (!supabaseUrl || !anonKey || !serviceKey) {
      console.error("delete-account missing required server configuration")
      return reply({ error: "El servicio de eliminación no está configurado. Contacta con soporte." }, 503, origin)
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: authData, error: authError } = await userClient.auth.getUser(token)
    if (authError || !authData?.user) {
      return reply({ error: "Tu sesión no es válida. Inicia sesión de nuevo." }, 401, origin)
    }

    const authTime = tokenAuthTime(token)
    const nowSeconds = Math.floor(Date.now() / 1000)
    if (authTime === null || authTime > nowSeconds + 60 || nowSeconds - authTime > 15 * 60) {
      return reply({ error: "Por seguridad, cierra sesión e inicia sesión de nuevo antes de eliminar la cuenta." }, 401, origin)
    }

    const body = await req.json().catch(() => null)
    if (!body || body.confirmationPhrase !== "ELIMINAR MI CUENTA" ||
      typeof body.confirmationEmail !== "string" ||
      body.confirmationEmail.trim().toLocaleLowerCase("es") !== String(authData.user.email || "").toLocaleLowerCase("es")) {
      return reply({ error: "No se han completado correctamente las dos confirmaciones." }, 400, origin)
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const userId = authData.user.id

    // Remove dependent rows first: several finance tables deliberately use RESTRICT
    // references to protect the ledger from accidental account/category deletion.
    const deletionOrder = [
      "notification_capture_events",
      "notification_income_candidates",
      "fixed_payment_records",
      "installments",
      "account_notification_sources",
      "merchant_category_rules",
      "transactions",
      "transfers",
      "fixed_payments",
      "installment_plans",
      "merchant_lookup_cache",
      "notifications",
      "notification_preferences",
      "push_subscriptions",
      "fcm_push_tokens",
      "financial_items",
      "debts",
      "reservations",
      "budgets",
      "monthly_closings",
      "import_batches",
      "user_api_rate_limits",
      "accounts",
      "categories",
    ]

    for (const table of deletionOrder) {
      const { error } = await admin.from(table).delete().eq("user_id", userId)
      if (error) {
        console.error("delete-account could not remove owned records from table:", table, error.code || "unknown")
        return reply({ error: "No se pudo completar la eliminación de todos los datos. Tu cuenta sigue activa; vuelve a intentarlo o contacta con soporte." }, 500, origin)
      }
    }

    const { error: profileError } = await admin.from("profiles").delete().eq("id", userId)
    if (profileError) {
      console.error("delete-account could not remove profile:", profileError.code || "unknown")
      return reply({ error: "No se pudo completar la eliminación del perfil. Tu cuenta sigue activa; vuelve a intentarlo o contacta con soporte." }, 500, origin)
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
    if (deleteError) {
      console.error("delete-account auth deletion failed:", deleteError.message)
      return reply({ error: "Los datos financieros se han eliminado, pero no se pudo cerrar la cuenta de acceso. Contacta con soporte antes de volver a intentarlo." }, 500, origin)
    }

    return reply({ success: true }, 200, origin)
  } catch (error) {
    console.error("delete-account unexpected failure:", error instanceof Error ? error.message : "unknown")
    return reply({ error: "No se pudo completar la eliminación. Tu cuenta puede seguir activa; contacta con soporte si el problema continúa." }, 500, origin)
  }
})
