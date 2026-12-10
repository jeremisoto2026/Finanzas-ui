import { createClient } from "npm:@supabase/supabase-js@2.119.0"
import { corsHeaders, handleCors } from "../_shared/cors.ts"
import { hasAiProcessingConsent } from "../_shared/ai-consent.js"

function response(body: unknown, status: number, origin: string) {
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
  if (!origin) return response({ error: "Origen no autorizado." }, 403, origin)

  const corsResponse = handleCors(req, "POST, OPTIONS")
  if (corsResponse) return corsResponse

  if (req.method !== "POST") return response({ error: "Método no permitido." }, 405, origin)

  try {
    const authorization = req.headers.get("Authorization") || ""
    const token = authorization.replace(/^Bearer\s+/i, "").trim()
    if (!token) return response({ error: "Debes iniciar sesión." }, 401, origin)

    const supabaseUrl = Deno.env.get("SUPABASE_URL")
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    if (!supabaseUrl || !supabaseKey) throw new Error("La función no tiene la configuración de Supabase.")
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData?.user) return response({ error: "Tu sesión no es válida. Vuelve a iniciar sesión." }, 401, origin)

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("ai_processing_consent")
      .eq("id", authData.user.id)
      .maybeSingle()
    if (profileError) {
      console.error("finance-ai-lab could not verify AI consent:", profileError.message)
      return response({ error: "No se pudo verificar tu consentimiento. Inténtalo de nuevo." }, 503, origin)
    }
    if (!hasAiProcessingConsent(profile)) {
      return response({ error: "Activa el consentimiento para el uso de IA en Ajustes antes de analizar descripciones." }, 403, origin)
    }

    const { data: rateAllowed, error: rateError } = await supabase.rpc("consume_user_rate_limit", {
      p_scope: "finance-ai-lab",
    })
    if (rateError) throw rateError
    if (!rateAllowed) return response({ error: "Has alcanzado el límite de análisis. Inténtalo más tarde." }, 429, origin)

    const configuredProvider = (Deno.env.get("FINANCE_AI_PROVIDER") || "cloudflare").trim().toLowerCase()
    if (!["cloudflare", "gemini"].includes(configuredProvider)) {
      return response({ error: "La configuración del análisis no es válida." }, 503, origin)
    }
    const forceCloudflareProvider = configuredProvider === "cloudflare"
    const apiKey = Deno.env.get("GEMINI_API_KEY")
    if (!forceCloudflareProvider && !apiKey) {
      return response({ error: "No se puede completar el análisis de IA en este momento." }, 503, origin)
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return response({ error: "La solicitud no tiene un formato válido." }, 400, origin)
    }

    const batchMode = Array.isArray(body.batch)
    const batchItems = batchMode
      ? body.batch.slice(0, 10).map((item: any, index: number) => ({
          id: String(item?.id ?? index).slice(0, 20),
          description: String(item?.description || "").replace(/\s+/g, " ").trim().slice(0, 180),
        }))
      : []
    const description = String(body.description || "").replace(/\s+/g, " ").trim().slice(0, 180)
    const categories = [...new Map((Array.isArray(body.categories) ? body.categories : [])
      .map((item: any) => ({
        name: String(item?.name || "").trim().slice(0, 60),
        direction: ["income", "expense", "both"].includes(item?.direction) ? item.direction : "both",
      }))
      .filter((item: any) => item.name.length >= 2)
      .map((item: any) => [item.name.toLocaleLowerCase("es"), item])).values()].slice(0, 60)

    if ((batchMode
      ? batchItems.length !== 10 || batchItems.some((item: any) => item.description.length < 3)
      : description.length < 3) || categories.length === 0) {
      return response({ error: "Indica 10 descripciones válidas y asegúrate de tener categorías disponibles." }, 400, origin)
    }

    const categoryOptions = categories.map((item: any) => item.name + " [" + item.direction + "]")

    function normalizeSignal(value: string) {
      return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ")
    }

    function findAllowedCategory(direction: "income" | "expense", aliases: string[]) {
      const allowed = categories.filter((item: any) =>
        direction === "income" ? ["income", "both"].includes(item.direction)
          : ["expense", "both"].includes(item.direction)
      )
      for (const alias of aliases) {
        const normalizedAlias = normalizeSignal(alias)
        const found = allowed.find((item: any) => normalizeSignal(item.name) === normalizedAlias)
        if (found) return found.name
      }
      return null
    }

    function explicitNotificationRule(raw: string) {
      const value = normalizeSignal(raw)
      const amountMatches = [...String(raw || "").matchAll(/(?<![\p{L}\d])(?:[-−]\s*)?((?:\d{1,3}(?:[ .\u00A0,]\d{3})+|\d+)(?:[,.]\d{1,2})?)\s*(?:€|EUR)(?![\p{L}])/giu)]
      let explicitAmount: number | null = null
      if (amountMatches.length === 1) {
        const source = amountMatches[0][1].replace(/\s/g, "")
        const normalized = source.includes(",")
          ? source.replace(/\./g, "").replace(",", ".")
          : source
        const parsedAmount = Number(normalized)
        if (Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= 10000000) {
          explicitAmount = Math.round(parsedAmount * 100) / 100
        }
      }

      const ownTransfer = /\b(transferencia .* desde tu cuenta|transferencia .* a tu cuenta|desde tu cuenta \w+|a tu cuenta \w+|entre mis cuentas|cuenta propia|misma titularidad|transferencia interna)\b/.test(value)
      const cashWithdrawal = /\b(has retirado|has sacado|retirada de efectivo|retirado .* cajero|cash withdrawal|withdrawal at an atm)\b/.test(value)
      const cashDeposit = /\b(ingresad[oa].*efectivo.*cuenta|ingreso de efectivo.*cuenta|cash deposit|deposited cash)\b/.test(value)
      if (ownTransfer || cashWithdrawal || cashDeposit) {
        return {
          direction: "transfer",
          category: "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: cashWithdrawal
            ? "Retirada de efectivo: cambia la ubicación del dinero y no constituye un gasto."
            : cashDeposit
              ? "Ingreso de efectivo en una cuenta propia: el dinero pasa del efectivo a la cuenta y no es un ingreso nuevo."
              : "Transferencia entre cuentas propias: no crea un ingreso ni un gasto nuevo.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      const loanReturn = /\b(te ha devuelto|ha devuelto|devuelve|devolvio|devolucion (?:del )?prestamo|prestamo anterior|dinero prestado|prestamo que (?:le )?hiciste)\b/.test(value) && /\bprestamo\b/.test(value)
      const refund = loanReturn || /\b(reembolso|devolucion|reintegro|refund|cashback|importe devuelto|dinero devuelto)\b/.test(value)
      if (refund) {
        const aliases = loanReturn
          ? ["Cobros de préstamos", "Devolución de préstamo", "Préstamos devueltos", "Devoluciones", "Reembolsos", "Otros ingresos"]
          : ["Devoluciones", "Reembolsos", "Devolución de compra", "Otros ingresos"]
        return {
          direction: "income",
          category: findAllowedCategory("income", aliases) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: loanReturn
            ? "Devolución de un préstamo: es dinero recuperado, no una nómina."
            : "Reembolso o devolución recibido: el dinero vuelve a la cuenta y no es un gasto nuevo.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(nomina|salario|payroll|salary)\b/.test(value)) {
        return {
          direction: "income",
          category: findAllowedCategory("income", ["Nómina", "Ingresos laborales", "Salario"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "La notificación identifica expresamente una nómina o salario.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(has recibido|transferencia recibida|bizum recibido|recibido de|recibida de)\b/.test(value)) {
        return {
          direction: "income",
          category: "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Transferencia recibida de otra persona o entidad. No hay evidencia de que sea una nómina.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(electricidad|recibo de la luz|recibo de luz|suministro electrico)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Hogar", "Suministros", "Servicios", "Vivienda"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Recibo de electricidad: gasto de suministros del hogar (electricidad).",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(alquiler|arrendamiento|rent|alquiler de habitacion)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Vivienda", "Alquiler", "Hogar", "Servicios"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Pago de alquiler o vivienda.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(mantenimiento de la moto|reparacion de la moto|taller de motos|taller mecanico|motocicleta)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Transporte", "Servicios"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Mantenimiento o reparación de un vehículo.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(casco|guantes|chaqueta|equipamiento|accesorios)\b/.test(value) && /\b(moto|motocicleta)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Transporte", "Equipamiento", "Ropa"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Equipamiento o accesorios para la motocicleta.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(comida|alimentacion|supermercado)\b/.test(value) && /\b(pago|compra|pagado|gastado)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Alimentación", "Supermercado"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Compra de alimentos.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(farmacia|farmacia central|pharmacy)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Salud e higiene", "Salud", "Farmacia", "Servicios"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Pago identificado en una farmacia.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (/\b(mercadona|consum|lidl|aldi|carrefour|eroski|alcampo|supermercado)\b/.test(value) &&
          /\b(pago|compra|pagado|realizado)\b/.test(value)) {
        return {
          direction: "expense",
          category: findAllowedCategory("expense", ["Alimentación", "Supermercado"]) || "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Pago con tarjeta en un supermercado.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      if (explicitAmount !== null && /(?:^|\s)[-−]\s*\d/.test(String(raw)) &&
          /\b(pagado|pago|compra|cargo)\b/.test(value)) {
        return {
          direction: "expense",
          category: "__none__",
          amount: explicitAmount,
          confidence: 0.89,
          explanation: "Importe negativo explícito en una notificación de pago; se interpreta como el importe del gasto.",
          classificationSource: "bank-notification-rule",
          ruleOverride: true,
        }
      }

      return null
    }
    const freeModelPreference = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"]
    let availableModels = new Set<string>()
    if (!forceCloudflareProvider && apiKey) {
      const listController = new AbortController()
      const listTimeout = setTimeout(() => listController.abort(), 5000)
      try {
        const listResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
          signal: listController.signal,
          // The key travels in a header so it never appears in URLs, proxies or error messages.
          headers: { "x-goog-api-key": apiKey },
        })
        if (listResponse.ok) {
          const listPayload = await listResponse.json()
          availableModels = new Set((Array.isArray(listPayload?.models) ? listPayload.models : [])
            .filter((item: any) => Array.isArray(item?.supportedGenerationMethods) && item.supportedGenerationMethods.includes("generateContent"))
            .map((item: any) => String(item?.name || "").replace("models/", ""))
            .filter((name: string) => freeModelPreference.includes(name)))
        } else {
          console.warn("Gemini models.list unavailable", { status: listResponse.status })
        }
      } catch (error) {
        console.warn("Gemini models.list failed; using restricted fallback list", error instanceof Error ? error.name : "unknown")
      } finally {
        clearTimeout(listTimeout)
      }
    }
    const candidateModels = forceCloudflareProvider
      ? []
      : freeModelPreference.filter((name) => availableModels.size === 0 || availableModels.has(name))
    if (!forceCloudflareProvider && candidateModels.length === 0) {
      return response({ error: "No hay un modelo de análisis disponible en este momento." }, 503, origin)
    }

    const requestPayload = {
      contents: [{
        role: "user",
        parts: [{
          text: [
            "Eres un analista de movimientos de una aplicación de finanzas personales. Interpreta el movimiento completo a partir del texto, sin que el usuario te indique si es ingreso o gasto.",
            "Responde en español y devuelve exclusivamente los campos del esquema JSON.",
            "Determina direction como income si entra dinero desde fuera, expense si sale dinero, transfer si es un movimiento entre cuentas propias, o unknown si no hay información suficiente.",
            "Reglas prioritarias para notificaciones bancarias: reembolso, devolución, reintegro o importe devuelto significan dinero recuperado (income), nunca un gasto; una devolución de préstamo es income y nunca nómina; solo clasifica como nómina si aparece explícitamente nómina, salario o payroll; una transferencia desde o hacia tu propia cuenta, una retirada de cajero o un ingreso de efectivo en tu propia cuenta son transfer, no income ni expense; una transferencia recibida de otra persona es income pero nunca nómina sin señal explícita; una compra anulada con importe devuelto es un reembolso, no una operación fallida.",
            "Extrae amount solo cuando el importe aparezca explícitamente en el texto. Devuelve 0 si no aparece; nunca inventes ni calcules importes.",
            "Si una descripción contiene dos o más movimientos distintos, direction debe ser unknown y amount debe ser 0; no elijas ni sumes uno de los importes.",
            "Elige una categoría exacta de la lista permitida y compatible con el tipo: income solo admite categorías income o both; expense solo admite expense o both. Para transfer o unknown, o si no hay coincidencia, usa __none__.",
            "No inventes comercios, fechas, identidad ni detalles que no aparezcan en el texto.",
            "La explicación debe ser breve y mencionar la pista textual utilizada. La confianza debe ser prudente, entre 0 y 1.",
            "Esto es solo una sugerencia para revisión humana; nunca autoriza un registro automático.",
            batchMode
              ? "Analiza independientemente cada uno de estos casos. Devuelve un elemento por caso, conserva exactamente su id y no mezcles importes ni pistas entre casos:\\n" + batchItems.map((item: any) => JSON.stringify(item)).join("\\n")
              : "Descripción: " + description,
            "Categorías permitidas (nombre y tipo): " + categoryOptions.join(" | "),
          ].join("\n"),
        }],
      }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: batchMode ? 1800 : 220,
        responseMimeType: "application/json",
        responseSchema: batchMode ? {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              id: { type: "STRING" },
              direction: { type: "STRING", enum: ["income", "expense", "transfer", "unknown"] },
              category: { type: "STRING", enum: [...categories.map((item: any) => item.name), "__none__"] },
              amount: { type: "NUMBER" },
              confidence: { type: "NUMBER" },
              explanation: { type: "STRING" },
            },
            required: ["id", "direction", "category", "amount", "confidence", "explanation"],
          },
        } : {
          type: "OBJECT",
          properties: {
            direction: { type: "STRING", enum: ["income", "expense", "transfer", "unknown"] },
            category: { type: "STRING", enum: [...categories.map((item: any) => item.name), "__none__"] },
            amount: { type: "NUMBER" },
            confidence: { type: "NUMBER" },
            explanation: { type: "STRING" },
          },
          required: ["direction", "category", "amount", "confidence", "explanation"],
        },
      },
    }

    let providerResponse: Response | null = null
    let model = ""
    let lastProviderStatus = 0
    for (const candidate of candidateModels) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 9000)
      try {
        const attempt = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" + candidate + ":generateContent",
          {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify(requestPayload),
          },
        )
        if (attempt.ok) {
          providerResponse = attempt
          model = candidate
          break
        }
        lastProviderStatus = attempt.status
        // Provider error bodies can echo the user's text: log the status only.
        await attempt.body?.cancel().catch(() => {})
        console.warn("Gemini model attempt failed", { model: candidate, status: attempt.status })
        if (attempt.status === 503 || attempt.status === 404) continue
        if (attempt.status === 429) break
        if (attempt.status === 400 || attempt.status === 403) return response({ error: "No se pudo completar el análisis de IA en este momento." }, 502, origin)
        break
      } catch (error) {
        lastProviderStatus = 0
        console.warn("Gemini model attempt exception", { model: candidate, kind: error instanceof Error ? error.name : "unknown" })
        break
      } finally {
        clearTimeout(timeout)
      }
    }

    let provider = "Gemini"
    let text: string | null = null

    if (!providerResponse) {
      const cloudflareAccountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID")?.trim()
      const cloudflareApiToken = Deno.env.get("CLOUDFLARE_API_TOKEN")?.trim()

      if (!cloudflareAccountId || !cloudflareApiToken) {
        const status = lastProviderStatus === 429 || lastProviderStatus === 503 || lastProviderStatus === 404 ? 503 : 502
        return response({
          error: status === 503
            ? "No se puede completar el análisis de IA en este momento."
            : "No se puede completar el análisis de IA en este momento.",
        }, status, origin)
      }

      const cloudflareModel = "@cf/meta/llama-3.1-8b-instruct-fast"
      const cloudflareSchemaSource = requestPayload.generationConfig.responseSchema as any

      function toJsonSchema(schema: any): any {
        const result: any = {}
        if (schema?.type) result.type = String(schema.type).toLowerCase()
        if (schema?.enum) result.enum = schema.enum
        if (schema?.required) result.required = schema.required
        if (schema?.properties) {
          result.properties = Object.fromEntries(
            Object.entries(schema.properties).map(([key, value]) => [key, toJsonSchema(value)]),
          )
        }
        if (schema?.items) result.items = toJsonSchema(schema.items)
        return result
      }

      const convertedSchema = toJsonSchema(cloudflareSchemaSource)
      const cloudflareSchema = batchMode
        ? {
            type: "object",
            properties: { results: convertedSchema },
            required: ["results"],
          }
        : convertedSchema

      const originalPrompt = requestPayload.contents[0].parts[0].text
      const cloudflareController = new AbortController()
      const cloudflareTimeout = setTimeout(() => cloudflareController.abort(), 12000)

      try {
        const cloudflareResponse = await fetch(
          "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(cloudflareAccountId) + "/ai/run/" + cloudflareModel,
          {
            method: "POST",
            signal: cloudflareController.signal,
            headers: {
              "Authorization": "Bearer " + cloudflareApiToken,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messages: [
                {
                  role: "system",
                  content: "Eres un analista de movimientos financieros. Responde exclusivamente con JSON válido y cumple exactamente el esquema JSON recibido. No añadas Markdown ni texto fuera del JSON.",
                },
                {
                  role: "user",
                  content: originalPrompt + (batchMode
                    ? "\nDevuelve un objeto JSON con una sola propiedad llamada results, que contenga la lista completa de resultados."
                    : ""),
                },
              ],
              max_tokens: batchMode ? 1800 : 220,
              temperature: 0.1,
              response_format: {
                type: "json_schema",
                json_schema: cloudflareSchema,
              },
            }),
          },
        )

        if (!cloudflareResponse.ok) {
          await cloudflareResponse.body?.cancel().catch(() => {})
          console.warn("Cloudflare Workers AI request failed", { status: cloudflareResponse.status })
          return response({
            error: cloudflareResponse.status === 401 || cloudflareResponse.status === 403
              ? "No se pudo completar el análisis de IA en este momento."
              : cloudflareResponse.status === 429 || cloudflareResponse.status >= 500
                ? "El análisis está temporalmente limitado o no disponible. Inténtalo más tarde."
                : "No se pudo completar el análisis de IA en este momento.",
          }, cloudflareResponse.status === 429 || cloudflareResponse.status >= 500 ? 503 : 502, origin)
        }

        const cloudflarePayload = await cloudflareResponse.json()
        let cloudflareOutput = cloudflarePayload?.result?.response
          ?? cloudflarePayload?.result?.choices?.[0]?.message?.content
          ?? cloudflarePayload?.response
          ?? cloudflarePayload?.choices?.[0]?.message?.content

        if (typeof cloudflareOutput === "string") {
          const cleaned = cloudflareOutput.trim()
            .replace(/^\x60{3}(?:json)?\s*/i, "")
            .replace(/\s*\x60{3}$/, "")
          try {
            cloudflareOutput = JSON.parse(cleaned)
          } catch {
            return response({ error: "No se pudo interpretar el análisis. Inténtalo de nuevo." }, 502, origin)
          }
        }

        if (!cloudflareOutput || typeof cloudflareOutput !== "object") {
          return response({ error: "No se pudo completar el análisis de IA en este momento." }, 502, origin)
        }

        if ((cloudflareOutput as any).response && typeof (cloudflareOutput as any).response === "object") {
          cloudflareOutput = (cloudflareOutput as any).response
        }
        if (batchMode && Array.isArray((cloudflareOutput as any).results)) {
          cloudflareOutput = (cloudflareOutput as any).results
        }

        text = JSON.stringify(cloudflareOutput)
        provider = "Cloudflare Workers AI"
        model = cloudflareModel
      } catch (error) {
        console.error("Cloudflare Workers AI fallback exception", error instanceof Error ? error.name : "unknown")
        return response({
          error: error instanceof Error && error.name === "AbortError"
            ? "El análisis tardó demasiado en responder. Inténtalo de nuevo."
            : "No se pudo completar el análisis de IA en este momento.",
        }, 503, origin)
      } finally {
        clearTimeout(cloudflareTimeout)
      }
    }

    if (providerResponse) {
      const payload = await providerResponse.json()
      text = payload?.candidates?.[0]?.content?.parts?.map((part: any) => part?.text || "").join("") || null
    }

    if (typeof text !== "string" || !text.trim()) {
      return response({ error: "No se pudo completar el análisis de IA en este momento." }, 502, origin)
    }

    let parsed: any
    try { parsed = JSON.parse(text) } catch {
      return response({ error: "No se pudo interpretar el análisis. Inténtalo de nuevo." }, 502, origin)
    }

    // Deterministic safeguards override model guesses for unambiguous bank alerts.
    const notificationRule = explicitNotificationRule(description)
    if (notificationRule) parsed = { ...parsed, ...notificationRule }

    function normalizeResult(item: any) {
      const direction = ["income", "expense", "transfer", "unknown"].includes(item.direction) ? item.direction : "unknown"
      const selected = categories.find((categoryItem: any) => categoryItem.name === item.category) || null
      const categoryAllowed = selected && (
        direction === "income" ? ["income", "both"].includes(selected.direction)
          : direction === "expense" ? ["expense", "both"].includes(selected.direction)
            : false
      )
      const category = categoryAllowed ? selected.name : null
      const amountValue = Number(item.amount)
      const amount = Number.isFinite(amountValue) && amountValue > 0 && amountValue <= 10000000
        ? Math.round(amountValue * 100) / 100
        : null
      const confidenceValue = Number(item.confidence)
      const confidence = Number.isFinite(confidenceValue) ? Math.max(0, Math.min(confidenceValue, 0.89)) : 0
      const explanation = String(item.explanation || "No se ha podido explicar el análisis.").trim().slice(0, 280)
      return {
        direction,
        category,
        amount,
        confidence: direction === "unknown" ? Math.min(confidence, 0.49) : confidence,
        explanation,
        provider,
        model,
        classificationSource: item.classificationSource || "model",
        ruleOverride: item.ruleOverride === true,
        requiresReview: true,
      }
    }

    if (batchMode) {
      if (!Array.isArray(parsed)) return response({ error: "No se pudo interpretar el análisis. Inténtalo de nuevo." }, 502, origin)
      const byId = new Map(parsed.map((item: any) => [String(item?.id), item]))
      const results = batchItems.map((item: any) => {
        const candidate: any = byId.get(item.id)
        if (!candidate) return { id: item.id, error: "No se pudo analizar este caso. Inténtalo de nuevo." }
        const notificationRule = explicitNotificationRule(item.description)
        const classified = notificationRule ? { ...candidate, ...notificationRule } : candidate
        return { id: item.id, ...normalizeResult(classified) }
      })
      return response({ ok: true, results }, 200, origin)
    }

    return response({
      ok: true,
      result: normalizeResult(parsed),
    }, 200, origin)
  } catch (error) {
    console.error("finance-ai-lab execution error", error instanceof Error ? error.name : "unknown")
    const message = error instanceof Error && error.name === "AbortError"
      ? "El análisis tardó demasiado en responder. Inténtalo de nuevo."
      : "No se pudo completar la prueba de IA."
    return response({ error: message }, 500, origin)
  }
})
