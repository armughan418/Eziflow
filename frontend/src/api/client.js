import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? '/api/v1' : 'http://localhost:5000/api/v1')

export const api = axios.create({
  baseURL,
  withCredentials: true,
  // A sleeping Render free service can take about a minute to wake.
  timeout: 70_000,
  headers: { 'Content-Type': 'application/json' },
})

let csrfToken = null
let csrfRequest = null
let onAuthenticationExpired = null

export function setAuthenticationExpiredHandler(handler) {
  onAuthenticationExpired = handler
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken
  if (!csrfRequest) {
    csrfRequest = axios
      .get(`${baseURL}/auth/csrf-token`, {
        withCredentials: true,
        timeout: 70_000,
      })
      .then(({ data }) => {
        csrfToken = data.data.csrfToken
        return csrfToken
      })
      .finally(() => {
        csrfRequest = null
      })
  }
  return csrfRequest
}

api.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase()
  if (method && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    config.headers.set('X-CSRF-Token', await getCsrfToken())
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const code = error.response?.data?.code

    // The server rejected the request before acting on it, so one retry with a new token is safe.
    if (code === 'CSRF_INVALID' && error.config && !error.config.csrfRetried) {
      clearCsrfToken()
      return api({ ...error.config, csrfRetried: true })
    }
    const expiredCodes = [
      'UNAUTHENTICATED',
      'TOKEN_EXPIRED',
      'TOKEN_INVALID',
      'SESSION_REVOKED',
    ]

    if (error.response?.status === 401 && expiredCodes.includes(code)) {
      clearCsrfToken()
      onAuthenticationExpired?.()
    }

    return Promise.reject(error)
  },
)

export function clearCsrfToken() {
  csrfToken = null
}
