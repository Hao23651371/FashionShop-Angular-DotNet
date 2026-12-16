import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Các tuyến cần xác thực JWT trên trình duyệt -> Client render để tránh redirect sớm ở SSR
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'account', renderMode: RenderMode.Client },
  { path: 'account/**', renderMode: RenderMode.Client },
  { path: 'cart', renderMode: RenderMode.Client },
  { path: 'checkout', renderMode: RenderMode.Client },
  { path: 'checkout/**', renderMode: RenderMode.Client },
  { path: 'orders', renderMode: RenderMode.Client },
  { path: 'orders/**', renderMode: RenderMode.Client },
  { path: 'wishlist', renderMode: RenderMode.Client },

  // Các tuyến công khai (Storefront, Auth, Legal, Errors) -> Server render
  { path: '**', renderMode: RenderMode.Server },
];
