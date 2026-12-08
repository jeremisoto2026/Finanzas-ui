# Registro de cambios

Todos los cambios relevantes de Finanzas. Las versiones siguen el número de la APK
(`android/gradle.properties`) y el campo `version` de `package.json`.
Las versiones marcadas como **Preview** aún no están en producción.

## 1.0.58 · Preview

### Mejorado
- **Formulario de compras a cuotas renovado**: se puede indicar el importe total o lo que cuesta cada cuota, con coma decimal, botones rápidos para el número de cuotas (3, 6, 10, 12, 18, 24, 36) y la domiciliación como método de pago.
- **Vista previa del calendario mientras escribes**: muestra cuánto se paga en cada cuota, cuándo empieza y cuándo termina, y la lista completa de cuotas antes de guardar.
- **Precio al contado opcional**: si lo indicas, la app calcula cuánto te cuesta financiar la compra (diferencia y porcentaje).
- **Cuotas ya pagadas antes de usar la app**: al crear la compra puedes marcar las primeras cuotas como pagadas sin generar gastos repetidos.
- Al editar una compra se conservan las cuotas ya pagadas y el importe pendiente se reparte entre las que faltan.
- Las tarjetas avisan de las cuotas vencidas sin pagar, muestran lo pagado, lo que falta, la próxima cuota y la fecha de fin, y se ordenan por la próxima cuota. El calendario de cada compra se abre y cierra con un toque.

## 1.0.57 · Preview

### Nuevo
- **Importe real de los pagos fijos**: al marcar un pago fijo como pagado se puede escribir lo que se pagó de verdad (por ejemplo 298,31 € en lugar de los 300 € previstos). El movimiento se guarda con el importe real y se avisa de la diferencia («1,69 € menos de lo previsto»). Funciona desde Ajustes y desde el calendario.
- **Pagos fijos de importe variable**: nueva casilla «El importe cambia cada vez». El importe previsto pasa a ser la media de los tres últimos pagos reales y se marca con «≈».
- **Historial previsto frente a real** en cada pago fijo: los últimos pagos con su diferencia, la media pagada y el total.
- **La app recuerda el comercio**: cuando vinculas un gasto detectado con un pago fijo, la próxima vez ese comercio se reconoce solo aunque el importe cambie un poco. Se puede olvidar desde el historial del pago fijo.
- Si un gasto detectado no encaja por importe pero sí por categoría o nombre, se ofrece igualmente vincularlo a mano con un aviso de la diferencia.

## 1.0.56 · Preview

### Mejorado
- **Logotipo revisado**: la «F» del emblema queda centrada a la vista dentro del anillo; antes se veía desplazada a la izquierda.
- El icono de iPhone (pantalla de inicio) ocupa todo el cuadrado; antes aparecía con un marco negro alrededor.
- La pantalla de bloqueo con huella de Android usa el mismo emblema que el icono de la app (anillo en tres tramos y la «F» a su tamaño); antes la «F» casi tocaba el borde.
- Los archivos del logotipo son más ligeros: se han quitado degradados que no se usaban.

## 1.0.55 · Preview

### Mejorado
- **Informe de Excel rediseñado para verse bien en el móvil**: el resumen ocupa cuatro columnas estrechas que caben en la pantalla del teléfono, con los gráficos debajo de cada tabla en lugar de a la derecha.
- Nueva cabecera oscura con el logotipo encima del título; antes el logotipo tapaba la primera letra del título en algunas aplicaciones.
- En las hojas de detalle el importe va justo después del concepto, para verlo sin desplazarse a la derecha.
- Los textos se guardan en el formato estándar de Excel, más compatible con las aplicaciones de hojas de cálculo del móvil.
- Al imprimir, el resumen sale en A4 vertical, centrado y con saltos de página que no parten los gráficos ni las tablas.

## 1.0.54 · Preview

### Nuevo
- **Informe de Excel al descargar gastos o ingresos**: el botón de descarga abre un menú con «Informe de gastos» (o de ingresos), «Informe de gastos e ingresos» y «Datos en CSV».
- El informe tiene una hoja de resumen con el logotipo, el periodo, los totales, el balance, la tasa de ahorro, el gasto medio diario, el reparto por categoría con porcentajes, la evolución por semanas o meses y el reparto por cuenta, con gráficos de anillo y de columnas.
- Las hojas «Gastos» e «Ingresos» llevan el detalle con filtros, la cabecera fija y el total; el resumen se calcula con fórmulas, así que se actualiza si corriges algo en el detalle.
- Está preparado para imprimir en A4 apaisado sin que los gráficos queden partidos entre páginas.
- En Android se guarda en Descargas/Finanzas y se abre con Excel u otra aplicación de hojas de cálculo.

## 1.0.53 · Preview

### Mejorado
- **Extractos mensuales en PDF de BBVA**: se leen las fechas sin año («02/11»), tomando el año de la cabecera del extracto, y la fecha valor.
- En los pagos con tarjeta el concepto es el comercio (por ejemplo «MERCADONA BENIMACLET VALENCIA») y ya no se guarda el número de la tarjeta.
- En ingresos de efectivo y retiradas en cajero se conserva el concepto del banco en lugar del código del cajero.

## 1.0.52 · Preview

