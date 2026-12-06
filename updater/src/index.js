import { loadConfig } from './config.js'
import { makeChain } from './chain.js'
import { makeSigner } from './signer.js'
import { run, REFERENCE_DISCLOSURE } from './run.js'

const json = o => JSON.stringify(o, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
const unhealthy = []
const log = o => { const line = { ts: new Date().toISOString(), ...o }; if (o.status === 'UNHEALTHY') unhealthy.push(line); console.log(json(line)) }

async function alert(url, body) {
  if (!url) return
  try { await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: json(body), signal: AbortSignal.timeout(5000) }) } catch { console.error('alert webhook failed') }
}

let cfg
try {
  cfg = loadConfig()
  // Hard deadline: a hung run must exit, otherwise Railway skips every following cron execution.
  setTimeout(() => { console.error(json({ status: 'UNHEALTHY', reason: 'RUN_TIMEOUT' })); process.exit(2) }, cfg.timeoutMs).unref()
  let signer = null
  if (!cfg.dryRun) {
    signer = await makeSigner(cfg)
    if (signer.address !== cfg.reporter) throw new Error('REPORTER_MNEMONIC does not match REPORTER_ADDRESS')
  }
  if (!cfg.assets.length) throw new Error('No enabled assets in assets.json')
  const summary = await run({ cfg, signer, log, chain: makeChain(cfg) })
  log({ status: 'SUMMARY', dryRun: cfg.dryRun, referencePrice: REFERENCE_DISCLOSURE, ...summary })
  if (summary.errors) await alert(cfg.webhook, { text: `Cribb oracle: ${summary.errors} unhealthy`, unhealthy })
  process.exit(summary.errors ? 1 : 0)
} catch (e) {
  log({ status: 'UNHEALTHY', reason: e.code || 'FATAL', detail: String(e.message).slice(0, 200) })
  await alert(cfg?.webhook, { text: 'Cribb oracle run failed', unhealthy })
  process.exit(1)
}
