import { loadConfig } from './config.js'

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
  if (cfg.idle) {
    // Nothing enabled: no price fetch, no Onyx connection, no signer, no transaction. A healthy no-op.
    log({ status: cfg.status, reason: cfg.reason })
    process.exit(0)
  }
  // Hard deadline: a hung run must exit, otherwise Railway skips every following cron execution.
  setTimeout(() => { console.error(json({ status: 'UNHEALTHY', reason: 'RUN_TIMEOUT' })); process.exit(2) }, cfg.timeoutMs).unref()
  // Loaded only once something is enabled: the idle path never imports the chain client, price fetcher or wallet SDK.
  const { makeChain } = await import('./chain.js')
  const { run, REFERENCE_DISCLOSURE } = await import('./run.js')
  let signer = null
  if (!cfg.dryRun) {
    const { makeSigner } = await import('./signer.js')
    signer = await makeSigner(cfg)
    if (signer.address !== cfg.reporter) throw new Error('REPORTER_MNEMONIC does not match REPORTER_ADDRESS')
  }
  log({ status: 'INFO', chainId: cfg.chainId, realm: cfg.realm, reporter: cfg.reporter, signing: cfg.dryRun ? 'disabled (DRY_RUN)' : cfg.mainnet ? 'mainnet (explicitly authorized)' : 'enabled' })
  const summary = await run({ cfg, signer, log, chain: makeChain(cfg) })
  log({ status: 'SUMMARY', dryRun: cfg.dryRun, referencePrice: cfg.assets.some(a => a.source !== 'onchain-twap') ? REFERENCE_DISCLOSURE : undefined, ...summary })
  if (summary.errors) await alert(cfg.webhook, { text: `Cribb oracle: ${summary.errors} unhealthy`, unhealthy })
  process.exit(summary.errors ? 1 : 0)
} catch (e) {
  log({ status: 'UNHEALTHY', reason: e.code || 'FATAL', detail: String(e.message).slice(0, 200) })
  await alert(cfg?.webhook, { text: 'Cribb oracle run failed', unhealthy })
  process.exit(1)
}
