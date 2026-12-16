import {
  EnvironmentProviders,
  importProvidersFrom,
  inject,
  isDevMode,
  Provider,
  provideEnvironmentInitializer,
} from '@angular/core';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { provideServiceWorker } from '@angular/service-worker';
import { MskServiceWorkerService } from './service-worker.service';

export const provideMskServiceWorker = (): Array<Provider | EnvironmentProviders> => {
  return [
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:5000',
    }),
    provideEnvironmentInitializer(() => inject(MskServiceWorkerService)),
    importProvidersFrom(MatSnackBarModule),
  ];
};
