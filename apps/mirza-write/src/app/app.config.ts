import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';

import { LANG_BY_ID } from '@msk/shared/constants';
import { provideShell } from '@msk/mirza/shell/feature';
import { provideMskAppConfig } from '@msk/shared/utils/app-config';

import { provideMskPwaInstall } from '@msk/shared/utils/service-worker';

import { environment } from '../environments/environment';
import { provideSentry } from './sentry';
import { provideChunkLoadRecovery } from './chunk-load-recovery';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMskPwaInstall(),
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(withXhr()),
    provideMskAppConfig(environment),
    provideSentry(),
    provideChunkLoadRecovery(),
    provideShell({
      lang: LANG_BY_ID['fa'].id,
      direction: LANG_BY_ID['fa'].direction,
      calendar: 'persian',
      currency: 'IRR',
      type: 'material',
      scheme: 'auto',
      screens: {
        sm: '600px',
        md: '840px',
        lg: '1200px',
        xl: '1600px',
      },
      theme: 'theme-default',
      themes: [
        {
          id: 'theme-default',
          name: 'Default',
        },
      ],
    }),
  ],
};
