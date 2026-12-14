// Tests only: no React plugin, so JSX in components compiles with the
// automatic runtime against the build React resolves to here.
import {defineConfig} from 'vitest/config'
export default defineConfig({esbuild: {jsx: 'automatic'}, test: {environment: 'node'}})
