// DEMO ONLY: publishes prices YOU choose (prices.json or PRICES_JSON). Not a market-price oracle.
import { loadConfig } from './config.js'
import { planPrice } from './plan.js'

const json = o => JSON.stringify(o, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
const log = o => console.log(json({ ts: new Date().toISOString(), ...o }))

try {
  const cfg = loadConfig()
  setTimeout(() => { console.error(json({ status: 'UNHEALTHY', reason: 'RUN_TIMEOUT' })); process.exit(2) }, cfg.timeoutMs).unref()
  // Reuse the proven RPC reader and wallet signer from the original updater (left untouched).
  const { makeChain } = await import('../../updater/src/chain.js')
  const chain = makeChain({ rpcUrl: cfg.rpcUrl, realm: cfg.realm })
  let signer = null
  if (!cfg.dryRun) {
    const { makeSigner } = await import('../../updater/src/signer.js')
    signer = await makeSigner({ mnemonic: cfg.mnemonic, rpcUrl: cfg.rpcUrl, realm: cfg.realm, gasWanted: cfg.gasWanted, gasFee: cfg.gasFee, maxDeposit: cfg.maxDeposit })
    if (signer.address !== cfg.reporter) throw new Error('REPORTER_MNEMONIC does not match REPORTER_ADDRESS')
  }
  const st = await chain.status()
  if (st.chainId !== cfg.chainId) throw new Error(`wrong chain: ${st.chainId}`)
  if (Date.now() - st.blockTime > cfg.maxBlockAgeSec * 1000) throw new Error('chain stalled: latest block is too old')

  let errors = 0
  for (const m of cfg.markets) { // strictly sequential: never two transactions in flight
    try {
      const { height } = await chain.status()
      const mv = await chain.market(m.marketId, height)
      const onchain = { hasPrice: mv.oracle.hasPrice, tripped: mv.oracle.tripped, price: mv.oracle.price, maxPriceJumpBps: Number(mv.cfg.maxPriceJumpBps) }
      const plan = planPrice({ market: m, onchain, stepMarginBps: cfg.stepMarginBps })
      const base = { marketId: m.marketId, symbol: m.symbol, price: plan.price, target: plan.target, clamped: plan.clamped, onchainPrice: onchain.price, tripped: onchain.tripped, quorum: mv.oracle.minQuorum, registeredReporters: mv.oracle.registeredReporters }
      if (cfg.dryRun) { log({ ...base, status: 'DRY_RUN' }); continue }
      const tx = await signer.submitPrice(m.marketId, plan.price)
      const after = await chain.market(m.marketId, (await chain.status()).height)
      log({ ...base, status: after.oracle.tripped ? 'TRIPPED' : 'CONFIRMED', txHash: tx.hash, newPrice: after.oracle.price, usable: after.oracle.usable, reason: after.oracle.unusableReason })
      if (after.oracle.tripped) errors++
    } catch (e) {
      errors++
      log({ marketId: m.marketId, status: 'UNHEALTHY', detail: String(e?.message).slice(0, 200) })
    }
  }
  process.exit(errors ? 1 : 0)
} catch (e) {
  console.error(json({ status: 'UNHEALTHY', reason: 'STARTUP', detail: String(e?.message).slice(0, 200) }))
  process.exit(1)
}
