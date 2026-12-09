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

Criterio: solo donde ayuda (respuesta, continuidad espacial o evitar un salto brusco). Las acciones que se repiten cientos de veces al día (barra inferior, cambio de pantalla) no se animan.

- Curva: `--finance-ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- Pulsar un botón: `scale(0.97)`, 160 ms.
- Entrada de diálogos: fundido y subida de 8 px, 220 ms. Fondo oscuro: fundido 200 ms.
- Menú rápido de Añadir: `quick-menu-in` (ya existente).
- Movimiento reducido (`prefers-reduced-motion`): nada se desplaza ni escala; los cambios de color y opacidad siguen con un fundido de 150 ms y el indicador de carga sigue girando.
- No animar cifras, gráficos ni datos que el usuario está leyendo.

## Patrones de interfaz

- Un solo botón de añadir por pantalla (en la cabecera: «Añadir»).
- En el móvil, «Cerrar sesión» solo en el menú Más, nunca junto a «Añadir».
- Diálogos: `role="dialog"` y `aria-modal="true"` dentro de un contenedor `fixed inset-0 flex`. En el móvil (< 640 px) se convierten solos en hoja inferior: ancho completo, esquinas superiores redondeadas, asa y subida de 320 ms (`cubic-bezier(0.32, 0.72, 0, 1)`). En escritorio son ventanas centradas.
- Filtros en cabeceras de listas: `FinanceSelect` con `compact` (píldora de una línea, sin icono).
- Cargas: silueta (`animate-pulse` sobre `bg-slate-800`) con el texto para lector de pantalla, no un texto suelto.
- Estados vacíos: frase que explica qué falta y cómo resolverlo, con su botón cuando aplica.
- Textos largos de privacidad o explicación: plegados en un `<details>` con un título claro.
- Interfaz y mensajes en español.
