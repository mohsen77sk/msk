export default {
  displayName: 'shared-utils-service-worker',
  preset: '../../../../jest.preset.js',
  setupFilesAfterEnv: ['<rootDir>/src/test-setup.ts'],
  coverageDirectory: '../../../../coverage/libs/shared/utils/service-worker',
  transform: {
    '^.+\\.(ts|mjs|js|html)$': [
      'jest-preset-angular',
      {
        tsconfig: '<rootDir>/tsconfig.spec.json',
        stringifyContentPathRegex: '\\.(html|svg)$',
      },
    ],
  },
  // Transform ESM-only deps (e.g. @jsverse/utils ships an untranspiled ".js" ESM bundle) in
  // addition to any ".mjs" file, otherwise Jest throws "Unexpected token 'export'" on import.
  transformIgnorePatterns: ['node_modules/(?!(@jsverse/|.*\\.mjs$))'],
  snapshotSerializers: [
    'jest-preset-angular/build/serializers/no-ng-attributes',
    'jest-preset-angular/build/serializers/ng-snapshot',
    'jest-preset-angular/build/serializers/html-comment',
  ],
};
