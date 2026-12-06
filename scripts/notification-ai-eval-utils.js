export function isWorkersAiDailyQuotaError(status, body) {
  const raw = String(body || "");
  let payload = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    // Cloudflare may return a plain-text error body.
  }

  const pending = [payload];
  while (pending.length) {
    const value = pending.pop();
    if (value == null) continue;
    if (typeof value === "number" || typeof value === "string") {
      if (String(value).trim() === "4006") return true;
      continue;
    }
    if (Array.isArray(value)) {
      pending.push(...value);
      continue;
    }
    if (typeof value === "object") {
      for (const [key, nested] of Object.entries(value)) {
        if (key.toLowerCase() === "code" && String(nested).trim() === "4006") return true;
        pending.push(nested);
      }
    }
  }

  return /(?:daily|free)\s+(?:workers\s+ai\s+)?(?:free\s+)?allocation.{0,80}(?:exhausted|exceeded|limit)|(?:quota|allocation).{0,80}(?:exhausted|exceeded)/i.test(raw) ||
    (status === 429 && /daily free|free allocation/i.test(raw));
}
