import GraficoDistribucion from './GraficoDistribucion'

export default function GraficoIngresos({ modo = 'mesActual', month }) {
  return <GraficoDistribucion kind="income" modo={modo} month={month} />
}
