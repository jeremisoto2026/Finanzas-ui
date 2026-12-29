# Seguridad y configuración de Android

## Configuración pública por entorno

Los valores públicos que se incorporan a la APK ya no se escriben en Gradle ni en los workflows. Configura estas **GitHub Actions repository variables** en Settings → Secrets and variables → Actions → Variables:

| Variable | Valor |
|---|---|
| `FINANZAS_PREVIEW_SUPABASE_URL` | URL del proyecto Supabase Preview |
| `FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY` | Publishable key de Supabase Preview |
| `FINANZAS_PROD_SUPABASE_URL` | URL del proyecto Supabase Producción |
| `FINANZAS_PROD_SUPABASE_PUBLISHABLE_KEY` | Publishable key de Supabase Producción |
| `FINANZAS_GOOGLE_WEB_CLIENT_ID` | ID de cliente OAuth de tipo Web de Firebase/Google |

Son identificadores y claves públicas de cliente; **no** son secretos de servidor. Nunca coloques aquí `service_role`, contraseñas de firma ni tokens privados.

Los workflows conservan las claves de firma como GitHub Actions **secrets** separados:
- Preview: `FINANZAS_PREVIEW_KEYSTORE_BASE64`, `FINANZAS_PREVIEW_KEYSTORE_PASSWORD`, `FINANZAS_PREVIEW_KEY_ALIAS`, `FINANZAS_PREVIEW_KEY_PASSWORD`.
- Producción: `FINANZAS_PROD_KEYSTORE_BASE64`, `FINANZAS_PROD_KEYSTORE_PASSWORD`, `FINANZAS_PROD_KEY_ALIAS`, `FINANZAS_PROD_KEY_PASSWORD`.

El workflow Preview compila el build type `preview`: APK no depurable, firmada con la clave Preview, minificada y conectada únicamente a Supabase Preview (`com.finanzas.mobile.preview`). El build type `release` conserva el application ID `com.finanzas.mobile` y Supabase Producción. No intercambies variables ni keystores entre ambos entornos.

## Versionado

La versión Android tiene una única fuente en `android/gradle.properties`:
- `finanzas.versionCode`: entero que debe aumentar en cada publicación Android.
- `finanzas.versionName`: versión visible para el usuario.

Actualiza ambos valores en el mismo cambio de versión.

## Restricción de la API key de Firebase

`android/app/google-services.json` contiene una API key de cliente Firebase. No es una contraseña ni sustituye Auth/RLS, pero debe restringirse en Google Cloud:

1. Abre Google Cloud Console y selecciona el proyecto `finanzas-515300`.
2. En APIs & Services → Credentials, abre la API key utilizada por Firebase Android.
3. En **Application restrictions**, selecciona **Android apps**.
4. Añade las dos aplicaciones:
   - `com.finanzas.mobile` (Producción).
   - `com.finanzas.mobile.preview` (Preview).
5. Para cada paquete, añade la huella SHA-1 del certificado que firma sus APK. Huellas identificadas en esta rama:
   - Preview `com.finanzas.mobile.preview`: `8f93e8d2b26e115cd471c2cb8baaafce210bf490` (verificada con `apksigner` sobre la APK Preview minificada del workflow).
   - Producción `com.finanzas.mobile`: `ea535d2b20bab1901fe40013acdd8ad16516ca95` (verificada con `apksigner` sobre la última APK Production firmada por CI; coincide con `google-services.json`).

   Obtén cada huella desde el keystore correspondiente:
   ```bash
   keytool -list -v -keystore ruta/al/keystore.jks -alias ALIAS
   ```
   Usa el keystore Preview para el paquete Preview y el keystore Producción para el paquete de Producción. No compartas contraseñas ni archivos JKS.
6. Guarda los cambios y comprueba Google Sign-In y FCM en una APK Preview instalada en un dispositivo real. Repite la comprobación de Producción solo en una ventana de mantenimiento/publicación autorizada.

7. En **API restrictions**, limita la key a las APIs de Firebase/Google que realmente utiliza la app. Antes de guardar, revisa los servicios habilitados en el proyecto y valida FCM y Credential Manager; no bloquees APIs requeridas por Firebase.

No se ha cambiado `google-services.json` ni la configuración de Firebase Console en este PR. La restricción de la key requiere una acción del propietario en Google Cloud Console y las huellas SHA-1 de los keystores.

## Revisión de privacidad del código nativo

- `NotificationCaptureService` comprueba la lista de paquetes autorizados por el usuario antes de leer extras o contenido de notificaciones. Google Wallet solo se lee si el usuario la autoriza en esa misma lista; de sus avisos se toma el banco emisor y se quitan los últimos dígitos de la tarjeta.
- Los logs revisados registran eventos técnicos, identificadores de paquete y resultados de clasificación; no escriben el texto ni el importe de las notificaciones.
- `EncryptedPreferences` cifra los valores con AES-256-GCM y una clave generada/guardada en Android Keystore. Los datos no descifrables se descartan sin exponer su contenido.
