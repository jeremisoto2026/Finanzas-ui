const DEFAULT_ALLOWED_ORIGINS = [
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "http://localhost:5173",
  "http://localhost:4173",
];

function configuredOrigins() {
  const configured = (Deno.env.get("CORS_ALLOWED_ORIGINS") || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return [...DEFAULT_ALLOWED_ORIGINS, ...configured];
}

function matchesOrigin(origin: string, pattern: string) {
  if (!pattern.includes("*")) return origin === pattern;
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/.]+");
  return new RegExp("^" + escaped + "$").test(origin);
}

export function isAllowedOrigin(origin: string) {
  return Boolean(origin) && configuredOrigins().some((pattern) => matchesOrigin(origin, pattern));
}

export function corsHeaders(origin: string, methods: string) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (isAllowedOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export function handleCors(req: Request, methods: string) {
  const origin = req.headers.get("origin") || "";
  if (origin && !isAllowedOrigin(origin)) {
    return new Response("Origen no autorizado.", {
      status: 403,
      headers: { "Vary": "Origin" },
    });
  }
  if (req.method === "OPTIONS") {
    // A 204 response must not include a body.
    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin, methods),
    });
  }
  return null;
}