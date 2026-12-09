# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

La misma interfaz React se sirve en la web (Vercel) y dentro de la app Android (Capacitor, con módulos nativos en Kotlin: widget, bloqueo con huella, lectura de avisos del banco). El aspecto debe sentirse de app instalada en el móvil, no de página web.

## Users

Primero, el propietario y su familia en España, que gestionan su dinero personal y familiar en euros, casi siempre desde el móvil. Más adelante, la app se publicará para otras personas (Play Store y web pública), así que debe entenderse sin explicaciones del propietario.

## Product Purpose

Saber en todo momento cuánto dinero se puede gastar de verdad. La app reúne cuentas, gastos, ingresos, traspasos, compromisos, deudas, compras a cuotas, reservas y recordatorios, y descuenta lo que ya está comprometido para mostrar el dinero disponible. Éxito: abrir la app y entender la situación del mes en un vistazo.

## Positioning

No es un agregador bancario ni una app de presupuestos genérica: calcula el dinero realmente disponible restando pagos futuros, cuotas y reservas, y en Android detecta movimientos a partir de los avisos del banco para confirmarlos con un toque. Los datos financieros se quedan en la cuenta del usuario.

## Operating Context

- Uso diario y breve en el móvil, a menudo de noche: abrir, mirar el disponible, apuntar un gasto, revisar un aviso.
- Sesiones más largas en escritorio para revisar el mes, el calendario de pagos y las deudas.
- Widget de Android con el saldo; bloqueo con huella; recordatorios nativos.

## Capabilities and Constraints

- Importes en céntimos enteros; moneda euro; formato español.
- Interfaz y mensajes en español.
- Supabase con RLS; ningún secreto en el cliente.
- Funciones que deben conservarse: dinero disponible, resumen mensual, gastos por categoría, próximos pagos, cuentas, gastos, ingresos, traspasos, compromisos, deudas y reposiciones, compras a cuotas, reservas, metas de ahorro, calendario, recordatorios, movimientos por revisar, importar extracto, ajustes y privacidad.

## Brand Commitments

- Nombre: «Finanzas».
- Logo actual: cuadrado azul noche con anillo verde y arco dorado y una F blanca (`public/finanzas-icon.svg`, `public/finanzas-logo-horizontal-*.svg`). Se mantiene tal cual.
- El color verde de la interfaz no es obligatorio.

## Evidence on Hand

No hay testimonios, clientes, cifras de uso ni precios. No se deben inventar.

## Product Principles

1. El dinero disponible es lo primero que se ve y lo que se entiende antes que nada.
2. Apuntar o confirmar un movimiento cuesta segundos.
3. Calma y confianza: nada alarma sin motivo; el rojo solo cuando hay un problema real.
4. Privacidad visible: el usuario sabe qué se guarda y quién lo ve.

## Accessibility & Inclusion

Legible en el móvil de noche: texto mínimo de 12 px, contraste AA, objetivos táctiles de 44 px, respeto a «reducir movimiento».
