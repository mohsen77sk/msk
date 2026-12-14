import { ErrorHandler, EnvironmentProviders, Provider, inject, provideAppInitializer } from '@angular/core';
import * as Sentry from '@sentry/angular';

import { environment } from '../environments/environment';
import { ChunkLoadRecovery } from './chunk-load-recovery';

const isSentryEnabled = (): boolean => environment.production === true && !!environment.sentryDsn;

export const initSentry = (): void => {
  if (!isSentryEnabled()) {
    return;
  }

  Sentry.init({
    dsn: environment.sentryDsn,
    integrations: [Sentry.browserTracingIntegration()],
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  });

  // TODO: Configure Sentry source-map upload later in GitHub Actions.
};

export const provideSentry = (): Array<Provider | EnvironmentProviders> => {
  return [
    {
      provide: ErrorHandler,
      useFactory: () => {
        const recovery = inject(ChunkLoadRecovery);
        const delegate = isSentryEnabled() ? Sentry.createErrorHandler() : new ErrorHandler();
        return {
          handleError(error: unknown): void {
            if (!recovery.recover(error)) {
              delegate.handleError(error);
            }
          },
        };
      },
    },
    provideAppInitializer(() => {
      if (isSentryEnabled()) {
        inject(Sentry.TraceService);
      }
    }),
  ];
};
