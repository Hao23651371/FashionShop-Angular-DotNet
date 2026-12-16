export const API_CONFIG = {
  baseUrl: '/api/v1',
  csrfHeaderName: 'X-Requested-With',
  csrfHeaderValue: 'XMLHttpRequest',
  tokenRefreshPath: '/api/v1/auth/token/refresh',
  tokenLogoutPath: '/api/v1/auth/token/logout',
} as const;
