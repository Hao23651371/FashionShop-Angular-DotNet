import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, InjectionToken, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { AuthService } from './auth.service';

export const SSR_API_ORIGIN = new InjectionToken<string>('SSR_API_ORIGIN');

const PUBLIC_AUTH_PATHS = [
  `${API_CONFIG.baseUrl}/auth/login`,
  `${API_CONFIG.baseUrl}/auth/register/`,
  `${API_CONFIG.baseUrl}/auth/forgot-password/`,
  API_CONFIG.tokenRefreshPath,
  API_CONFIG.tokenLogoutPath,
];

function isPublicAuthRequest(url: string): boolean {
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(API_CONFIG.baseUrl);
  if (isApiRequest && !isPlatformBrowser(platformId)) {
    const origin = inject(SSR_API_ORIGIN);
    return next(req.clone({ url: origin + req.url }));
  }
  if (!isApiRequest) {
    return next(req);
  }

  let outgoing = req;
  const token = authService.getAccessToken();

  if (token && !isPublicAuthRequest(req.url)) {
    outgoing = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isPublicAuthRequest(req.url) &&
        !req.headers.has('X-Auth-Retried')
      ) {
        return authService.refreshToken().pipe(
          switchMap((newToken) => {
            if (!newToken) {
              const currentUrl = router.url;
              if (!currentUrl.startsWith('/login')) {
                void router.navigate(['/login'], {
                  queryParams: { returnUrl: currentUrl },
                });
              }
              return throwError(() => error);
            }

            const retried = req.clone({
              setHeaders: {
                Authorization: `Bearer ${newToken}`,
                'X-Auth-Retried': '1',
              },
            });
            return next(retried);
          }),
        );
      }

      return throwError(() => error);
    }),
  );
};
