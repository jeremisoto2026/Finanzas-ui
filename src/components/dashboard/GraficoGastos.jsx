import GraficoDistribucion from './GraficoDistribucion'

export default function GraficoGastos({ modo = 'mesActual', month }) {
  return <GraficoDistribucion kind="expense" modo={modo} month={month} />
}
