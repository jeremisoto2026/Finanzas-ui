import { createClient } from "npm:@supabase/supabase-js@2.120.0"
import { corsHeaders, handleCors } from "../_shared/cors.ts"
import { getTokenAuthTime, hasRecentAuthentication, hasValidDeletionConfirmation } from "./guards.js"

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
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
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

    const { data: allowed, error: limitError } = await userClient.rpc("consume_user_rate_limit", {
      p_scope: "account-deletion",
    })
    if (limitError) {
      console.error("delete-account rate limit unavailable:", limitError.code || "unknown")
      return reply({ error: "No se pudo comprobar el límite de intentos. Inténtalo de nuevo en unos minutos." }, 503, origin)
    }
    if (allowed !== true) {
      return reply({ error: "Has hecho demasiados intentos. Espera unos minutos antes de volver a intentarlo." }, 429, origin)
    }

    const authTime = getTokenAuthTime(token)
    const nowSeconds = Math.floor(Date.now() / 1000)
    if (!hasRecentAuthentication(authTime, nowSeconds)) {
      return reply({ error: "Por seguridad, cierra sesión e inicia sesión de nuevo antes de eliminar la cuenta." }, 401, origin)
    }

    const body = await req.json().catch(() => null)
    if (!body || !hasValidDeletionConfirmation({
      confirmationPhrase: body.confirmationPhrase,
      confirmationEmail: body.confirmationEmail,
      userEmail: authData.user.email,
    })) {
      return reply({ error: "No se han completado correctamente las dos confirmaciones." }, 400, origin)
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const userId = authData.user.id

    // The service-role-only RPC removes all dependent financial rows in one transaction.
    const { error: cleanupError } = await admin.rpc("delete_user_finance_data", {
      p_user_id: userId,
    })
    if (cleanupError) {
      console.error("delete-account atomic data cleanup failed:", cleanupError.code || "unknown")
      return reply({ error: "No se pudo completar la eliminación de tus datos. Tu cuenta sigue activa y no se ha aplicado una limpieza parcial." }, 500, origin)
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
    if (deleteError) {
      console.error("delete-account auth deletion failed:", deleteError.status || deleteError.name || "unknown")
      return reply({ error: "Los datos financieros se han eliminado, pero no se pudo cerrar la cuenta de acceso. Contacta con soporte antes de volver a intentarlo." }, 500, origin)
    }

    return reply({ success: true }, 200, origin)
  } catch (error) {
    console.error("delete-account unexpected failure:", error instanceof Error ? error.name : "unknown")
    return reply({ error: "No se pudo completar la eliminación. Tu cuenta puede seguir activa; contacta con soporte si el problema continúa." }, 500, origin)
  }
})
