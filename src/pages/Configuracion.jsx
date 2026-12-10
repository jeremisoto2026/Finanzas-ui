import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '@/lib/api'
import Toast from '@/components/ui/Toast'
import AccionesRapidas from '@/components/configuracion/AccionesRapidas'
import CompraCuotasForm from '@/components/configuracion/CompraCuotasForm'
import ComprasCuotasSection from '@/components/configuracion/ComprasCuotasSection'
import {
  CuotasSinMovimiento,
  GestionCargando,
  GestionErrorCarga,
  GestionMensaje,
} from '@/components/configuracion/GestionAvisos'
import GestionResumen from '@/components/configuracion/GestionResumen'
import PagoFijoForm from '@/components/configuracion/PagoFijoForm'
import PagosFijosSection from '@/components/configuracion/PagosFijosSection'
import PlanPaymentDialogs from '@/components/configuracion/PlanPaymentDialogs'
import PresupuestosSection from '@/components/configuracion/PresupuestosSection'
import SuscripcionesDetectadas from '@/components/configuracion/SuscripcionesDetectadas'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { useComprasCuotas } from '@/hooks/configuracion/useComprasCuotas'
import { usePagosFijos } from '@/hooks/configuracion/usePagosFijos'
import { usePresupuestos } from '@/hooks/configuracion/usePresupuestos'
import { uniqueCategoryNames } from '@/lib/category-utils'
import { calculatePlanningSummary } from '@/lib/planning-summary'
import { useScrollToForm } from '@/lib/useScrollToForm'

function formatearPeriodo(periodo) {
  if (!periodo) return 'Periodo sin fecha'
  const [year, month] = periodo.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  })
}

function formatearMesCuota(fecha) {
  if (!fecha) return 'Fecha pendiente'
  return formatearPeriodo(String(fecha).slice(0, 7))
}

/**
 * Gestión financiera: pagos fijos, presupuestos y compras a cuotas.
 * La lógica de cada bloque vive en src/hooks/configuracion; aquí se carga
 * la información y se compone la pantalla.
 */
