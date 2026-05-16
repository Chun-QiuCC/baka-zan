import esbuild from 'esbuild'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const watch = process.argv.includes('--watch')
const outDir = path.join(import.meta.dirname, 'dist')
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'
const postjectBin = path.join(import.meta.dirname, 'node_modules', 'postject', 'dist', 'cli.js')

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
}

function seaBuild(name) {
  const cjsFile = path.join(outDir, `${name}.cjs`)
  const blobFile = path.join(outDir, `${name}.blob`)
  const exeFile = path.join(outDir, `${name}.exe`)

  const configFile = path.join(outDir, `${name}-sea.json`)
  fs.writeFileSync(
    configFile,
    JSON.stringify({ main: cjsFile, output: blobFile, disableExperimentalSEAWarning: true })
  )

  execSync(`node --experimental-sea-config "${configFile}"`, { stdio: 'pipe' })
  fs.copyFileSync(process.execPath, exeFile)

  execSync(
    `node "${postjectBin}" "${exeFile}" NODE_SEA_BLOB "${blobFile}" --sentinel-fuse ${FUSE}`,
    { stdio: 'pipe' }
  )

  fs.rmSync(cjsFile)
  fs.rmSync(blobFile)
  fs.rmSync(configFile)
}

async function build() {
  const t0 = Date.now()
  console.log(`[${new Date().toLocaleTimeString('zh-CN')}] Building...`)

  await esbuild.build({ ...common, entryPoints: ['login.mjs'], outfile: path.join(outDir, 'login.cjs') })
  await esbuild.build({ ...common, entryPoints: ['zan.mjs'], outfile: path.join(outDir, 'zan.cjs') })

  seaBuild('login')
  seaBuild('zan')

  const sizeM = (fs.statSync(path.join(outDir, 'zan.exe')).size / (1024 * 1024)).toFixed(1)
  console.log(`  Done in ${((Date.now() - t0) / 1000).toFixed(1)}s (exe: ${sizeM}MB)\n`)
}

async function main() {
  await build()
  if (!watch) return

  console.log('Watching for changes... (Ctrl+C to stop)\n')
  const sources = ['login.mjs', 'zan.mjs', 'config.json']
  let timer
  sources.forEach((file) => {
    fs.watch(path.join(import.meta.dirname, file), () => {
      clearTimeout(timer)
      timer = setTimeout(build, 500)
    })
  })
}

main().catch((err) => {
  console.error('Build failed:', err)
  process.exit(1)
})
