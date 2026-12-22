import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const darkSurfaces = ['#020617', '#0f172a', '#0f1a2a', '#1e293b']
const mutedForeground = '#94a3b8'

function luminance(hex) {
  const values = hex.match(/[a-f0-9]{2}/gi).map((value) => parseInt(value, 16) / 255)
  const linear = values.map((value) => (
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  ))
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
}

function contrastRatio(foreground, background) {
  const first = luminance(foreground)
  const second = luminance(background)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

test('el texto secundario slate-400 cumple WCAG AA sobre las superficies oscuras usadas', () => {
  for (const background of darkSurfaces) {
    assert.ok(
      contrastRatio(mutedForeground, background) >= 4.5,
      `Contraste insuficiente entre ${mutedForeground} y ${background}`,
    )
  }
})

test('las pantallas financieras auditadas no vuelven a usar texto slate-500/600', () => {
  const paths = [
    'src/pages/Configuracion.jsx',
    'src/components/configuracion/PlanPaymentDialogs.jsx',
    'src/components/configuracion/PagosFijosSection.jsx',
    'src/components/configuracion/PresupuestosSection.jsx',
    'src/components/configuracion/ComprasCuotasSection.jsx',
    'src/components/configuracion/PagoFijoForm.jsx',
    'src/components/configuracion/CompraCuotasForm.jsx',
    'src/components/configuracion/ProximosPagos.jsx',
    'src/components/configuracion/GestionTabs.jsx',
    'src/components/configuracion/GestionAvisos.jsx',
    'src/components/configuracion/SuscripcionesDetectadas.jsx',
    'src/components/ingresos/TablaIngresos.jsx',
    'src/components/ingresos/IncomeFormDialog.jsx',
    'src/components/ingresos/IncomePeriodHeader.jsx',
    'src/components/ingresos/IncomeCategoryBreakdown.jsx',
    'src/components/ingresos/IncomeList.jsx',
    'src/components/gastos/TablaGastos.jsx',
    'src/components/gastos/ExpenseFormDialog.jsx',
    'src/components/ui/AccountMethodPicker.jsx',
    'src/components/gastos/ExpensePeriodHeader.jsx',
    'src/components/gastos/ExpenseCategoryFilters.jsx',
    'src/components/gastos/ExpenseList.jsx',
    'src/components/calendario/CalendarMonthGrid.jsx',
    'src/components/calendario/CalendarSidePanel.jsx',
    'src/components/calendario/CalendarPaymentDialog.jsx',
    'src/components/notifications/PendingMovementsReview.jsx',
    'src/components/auth/LandingPage.jsx',
  ]

  for (const path of paths) {
    const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /text-slate-(?:500|600)\b/, path)
  }
})
