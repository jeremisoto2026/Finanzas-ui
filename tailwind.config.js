/** @type {import('tailwindcss').Config} */
// Rediseño «oscuro refinado»: grises neutros (sin tinte azul) y un verde
// esmeralda más limpio. Se redefinen las escalas existentes para que todas las
// pantallas adopten el mismo sistema sin reescribir cada componente.
export default {
  // hover: solo en dispositivos con ratón; en el móvil no se quedan botones "encendidos" tras tocarlos.
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        slate: {
          50: '#f8f9fb',
          100: '#f2f4f7',
          200: '#dde2e9',
          300: '#c9d1db',
          400: '#9aa4b2',
          500: '#7d8796',
          600: '#4a5361',
          700: '#2c333e',
          800: '#1c222b',
          900: '#12161c',
          950: '#0b0e12',
        },
        emerald: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#7fe0b4',
          400: '#3ecf8e',
          500: '#2fb87c',
          600: '#1f9a65',
          700: '#177a50',
          800: '#135f40',
          900: '#0f4d35',
          950: '#06140d',
        },
      },
      borderRadius: {
        xl: '0.75rem'
      }
    }
  },
  plugins: []
}
