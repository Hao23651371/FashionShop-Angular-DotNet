import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

import { SSR_API_ORIGIN } from './core/auth/auth.interceptor';

const serverConfig: ApplicationConfig = {
  providers: [
    { provide: SSR_API_ORIGIN, useValue: new URL(process.env['API_ORIGIN'] || 'http://127.0.0.1:5000').origin },
    provideServerRendering(withRoutes(serverRoutes))
  ]
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
