# Recomendaciones de seguridad para el propietario

**Estado: análisis y recomendaciones. No se ha cambiado la configuración del repositorio ni se han rotado claves.**

## 1. Visibilidad del repositorio

El repositorio es público y contiene código de la aplicación, identificadores de proyectos Supabase y configuración cliente de Firebase. Los identificadores y las publishable keys de Supabase son valores públicos por diseño; no conceden acceso de administrador. Las restricciones importantes son Auth, RLS, controles del backend y límites de uso.

**Recomendación:** valorar hacerlo privado si el código, la hoja de ruta o las reglas de negocio deben ser confidenciales. No es una medida que sustituya RLS ni corrige una fuga de secretos. Si se mantiene público, revisar periódicamente historial Git, issues, workflows y artefactos para detectar credenciales privadas.

## 2. Qué no debe rotarse por estar visible

- Supabase publishable keys: no son secretos. Rotarlas únicamente por aparecer en cliente no aporta una mejora proporcional y obliga a actualizar clientes y entornos.
- Firebase Android API key: es una clave de cliente. Mantener restricciones por paquete Android, SHA-1 y APIs necesarias. No confundirla con la cuenta de servicio Firebase.
- IDs y URL de proyectos: identifican servicios, pero no deben tratarse como contraseñas.

## 3. Qué sí debe rotarse si se expone

- Supabase `service_role` o claves secretas equivalentes, contraseña de base de datos.
- Tokens privados de Cloudflare Workers AI o Gemini.
- JSON/clave privada de la cuenta de servicio Firebase.
- Clave privada VAPID.
- `CRON_SECRET` y cualquier token de despliegue, GitHub o Vercel.
- Credenciales de firma Android si el keystore o sus contraseñas se han divulgado.

Rotar primero en Preview, verificar consumidores y revocar el valor anterior después de la validación. Investigar además si la credencial se utilizó indebidamente.

## 4. Acciones que requieren decisión

1. Decidir si el repositorio debe seguir público.
2. Autorizar o no una rotación preventiva concreta, identificando clave y entorno.
3. Mantener las restricciones Firebase ya aplicadas y revisar alertas de uso inusual.
4. No incluir nunca valores privados en Issues, PR, documentación o variables `VITE_*`.

No se ha cambiado la visibilidad del repositorio ni se ha rotado ninguna credencial como parte de la Fase 6.