export default function Configuracion() {
  const confirm = useConfirmationDialog()
  const [categoriasDisponibles, setCategoriasDisponibles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const dismissError = useCallback(() => setError(null), [])
  const [errorCargaConfiguracion, setErrorCargaConfiguracion] = useState(null)
  const [cuentasDisponibles, setCuentasDisponibles] = useState([])
  const [gastosRegistrados, setGastosRegistrados] = useState([])
  const [mensajeCuotas, setMensajeCuotas] = useState(null)
  const [acordeonesAbiertos, setAcordeonesAbiertos] = useState({
    pagosFijos: true,
    comprasCuotas: true,
    exportacion: false,
  })

  const pagos = usePagosFijos({
    confirm,
    setError,
    setMensaje: setMensajeCuotas,
    cuentasDisponibles,
  })
  const cuotas = useComprasCuotas({
    confirm,
    setError,
    setMensaje: setMensajeCuotas,
    cuentasDisponibles,
  })
  const budgets = usePresupuestos({ confirm, setError, categoriasDisponibles })
  const { pagosFijos, setPagosFijos, mostrarFormPagoFijo, editingPagoFijoId } =
    pagos
  const {
    comprasCuotas,
    setComprasCuotas,
    mostrarFormCuotas,
    editingCompraCuotasId,
  } = cuotas
  const {
    presupuestos,
    setPresupuestos,
    mostrarFormPresupuesto,
    editingPresupuestoId,
  } = budgets

  const pagoFijoFormRef = useScrollToForm(
    mostrarFormPagoFijo,
    editingPagoFijoId,
  )
  const cuotasFormRef = useScrollToForm(
    mostrarFormCuotas,
    editingCompraCuotasId,
  )
  const presupuestoFormRef = useScrollToForm(
    mostrarFormPresupuesto,
    editingPresupuestoId,
  )

  // ========== CARGAR DATOS DESDE SUPABASE ==========
  useEffect(() => {
    const cargarDatos = async () => {
      try {
        setLoading(true)

        const resPagos = await apiFetch('/api/pagos-fijos')
        if (!resPagos.ok) throw new Error('Error cargando pagos fijos')
        setPagosFijos(await resPagos.json())

        const resCuotas = await apiFetch('/api/compras-cuotas')
        if (!resCuotas.ok) throw new Error('Error cargando compras a cuotas')
        setComprasCuotas(await resCuotas.json())

        const resPresupuestos = await apiFetch('/api/presupuestos')
        if (!resPresupuestos.ok) throw new Error('Error cargando presupuestos')
        setPresupuestos(await resPresupuestos.json())
      } catch (err) {
        setErrorCargaConfiguracion(err.message)
        console.error('Error cargando datos:', err)
        setPagosFijos([])
        setComprasCuotas([])
      } finally {
        setLoading(false)
      }
    }

    cargarDatos()
    // Los setters de los hooks son estables: la carga se hace una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let activo = true
    apiFetch('/api/gastos?resource=categories', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok)
          throw new Error('No se pudieron cargar las categorías.')
        return response.json()
      })
      .then((data) => {
        if (activo && Array.isArray(data)) setCategoriasDisponibles(data)
      })
      .catch((loadError) =>
        console.error('No se pudieron cargar las categorías:', loadError),
      )
    return () => {
      activo = false
    }
  }, [])

  useEffect(() => {
    let activo = true
    const cargarCuentasYGastos = async () => {
      try {
        const [cuentasResponse, gastosResponse] = await Promise.all([
          apiFetch('/api/cuentas', { cache: 'no-store' }),
          apiFetch('/api/gastos', { cache: 'no-store' }),
        ])
        if (cuentasResponse.ok) {
          const rows = await cuentasResponse.json()
          if (activo)
            setCuentasDisponibles(
              Array.isArray(rows)
                ? rows.filter(
                    (row) =>
                      row.currencyCode === 'EUR' && row.isActive !== false,
                  )
                : [],
            )
        }
        if (gastosResponse.ok) {
          const rows = await gastosResponse.json()
          if (activo) setGastosRegistrados(Array.isArray(rows) ? rows : [])
        }
      } catch (loadError) {
        console.error(
          'No se pudieron cargar las cuentas y gastos para vincular cuotas:',
          loadError,
        )
      }
    }
    cargarCuentasYGastos()
    return () => {
      activo = false
    }
  }, [])

  // Los indicadores de planificación se calculan en un módulo puro y probado.
  const {
    totalPagosMensuales,
    totalCuotasPendientes,
    totalCuotasPagadas,
    cuotasPagadasSinMovimiento,
    totalCuotasTotales,
    porcentajeCuotasPagadas,
    mesProximoTexto,
    totalCuotasProximoMes,
    totalPresupuestoMesProximo,
  } = calculatePlanningSummary({ pagosFijos, comprasCuotas, presupuestos })

  const categoriasConfiguracion = uniqueCategoryNames([
    ...categoriasDisponibles,
    ...presupuestos.map((item) => item.category),
    ...pagosFijos.map((item) => item.categoria),
    ...comprasCuotas.map((item) => item.categoria),
    budgets.presupuestoForm.category,
    pagos.pagoFijo.categoria,
    cuotas.compraCuotas.categoria,
  ])
  const mesesPresupuesto = [
    ...new Set(presupuestos.map((item) => item.month)),
  ].sort((a, b) => b.localeCompare(a))

  if (loading) return <GestionCargando />
  if (errorCargaConfiguracion)
    return <GestionErrorCarga message={errorCargaConfiguracion} />

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-8">
      <Toast message={error} onDismiss={dismissError} />
      <PlanPaymentDialogs
        pagoFijoDialog={pagos.pagoFijoDialog}
        pagoFijoDialogRef={pagos.pagoFijoDialogRef}
        onClosePagoFijo={pagos.closePagoFijoDialog}
        onChangePagoFijo={(patch) =>
          pagos.setPagoFijoDialog((current) =>
            current ? { ...current, ...patch } : current,
          )
        }
        onSubmitPagoFijo={pagos.registrarPagoFijo}
        guardandoPagoFijo={pagos.guardandoPagoFijo}
        cuentasDisponibles={cuentasDisponibles}
        pagoCuotaDialog={cuotas.pagoCuotaDialog}
        pagoCuotaDialogRef={cuotas.pagoCuotaDialogRef}
        onClosePagoCuota={cuotas.closePagoCuotaDialog}
        onChangePagoCuota={(patch) =>
          cuotas.setPagoCuotaDialog((current) =>
            current ? { ...current, ...patch } : current,
          )
        }
        onSubmitPagoCuota={cuotas.registrarPagoCuota}
        guardandoPagoCuota={cuotas.guardandoPagoCuota}
        gastosRegistrados={gastosRegistrados}
        comprasCuotas={comprasCuotas}
      />

      <GestionResumen
        pagosActivos={pagosFijos.filter((pago) => pago.activo).length}
        totalPagosMensuales={totalPagosMensuales}
        totalCuotasPendientes={totalCuotasPendientes}
        totalCuotasProximoMes={totalCuotasProximoMes}
        totalPresupuestoMesProximo={totalPresupuestoMesProximo}
        mesProximoTexto={mesProximoTexto}
      />

      <GestionMensaje
        mensaje={mensajeCuotas}
        onClose={() => setMensajeCuotas(null)}
      />
      <CuotasSinMovimiento count={cuotasPagadasSinMovimiento} />

      <AccionesRapidas
        onNuevoPagoFijo={pagos.abrirNuevoPagoFijo}
        onNuevaCompraCuotas={cuotas.abrirNuevaCompraCuotas}
      />

      <SuscripcionesDetectadas
        gastos={gastosRegistrados}
        pagosFijos={pagosFijos}
        comprasCuotas={comprasCuotas}
        onCreate={(candidate) =>
          pagos.crearPagoFijoDesdeDeteccion(candidate, categoriasConfiguracion)
        }
      />

      <PagoFijoForm
        mostrarFormPagoFijo={mostrarFormPagoFijo}
        pagoFijoFormRef={pagoFijoFormRef}
        editingPagoFijoId={editingPagoFijoId}
        setMostrarFormPagoFijo={pagos.setMostrarFormPagoFijo}
        setEditingPagoFijoId={pagos.setEditingPagoFijoId}
        pagoFijo={pagos.pagoFijo}
        setPagoFijo={pagos.setPagoFijo}
        categoriasConfiguracion={categoriasConfiguracion}
        guardarPagoFijo={pagos.guardarPagoFijo}
      />

      <CompraCuotasForm
        mostrarFormCuotas={mostrarFormCuotas}
        cuotasFormRef={cuotasFormRef}
        editingCompraCuotasId={editingCompraCuotasId}
        setMostrarFormCuotas={cuotas.setMostrarFormCuotas}
        setEditingCompraCuotasId={cuotas.setEditingCompraCuotasId}
        compraCuotas={cuotas.compraCuotas}
        setCompraCuotas={cuotas.setCompraCuotas}
        categoriasConfiguracion={categoriasConfiguracion}
        guardarCompraCuotas={cuotas.guardarCompraCuotas}
        guardandoCompraCuotas={cuotas.guardandoCompraCuotas}
        planActual={
          comprasCuotas.find((item) => item.id === editingCompraCuotasId) ||
          null
        }
      />

      <PagosFijosSection
        pagosFijos={pagosFijos}
        open={acordeonesAbiertos.pagosFijos}
        onToggle={() =>
          setAcordeonesAbiertos((current) => ({
            ...current,
            pagosFijos: !current.pagosFijos,
          }))
        }
        onPay={pagos.abrirPagoFijoDialog}
        onToggleActive={pagos.toggleActivoPagoFijo}
        onEdit={pagos.editarPagoFijo}
        onDelete={pagos.eliminarPagoFijo}
        onForgetMerchants={pagos.olvidarComerciosPagoFijo}
      />

      <PresupuestosSection
        mostrarFormPresupuesto={mostrarFormPresupuesto}
        setMostrarFormPresupuesto={budgets.setMostrarFormPresupuesto}
        editingPresupuestoId={editingPresupuestoId}
        setEditingPresupuestoId={budgets.setEditingPresupuestoId}
        presupuestoForm={budgets.presupuestoForm}
        presupuestoFormRef={presupuestoFormRef}
        setPresupuestoForm={budgets.setPresupuestoForm}
        categoriasConfiguracion={categoriasConfiguracion}
        guardarPresupuesto={budgets.guardarPresupuesto}
        guardandoPresupuesto={budgets.guardandoPresupuesto}
        abrirNuevoPresupuesto={budgets.abrirNuevoPresupuesto}
        totalPresupuestoMesProximo={totalPresupuestoMesProximo}
        mesProximoTexto={mesProximoTexto}
        presupuestos={presupuestos}
        mesesPresupuesto={mesesPresupuesto}
        formatearPeriodo={formatearPeriodo}
        gastosRegistrados={gastosRegistrados}
        editarPresupuesto={budgets.editarPresupuesto}
        eliminarPresupuesto={budgets.eliminarPresupuesto}
        copiarPresupuestos={budgets.copiarPresupuestos}
        copiandoPresupuestos={budgets.copiandoPresupuestos}
      />

      <ComprasCuotasSection
        comprasCuotas={comprasCuotas}
        setAcordeonesAbiertos={setAcordeonesAbiertos}
        acordeonesAbiertos={acordeonesAbiertos}
        totalCuotasPagadas={totalCuotasPagadas}
        totalCuotasTotales={totalCuotasTotales}
        totalCuotasPendientes={totalCuotasPendientes}
        mesProximoTexto={mesProximoTexto}
        totalCuotasProximoMes={totalCuotasProximoMes}
        porcentajeCuotasPagadas={porcentajeCuotasPagadas}
        formatearMesCuota={formatearMesCuota}
        editingCalendarioId={cuotas.editingCalendarioId}
        historialEditable={cuotas.historialEditable}
        actualizarCuotaEditable={cuotas.actualizarCuotaEditable}
        guardarCalendarioCuotas={cuotas.guardarCalendarioCuotas}
        cancelarEdicionCalendario={cuotas.cancelarEdicionCalendario}
        abrirEdicionCalendario={cuotas.abrirEdicionCalendario}
        abrirDialogoPagoCuota={cuotas.abrirDialogoPagoCuota}
        abrirEdicionCompraCuotas={cuotas.abrirEdicionCompraCuotas}
        toggleActivoCompraCuotas={cuotas.toggleActivoCompraCuotas}
        eliminarCompraCuotas={cuotas.eliminarCompraCuotas}
      />
    </div>
  )
}
