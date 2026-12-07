# Registro de cambios

Todos los cambios relevantes de Finanzas. Las versiones siguen el número de la APK
(`android/gradle.properties`) y el campo `version` de `package.json`.
Las versiones marcadas como **Preview** aún no están en producción.

## 1.0.46 · Preview

### Corregido
- Gestión financiera → Compras a cuotas: el botón «Cancelar» al editar importes y fechas de las cuotas daba error y no cerraba la edición. Ahora la cierra sin guardar.

### Mejorado (interno, sin cambios visibles)
- Las pantallas más grandes se dividen en piezas más pequeñas y fáciles de mantener:
  - Gestión financiera: de 1.350 a unas 365 líneas, con un hook por sección (pagos fijos, compras a cuotas y presupuestos).
  - Gastos: formulario, cabecera del periodo, filtros y lista en componentes propios.
  - Calendario: cuadrícula del mes, agenda del día y diálogo de pago en componentes propios.
  - Capturas automáticas: la lógica se reparte entre bandeja, compras e ingresos.
- ESLint detecta ahora variables sin definir y sin usar. Así se encontró el fallo de «Cancelar».

## 1.0.45 · Preview

### Corregido
- Android: «Importar extracto» se cerraba con un error al mostrar la lista. La app pedía las categorías de ingresos y recibía la lista de ingresos. Ahora Android lee las categorías de ingresos reales, y el formulario de ingresos ya no muestra una opción «[object Object]» por el mismo motivo.

## 1.0.44 · Preview

### Nuevo
- **Posibles pagos fijos**: en Gestión financiera aparecen los cargos que se repiten (Netflix, Spotify, gimnasio…) y aún no son pago fijo. «Añadir» abre el formulario ya relleno; nada se guarda sin confirmar.
- **Revisa estos gastos** en Inicio: avisa de posibles cargos duplicados (mismo comercio e importe en uno o dos días) y de gastos muy por encima de lo habitual en su categoría. «Está bien» oculta el aviso en ese dispositivo.
- **Alta rápida con una frase** en el formulario de gasto: «15 € café ayer en Revolut» rellena importe, concepto, fecha, cuenta y categoría. Se interpreta en el móvil, sin enviar el texto a ningún servicio.
- **Importar extracto CSV** (menú Más): lee el CSV del banco (separador `;` o `,`, importes y fechas en formato español, Revolut), muestra los movimientos para revisarlos, desmarca los que ya parecen registrados y los importa tras confirmar. Reimportar el mismo archivo en la misma cuenta no duplica movimientos.

## 1.0.43 · Preview

### Mejorado
- Las cifras muestran siempre el separador de miles (2.166,85 € en lugar de 2166,85 €).
- La web carga en paquetes separados (React, Supabase, React Query, iconos) para aprovechar mejor la caché.
- Cabeceras de seguridad nuevas en la web: Content-Security-Policy y HSTS.
- Políticas de acceso de `fcm_push_tokens` más eficientes (misma regla de acceso).
- Formato de código unificado con Prettier en todo `src`, comprobado en CI.
- Vite 6: elimina el aviso de seguridad de `esbuild` en el servidor de desarrollo.

### Eliminado
- Componentes y utilidades que ya no se usaban, y la librería de gráficos Recharts.

## 1.0.42 · Preview
- Inicio: las deudas sin fecha de vencimiento se muestran aparte («Debes / Te deben») y no cambian la previsión.

## 1.0.41 · Preview
- Inicio: la tarjeta del mes muestra «Debes este mes» (se resta del estimado a fin de mes), «Te deben este mes» (solo informativo) y un aviso de deudas vencidas.

## 1.0.40 · Preview
- Inicio y menú Más rediseñados según la maqueta: cabecera propia, dinero disponible, cuentas, tarjeta del mes, próximos pagos y gasto por categoría.

## 1.0.37 – 1.0.39 · Preview
- Rediseño «oscuro refinado» de todas las pantallas: Gastos e Ingresos por periodo, Revisar, Cuentas, Calendario, Transferencias, Deudas, Reservas, Ajustes, Recordatorios y Gestión financiera.

## Fases anteriores
- **Fase 7 (A–D):** IA de detección de notificaciones bancarias con privacidad reforzada, evaluación medible, aprendizaje de reglas de comercio, pagos en moneda extranjera y detección de traspasos entre cuentas propias. Los movimientos capturados siempre quedan pendientes de confirmación.
- **Fases 1–6:** higiene del repositorio, endurecimiento del backend y RLS, frontend, pruebas, Android (R8, firma, configuración sin literales) y privacidad (exportación y borrado de datos).
