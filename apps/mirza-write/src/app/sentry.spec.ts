import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import * as Sentry from '@sentry/angular';
import { environment } from '../environments/environment';
import { ChunkLoadRecovery } from './chunk-load-recovery';
import { provideSentry } from './sentry';

jest.mock('@sentry/angular', () => ({ createErrorHandler: jest.fn(), TraceService: class {} }));

describe('recovery error handler', () => {
  const originalEnvironment = { ...environment };
  const report = jest.fn();
  const recover = jest.fn();

  beforeEach(() => {
    environment.production = true;
    environment.sentryDsn = 'https://test@example.com/1';
    jest.mocked(Sentry.createErrorHandler).mockReturnValue({ handleError: report } as ErrorHandler);
    TestBed.configureTestingModule({
      providers: [
        provideSentry(),
        { provide: ChunkLoadRecovery, useValue: { recover } },
        { provide: Sentry.TraceService, useValue: {} },
      ],
    });
  });

  afterEach(() => {
    Object.assign(environment, originalEnvironment);
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('reports ordinary errors and chunk failures that cannot recover to Sentry', () => {
    recover.mockReturnValue(false);
    const handler = TestBed.inject(ErrorHandler);
    for (const error of [new Error('Ordinary error'), new Error('Importing a module script failed')]) {
      handler.handleError(error);
      expect(recover).toHaveBeenCalledWith(error);
      expect(report).toHaveBeenCalledWith(error);
    }
  });

  it('reloads through recovery without reporting a recovered error', () => {
    recover.mockReturnValue(true);
    const error = new Error('Importing a module script failed');
    TestBed.inject(ErrorHandler).handleError(error);
    expect(recover).toHaveBeenCalledWith(error);
    expect(report).not.toHaveBeenCalled();
  });

  it('still recovers and uses the default error handler when Sentry is disabled', () => {
    environment.production = false;
    recover.mockReturnValue(false);
    const fallback = jest.spyOn(ErrorHandler.prototype, 'handleError').mockImplementation(() => undefined);
    const error = new Error('Ordinary error');
    TestBed.inject(ErrorHandler).handleError(error);
    expect(recover).toHaveBeenCalledWith(error);
    expect(fallback).toHaveBeenCalledWith(error);
    expect(Sentry.createErrorHandler).not.toHaveBeenCalled();
  });
});
