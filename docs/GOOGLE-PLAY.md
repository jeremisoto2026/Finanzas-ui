# Publicación en Google Play

Borrador para preparar la ficha y los formularios de Play Console. **Nada se envía a Google sin el propietario.** Los textos son una propuesta; revísalos antes de pegarlos.

## 1. Lo que tiene que hacer el propietario

1. Crear una cuenta de desarrollador en Google Play Console (pago único de 25 USD). Si es una cuenta personal nueva, Google exige una **prueba cerrada con al menos 12 personas durante 14 días** antes de publicar en producción.
2. Política de privacidad: ya redactada en `public/privacidad.html` y servida en `https://finanzas-ui-seven.vercel.app/privacidad` cuando se pase a producción. Responsable: Jeremi Soto. Edad mínima: 16 años. Borrado de copias: máximo 30 días. **Antes de publicarla:** que la revise un abogado.
3. Página de borrado de cuenta: `public/borrar-cuenta.html`, en `https://finanzas-ui-seven.vercel.app/borrar-cuenta`. Es la URL que pide Play Console en «Eliminación de datos».
4. Preparar las capturas de pantalla (mínimo 2, recomendado 4–8, de móvil) y un gráfico destacado de 1024 × 500 px.
5. Correo de contacto público: **pendiente**. El propietario lo crea; después se sustituye `correo-pendiente` en las dos páginas (el test `legal-pages.test.js` comprueba que coincide en ambas).
6. Antes de publicar la política, borrar la copia manual de Producción (esquema `backup_20261208`): contiene datos de usuarios y la política promete que nada se conserva más de 30 días tras borrar una cuenta.

## 2. Ficha de la tienda

- **Nombre (máx. 30):** `Finanzas: gastos y ahorro`
- **Categoría:** Finanzas
- **Etiquetas:** presupuesto, gastos, finanzas personales
- **Descripción breve (máx. 80):**
  `Controla gastos, ingresos, cuentas y deudas. Tus movimientos, siempre bajo tu control.`

**Descripción completa (máx. 4000):**

```
Finanzas te ayuda a saber en todo momento cuánto dinero tienes, en qué lo gastas y qué pagos se acercan.

QUÉ PUEDES HACER
• Registrar gastos e ingresos en segundos, también con una frase: «15 € café ayer en Revolut».
• Ver el saldo de todas tus cuentas y el dinero disponible.
• Organizar presupuestos, pagos fijos y compras a cuotas.
• Llevar deudas y préstamos: lo que debes y lo que te deben.
• Apartar dinero en reservas para tus objetivos.
• Consultar un calendario con los próximos pagos y recibir recordatorios.
• Importar el extracto CSV de tu banco sin duplicar movimientos.
• Exportar tus gastos e ingresos a CSV para abrirlos en Excel.

CAPTURA DE AVISOS DEL BANCO (OPCIONAL)
Si lo activas, Finanzas lee únicamente las notificaciones de las apps bancarias que tú elijas (por ejemplo, BBVA o Revolut) y prepara el movimiento. Nada se registra sin tu confirmación. Puedes desactivarlo cuando quieras desde Ajustes de Android.

PRIVACIDAD
• No pedimos contraseñas ni claves de tu banco.
• Tus datos se guardan cifrados en tránsito y cada usuario solo puede ver los suyos.
• La inteligencia artificial es opcional y está desactivada por defecto.
• Puedes exportar todos tus datos o eliminar tu cuenta desde la app.
• Bloqueo con huella o con el PIN del teléfono.

Finanzas no es un banco, no mueve dinero y no ofrece préstamos ni asesoramiento financiero.
```

## 3. Declaración de funciones financieras

Play Console → Contenido de la aplicación → *Funciones financieras*. Marcar únicamente:

- **Gestión de finanzas personales** (seguimiento de gastos, presupuestos).

No marcar: préstamos, pagos, transferencias, criptomonedas, inversión ni seguros. La app no ofrece ninguno.

## 4. Seguridad de los datos (Data safety)

| Pregunta | Respuesta propuesta |
| --- | --- |
| ¿Recoge o comparte datos? | Sí, recoge. No comparte (los proveedores que procesan datos por cuenta del responsable no cuentan como «compartir» para Google). |
| ¿Cifrado en tránsito? | Sí (HTTPS). |
| ¿El usuario puede pedir el borrado? | Sí: en la app y en la URL pública del apartado 1. |

Tipos de datos recogidos:

| Tipo de Google | Qué es en Finanzas | Obligatorio | Finalidad |
| --- | --- | --- | --- |
| Información personal → Correo electrónico | Inicio de sesión | Sí | Gestión de la cuenta |
| Información personal → Nombre | Perfil de Google, si se inicia sesión con Google | No | Gestión de la cuenta |
| Información financiera → Historial de compras | Gastos registrados o capturados | Sí | Funcionalidad de la app |
| Información financiera → Otra información financiera | Saldos, ingresos, deudas, presupuestos | Sí | Funcionalidad de la app |
| Mensajes → Otros mensajes en la app | Texto de los avisos bancarios autorizados, enviado al servidor para interpretarlo | No (opcional) | Funcionalidad de la app |
| Información y rendimiento de la app → Registros de fallos y diagnósticos | Errores técnicos (solo si se configura Sentry) | No | Analítica (diagnóstico) |
| Identificadores de dispositivo u otros | Token de notificaciones push | No | Funcionalidad de la app |

Marcar todos como **procesados de forma efímera: no** (se guardan) salvo el texto de los avisos, que el servidor no guarda íntegro. Revisa ese punto con la política final.

## 5. Permisos y avisos destacados

- **Acceso a notificaciones** (`NotificationListenerService`): Google exige un **aviso destacado** dentro de la app antes de pedir el permiso. Debe explicar qué se lee, para qué y que es opcional. La pantalla de bienvenida de permisos (`src/components/FirstLoginPermissions.jsx`) ya lo explica y el usuario pulsa un botón antes de que se abran los ajustes de Android. Para la revisión de Google, graba un vídeo corto de ese flujo: lo piden a menudo para este permiso.
- **Notificaciones** (`POST_NOTIFICATIONS`): recordatorios.
- **Internet**.
- La app no usa ubicación en segundo plano, contactos, SMS ni accesibilidad.

## 6. Revisión de privacidad antes de publicar

`docs/POLITICA-PRIVACIDAD-BORRADOR.md` aún tiene campos por completar. Antes de publicar en Play hace falta, como mínimo:

- Responsable y correo de contacto.
- Plazos de conservación (apartado 6 del borrador).
- Edad mínima (recomendado: 18 años, por ser una app de finanzas).
- Revisión por un profesional jurídico.

## 7. Requisitos técnicos

- **Formato:** Play pide un **App Bundle (.aab)**, no una APK. El workflow `android-production.yml` genera los dos en cada compilación: el artefacto `finanzas-mobile-production-apk` para instalar a mano y `finanzas-mobile-production-aab` para subir a Play Console. Ambos van firmados con la clave de producción y el `.aab` se comprueba con `jarsigner`.
- **Firma:** activar *Play App Signing*. La clave actual de producción pasa a ser la clave de subida. Guarda una copia de seguridad fuera del repositorio.
- **Nivel de API:** `targetSdk = 36`; cumple el requisito actual de Google.
- **Identificador:** `com.finanzas.mobile`. No se puede cambiar después de publicar.
- **Versión:** cada subida necesita un `versionCode` mayor (`android/gradle.properties`).
