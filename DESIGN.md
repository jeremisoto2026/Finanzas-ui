# Diseño de Finanzas

Reglas visuales de la app (web y APK Android, que comparten la misma interfaz). Describe lo que ya existe en el código; todo lo nuevo debe seguirlas. Los valores salen de `src/styles/globals.css` y `tailwind.config.js`.

## Carácter

Una herramienta de uso diario para dinero propio y familiar: tranquila, precisa y legible en el móvil, a menudo de noche. Tema oscuro único. La marca vive en los detalles (el verde de acción, cifras tabulares, bordes finos), no en la decoración.

## Color

| Papel | Valor | Uso |
|---|---|---|
| Fondo | `#0b0e12` (`--finance-bg`) | Fondo de toda la app |
| Superficie | `#12161c` (`--finance-surface`, `bg-slate-900`) | Tarjetas y paneles |
| Superficie elevada | `#181d25` (`--finance-surface-raised`) | Botones secundarios, estados hover |
| Borde | `rgba(255,255,255,0.07)` (`border-white/[0.06–0.08]`) | Separación de superficies |
| Texto | `#f2f4f7` (`text-slate-100`) | Títulos y cifras |
| Texto secundario | `#9aa4b2` (`text-slate-400`) | Descripciones, etiquetas |
| Texto terciario | `#7d8796` (`text-slate-500`) | Solo texto de apoyo; contraste 5,2:1, no bajar de aquí |
| Acción | `#3ecf8e` / `emerald-400` | Botón principal, enlaces, estado activo |
| Problema | `rose-400` / `rose-300` | Saldos negativos, disponible en negativo, errores y los importes de la pantalla Gastos (cada gasto, total del día y total del periodo) |
| Atención | `amber-300` / `amber-400` | Pendientes por revisar, reservado, vencimientos |
| Ingreso | `emerald-300` / `emerald-400` | Importes de ingreso |

La paleta `slate` está redefinida en `tailwind.config.js`: no es la de Tailwind por defecto.

**No usar:** degradados morados, violetas o cian; texto con degradado (`bg-clip-text`); colores escritos a mano (`#...`) en los componentes cuando existe el equivalente de la tabla.

## Tipografía

- Familia: Inter Variable (respaldo: fuentes del sistema).
- Tamaño mínimo: 12 px (`text-xs`). Solo celdas del calendario y la burbuja de avisos bajan a 11 px. Nunca 9 o 10 px.
- Campos de formulario: 16 px en pantallas táctiles (lo fuerza `globals.css`; si no, iOS amplía la página).
- Cifras de dinero: `tabular-nums` siempre, para que no bailen al cambiar.
- Títulos de página: `text-2xl` a `text-3xl`, `font-semibold`, `tracking-tight`.

## Forma y espacio

- Radios: `rounded-xl` para botones y campos, `rounded-2xl` para tarjetas y diálogos, `rounded-full` para avatares e insignias.
- Objetivos táctiles: mínimo 44 × 44 px (`min-h-11`, `h-11 w-11`).
- Ancho de contenido: una columna (`max-w-xl`) en el móvil; en escritorio la pantalla de inicio usa dos columnas (`lg:max-w-6xl`).
- Sombras: solo en diálogos (`shadow-2xl`). Nada de halos de color.

## Movimiento

Criterio: solo donde ayuda (respuesta, continuidad espacial o evitar un salto brusco). Lo que se repite muchas veces al día se anima de forma casi imperceptible (menos de 200 ms); lo que pasa pocas veces puede lucirse más.

