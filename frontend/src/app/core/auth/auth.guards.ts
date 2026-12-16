import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Role } from '../models/enums';
import { AuthService } from './auth.service';

/**
 * Guard yêu cầu đăng nhập (SSR-safe):
 * Trên SSR server cho qua để tránh redirect sớm khi chưa đọc được HttpOnly cookie ở trình duyệt.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ensureInitialized();
  if (authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

/**
 * Guard kiểm tra vai trò (STAFF / ADMIN).
 */
export function roleGuard(allowedRoles: Role[]): CanActivateFn {
  return async (_route, state) => {
    const platformId = inject(PLATFORM_ID);
    if (!isPlatformBrowser(platformId)) {
      return true;
    }

    const authService = inject(AuthService);
    const router = inject(Router);

    await authService.ensureInitialized();
    if (!authService.isAuthenticated()) {
      return router.createUrlTree(['/login'], {
        queryParams: { returnUrl: state.url },
      });
    }

    const role = authService.userRole();
    if (role && allowedRoles.includes(role)) {
      return true;
    }

    return router.createUrlTree(['/403']);
  };
}

/**
 * Guard dành cho trang đăng nhập/đăng ký/quên mật khẩu: đã đăng nhập thì điều hướng theo vai trò.
 */
export const guestOnlyGuard: CanActivateFn = async () => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ensureInitialized();
  if (!authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree([authService.isStaffOrAdmin() ? '/admin/dashboard' : '/']);
};
