module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: ['.*\\.spec\\.ts$', '.*\\.integration\\.ts$'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: { ...require('./tsconfig.json').compilerOptions, rootDir: '.' } }] },
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};
