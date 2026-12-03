# Requisitos manuales para desplegar la Fase 2 en Preview

Este documento evita que el código de la Fase 2 se despliegue antes de que su base de datos y su allowlist CORS estén preparados.

## 1. Migraciones de Supabase

**Proyecto de Preview:** `brkckgaicoqkqdcwwftm`

Antes de fusionar el PR de Fase 2, aplica en Preview y en este orden las tres migraciones nuevas:

1. `supabase/migrations/20261203010000_rpc_category_account_lookup.sql`
   - Crea `get_or_create_category` y `get_or_create_account`.
   - Añade un índice de búsqueda normalizada para cuentas.
2. `supabase/migrations/20261203020000_user_rate_limits.sql`
   - Crea el contador privado por usuario y ámbito.
   - Publica `consume_user_rate_limit(text)` con límites fijos dentro de SQL.
3. `supabase/migrations/20261203030000_auth_user_profile_category_trigger.sql`
   - Crea el trigger de alta de usuario.
   - Rellena perfiles y catálogo universal para usuarios existentes sin borrar categorías personalizadas.

No he ejecutado estas migraciones ni he conectado a la base de datos. Revisa cada archivo y confirma que se aplicó correctamente en Preview antes de fusionar: el cliente y las Edge Functions nuevas dependen de estos RPC y del trigger. No las apliques en Production como parte de esta fase.

Comprobaciones sugeridas en el SQL Editor de Preview:

```sql
select proname
from pg_proc
where proname in (
  'get_or_create_category',
  'get_or_create_account',
  'consume_user_rate_limit',
  'handle_new_user_finance_profile'
)
order by proname;

select relrowsecurity
from pg_class
where oid = 'public.user_api_rate_limits'::regclass;

select tgname
from pg_trigger
where tgrelid = 'auth.users'::regclass
  and not tgisinternal
  and tgname = 'on_auth_user_created_finance';
```

Deben aparecer las cuatro funciones, `relrowsecurity = true` y el trigger `on_auth_user_created_finance`.

## 2. CORS en Vercel y Supabase

La allowlist ya no está escrita en el código. Antes de desplegar la versión nueva, configura `CORS_ALLOWED_ORIGINS` en los dos lados:

- **Vercel Preview:** `https://finanzas-ui-preview.vercel.app,https://finanzas-*-jeremis-projects-53da5f18.vercel.app,capacitor://localhost,https://localhost,http://localhost:5173`
- **Vercel Production:** `https://finanzas-ui-seven.vercel.app,capacitor://localhost,https://localhost`
- **Supabase Preview Edge Functions:** `https://finanzas-ui-preview.vercel.app,https://finanzas-*-jeremis-projects-53da5f18.vercel.app,capacitor://localhost,https://localhost`
- **Supabase Production Edge Functions:** `https://finanzas-ui-seven.vercel.app,capacitor://localhost,https://localhost`

La lista admite varios orígenes separados por comas. El patrón de Preview está acotado al subdominio del proyecto Vercel; no uses `*` como origen completo. Mantén las entradas móviles `capacitor://localhost` y `https://localhost`.

Configura las variables en Vercel para los entornos Preview y Production, y en los secretos de Edge Functions de cada proyecto Supabase. Los secretos de Preview y Production deben seguir separados.

## 3. Proveedor del Laboratorio IA

`FINANCE_AI_PROVIDER` selecciona el proveedor principal:

- `cloudflare`: opción predeterminada actual.
- `gemini`: usa Gemini como proveedor principal y mantiene Cloudflare como respaldo cuando esté configurado.

Si se selecciona Gemini, configura `GEMINI_API_KEY` como secreto de Edge Functions. No se muestra al usuario el nombre del proveedor ni los detalles de cuotas/infraestructura en los errores.

## 4. Orden de despliegue

1. Revisa y aplica las tres migraciones solo en Preview.
2. Configura `CORS_ALLOWED_ORIGINS` y `FINANCE_AI_PROVIDER` en Preview.
3. Fusiona el PR de Fase 2 cuando los checks estén verdes.
4. Comprueba login, creación de categoría, gasto/ingreso, cuentas, transferencias, reservas, deudas, dashboard y captura de notificaciones en la APK Preview.
5. No promociones estos cambios a Production sin autorización expresa y sin repetir la preparación de variables y migraciones en Production.
