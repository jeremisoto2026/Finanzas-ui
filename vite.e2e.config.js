
import path from 'node:path'
import { mergeConfig } from 'vite'
import baseConfig from './vite.config.js'

const apiRoutes = {
  '/api/gastos': '/api/gastos.js',
  '/api/ingresos': '/api/ingresos.js',
  '/api/cuentas': '/api/cuentas.js',
  '/api/presupuestos': '/api/presupuestos.js',
  '/api/pagos-fijos': '/api/pagos-fijos.js',
  '/api/compras-cuotas': '/api/compras-cuotas.js',
  '/api/compromisos': '/api/compromisos.js',
  '/api/deudas': '/api/deudas.js',
}

function localVercelApiAdapter() {
  return {
    name: 'finanzas-e2e-vercel-api-adapter',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestUrl = new URL(req.url || '/', 'http://localhost')
        const modulePath = apiRoutes[requestUrl.pathname]
        if (!modulePath) return next()

        req.query = Object.fromEntries(requestUrl.searchParams.entries())
        if (!['GET', 'HEAD', 'OPTIONS'].includes(String(req.method || '').toUpperCase())) {
          const chunks = []
          for await (const chunk of req) chunks.push(Buffer.from(chunk))
          const rawBody = Buffer.concat(chunks).toString('utf8')
          try {
            req.body = rawBody ? JSON.parse(rawBody) : {}
          } catch {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ error: 'El cuerpo de la petición no contiene JSON válido.' }))
            return
          }
        }

        res.status = (code) => {
          res.statusCode = code
          return res
        }
        res.json = (payload) => {
          if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(payload))
          return res
        }

        try {
          const { default: handler } = await server.ssrLoadModule(modulePath)
          await handler(req, res)
          if (!res.writableEnded) res.end()
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

export default mergeConfig(baseConfig, {
  plugins: [localVercelApiAdapter()],
})