- Curva: `--finance-ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- Pulsar un botón: `scale(0.97)`, 160 ms.
- Entrada de diálogos: fundido y subida de 8 px, 220 ms. Fondo oscuro: fundido 200 ms.
- Menú rápido de Añadir: `quick-menu-in` (ya existente).
- Movimiento reducido (`prefers-reduced-motion`): nada se desplaza ni escala; los cambios de color y opacidad siguen con un fundido de 150 ms y el indicador de carga sigue girando.
- Cambio de pantalla: desliz de 14 px y fundido, 200 ms; hacia la izquierda al avanzar en la barra y hacia la derecha al volver. La barra inferior marca la pestaña con una línea verde que se desliza.
- Selectores Semana/Mes/Año: el fondo de la opción activa se desliza (260 ms). Los menús crecen desde su botón (160 ms).
- Hojas en el móvil: se cierran arrastrando hacia abajo desde el asa o desde arriba del todo (más de 110 px o un gesto rápido).
- Filas de gastos e ingresos: deslizar a la izquierda muestra Editar y Anular; al anular, la fila se pliega (240 ms). Siempre hay botón alternativo.
- Toque en Android: onda que sale del dedo. Vibración en la APK: suave al cerrar o elegir, de éxito al guardar y de error al fallar.
- Guardar: el botón muestra un indicador mientras guarda; al terminar aparece un aviso abajo con una marca ✓ que se dibuja. Si falla, el mensaje de error tiembla.
- Avisos de página y «Movimientos por revisar»: bajan 8 px con fundido (280 ms).
- Barras de progreso: se rellenan hasta su nuevo valor (600 ms). El calendario desliza los días según el mes al que vas.
- Cifra de «Dinero disponible»: al cambiar pasa al nuevo valor en 600 ms; al entrar en la pantalla no se anima.
- Tirar hacia abajo para actualizar (móvil): con la página arriba del todo y sin hojas abiertas.
- Logo: el anillo verde y el arco dorado se dibujan y aparece la F (bienvenida); en la carga, además, late.
- Acceso en la APK: pantalla propia sin la página de presentación; el logo se dibuja, el nombre y el formulario suben por orden y una luz suave se mueve detrás. En la web, la portada entra por orden y las secciones aparecen al bajar.
- Inicio: al abrir la app las tarjetas entran por orden (60 ms entre ellas); al volver desde otra pantalla aparecen sin más.
- Botones principales (Gasto, Ingreso, Traspaso, +, Guardar): se hunden al pulsar (0,93) y vuelven con un pequeño rebote (460 ms).
- Movimiento recién guardado: brillo rojo (gasto) o verde (ingreso) de 1,7 s en su fila.
- Anular: la fila se pliega y el aviso ofrece «Deshacer» durante 5 s, con una línea que se vacía. Se anula en el servidor al acabar el tiempo o al salir de la app.
- Listas vacías: el icono flota despacio y salen ondas suaves.
- Barras de categorías y metas: crecen desde la izquierda al aparecer.
- Celebración (solo meta conseguida y deuda saldada): confeti breve de 1,4 s. No se usa para el día a día ni para el cierre de mes.
- Resumen de Gastos e Ingresos: deslizarlo a la derecha o a la izquierda cambia de periodo (sigue al dedo con resistencia); el total pasa al nuevo valor en 500 ms. Si el cambio supera el 200 %, se dice en euros («▲ 332,42 € más que el mes anterior»).
- Filtros de categoría: el fondo blanco del elegido se desliza al nuevo (320 ms).
- Barra inferior: la pestaña elegida salta un poco, su icono se rellena y su fondo crece.
- Barra superior: al bajar se compacta (título al 90 %, sombra y «Añadir» queda en solo el + en el móvil).
- Tocar un movimiento: su formulario crece desde la fila (380 ms).
- Calendario: el día de hoy late suave y la agenda del día sube al elegir otro.
- Revisar: al confirmar o descartar un movimiento, su tarjeta se pliega (240 ms) y abajo sale el aviso con ✓.
- Cambiar de periodo en Gastos e Ingresos: la lista entra desde el lado hacia el que vas (14 px y fundido, 200 ms).
- Desplegables (`Collapsible` y `<details>`): se abren y se cierran en 220 ms; la flecha gira.
- Totales de Cuentas y Reservas: pasan al nuevo valor en 500 ms, como «Dinero disponible».
- Interruptores: la bolita llega con un pequeño rebote (280 ms) y se estira al pulsar.
- No animar gráficos ni datos que el usuario está leyendo, salvo el paso suave de un valor a otro.

## Patrones de interfaz

- Un solo botón de añadir por pantalla (en la cabecera: «Añadir»).
- En el móvil, «Cerrar sesión» solo en el menú Más, nunca junto a «Añadir».
- Diálogos: `role="dialog"` y `aria-modal="true"` dentro de un contenedor `fixed inset-0 flex`. En el móvil (< 640 px) se convierten solos en hoja inferior: ancho completo, esquinas superiores redondeadas, asa y subida de 320 ms (`cubic-bezier(0.32, 0.72, 0, 1)`). En escritorio son ventanas centradas.
- Filtros en cabeceras de listas: `FinanceSelect` con `compact` (píldora de una línea, sin icono).
- Cargas: esqueleto con la forma de la pantalla (`Skeleton`, clase `finance-skeleton`: un brillo lo recorre) y el texto para lector de pantalla, no un texto suelto.
- Estados vacíos: frase que explica qué falta y cómo resolverlo, con su botón cuando aplica.
- Textos largos de privacidad o explicación: plegados en un `<details>` con un título claro.
- Interfaz y mensajes en español.

## Propuestas y etiquetas

- **Propuesta en un formulario** (devolución de préstamo): tarjeta `sky` suave (`border-sky-400/25 bg-sky-500/[0.07]`) con icono, una pregunta en negrita y una casilla de al menos 44 px. Nunca se aplica sola: el usuario la marca.
- **Sugerencia de importe** (presupuesto): píldora esmeralda «Usar 20,00 €» con `Sparkles` y, al lado, los datos en que se basa. Se calcula en céntimos.
- **Etiquetas**: se escriben con `#` en el concepto; en la fila aparecen en `text-emerald-300/80` tras el método. La tira «Por etiqueta» es una fila con scroll horizontal de píldoras (min 44 px); su contenedor lleva `relative` para que el texto `sr-only` no se salga.
- **Gasto compartido**: sección plegable opcional (`details`) al final del formulario de gasto nuevo, con el reparto explicado en una frase (`aria-live`).
- **Revisar varios gastos**: diálogo con una tarjeta por gasto; concepto a todo el ancho, importe y fecha en dos columnas, categoría y cuenta a todo el ancho. Los que fallan quedan en rojo con su error.
