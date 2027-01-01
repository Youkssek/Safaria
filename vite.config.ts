import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Écrit sw.js avec la liste exacte des fichiers de cette version : c'est ce qui permet d'ouvrir Safaria sans réseau. */
const offline = (): Plugin => ({
  name: 'safaria-offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', './manifest.webmanifest', './icon-192.png', ...Object.keys(bundle).filter((f) => !/\.(html|map)$/.test(f)).map((f) => './' + f)]
    const source = readFileSync('src/sw.js', 'utf8').replace('= __FILES__', () => '= ' + JSON.stringify(files)).replace("+ __VERSION__", () => `+ '${Date.now()}'`)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
  },
})

export default defineConfig({ base: './', plugins: [react(), offline()] })