### Corregido
- **Importar extractos en PDF**: fallaba siempre con «No se pudo leer el archivo». El PDF se leía bien, pero al terminar se usaba una función de pdf.js que ya no existe en su versión 6. Ahora se libera correctamente.
- El lector de PDF usa la versión de pdf.js compatible con navegadores y WebView de Android más antiguos.

## 1.0.51 · Preview

### Mejorado
- **Metas de ahorro rediseñadas**: ahora tienen su propio apartado en Reservas, con tarjetas que muestran el progreso («540 € de 1.200 €»), la fecha y cuánto ahorrar al mes.
- **Aportar y retirar en un toque**: cada meta tiene «Aportar» (con el importe sugerido del mes) y «Retirar». Ya no hace falta editar la reserva para sumar dinero.
- **«Nueva meta» separada de «Nueva reserva»**, con un formulario corto: para qué ahorras, cuánto en total, para cuándo y cuánto apartas para empezar.

### Corregido
- En la web, las metas de ahorro no se cargaban porque la API no devolvía el objetivo ni la fecha de la reserva.

## 1.0.50 · Preview

### Nuevo
- **Metas de ahorro**: cada reserva puede tener una meta (importe y fecha opcional). Se ve el porcentaje, lo que falta y cuánto ahorrar al mes para llegar.
- **Comparación con el mes anterior**: la tarjeta del mes en Inicio indica si gastas más o menos que el mes pasado «a estas alturas».
- **Restaurar una copia**: en Ajustes › Tus datos se puede elegir el JSON exportado. Solo añade las cuentas, gastos e ingresos que falten, sin borrar nada ni duplicar.
- **Widget de Android «Dinero disponible»**: muestra tu dinero disponible en la pantalla de inicio y se actualiza al abrir la app. Se borra al cerrar sesión.

### Mejorado
- **Aprendizaje de categorías**: cuando corriges a mano la categoría de un gasto, la app aprende esa categoría para el comercio.

## 1.0.49 · Preview

### Nuevo
- **Primeros pasos**: al entrar por primera vez, la app pregunta si das consentimiento para el procesamiento externo con IA, cuánto dinero tienes en efectivo (la cuenta Efectivo queda activada) y si quieres importar un extracto.
- **Extractos en PDF**: Importar extracto lee también PDF además de CSV. El PDF se lee en el móvil y no se envía a ningún servidor; las filas con tipo dudoso se marcan para revisarlas.
- **Cuenta detectada**: al revisar un gasto o ingreso detectado, si la app ya sabe de qué cuenta es (por el aviso o por la app del banco vinculada), se muestra como «Detectada automáticamente» con un botón «Cambiar» en lugar de preguntarla.

### Mejorado
- **Ajustes** es ahora un menú corto (Categorías, Apps del banco, Inteligencia artificial, Bloqueo y Tus datos) en lugar de una página muy larga.
- **Más**: un solo acceso «Perfil y ajustes»; Recordatorios pasa a Planificación.
- **Categorías**: cabecera y filtros en menos espacio; se muestran 6 y el resto con «Ver las restantes».
- **Recordatorios (Android)**: rediseño por grupos (Cuándo avisarte, Pagos y cuotas, Alertas inteligentes) con el estado de los avisos arriba.

## 1.0.48 · Preview

### Nuevo
- **Capacitor 9**: la app Android se actualiza a Capacitor 9 y a las herramientas de compilación de Android más recientes. No cambia nada visible; elimina el último aviso de seguridad de las dependencias.
- **Aviso de errores (opcional)**: si se configura una clave de Sentry, los fallos de la app llegan al propietario para corregirlos. Sin la clave no se activa nada. Solo se envía el error técnico: ni usuario, ni importes, ni correos, ni clics, ni direcciones con datos.

### Corregido
- Android: la descripción del permiso «Acceso a notificaciones» decía «Revolut y Google Wallet». Ahora explica que solo se leen las apps bancarias que autorices (por ejemplo BBVA o Revolut).

### Mejorado (interno)
- Ingresos se divide en cabecera del periodo, resumen por categoría y lista, como ya se hizo en Gastos.

## 1.0.47 · Preview

### Corregido
- **Exportar en Gastos e Ingresos**: el botón de descarga no hacía nada en Android. Ahora guarda un CSV del listado filtrado en Descargas/Finanzas y muestra dónde se guardó. En la web descarga el archivo. El CSV usa «;» y coma decimal para abrirse bien en Excel en español.
- Reservas: «1 reservas activas» pasa a «1 reserva activa».

### Mejorado
- **Colores de importes**: en Gastos, el total del periodo, los totales por día y cada movimiento se ven en rojo; en Ingresos, también los totales por día en verde.
- **Menú Más** reorganizado en tres bloques (Dinero, Planificación y herramientas, Ajustes). Cada opción tiene icono de color y una línea de ayuda. Se quitan Calendario y Movimientos pendientes, que ya están en la barra inferior.
- **Deudas y préstamos**: el importe pendiente va en verde (te deben) o rojo (debes). «Registrar pago/cobro» es el botón principal; editar y eliminar pasan a iconos.
- **Presupuestos y pagos fijos**: el resumen destaca el coste fijo mensual y agrupa cuotas y presupuesto en una sola tarjeta.
- **Recordatorios**: sin caja dentro de caja ni título repetido.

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
