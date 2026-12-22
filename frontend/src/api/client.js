import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1'

export const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15_000,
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
        timeout: 15_000,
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
