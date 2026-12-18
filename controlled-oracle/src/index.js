
// DEMO ONLY: publishes prices YOU choose (prices.json or PRICES_JSON).
// Not a market-price oracle.
import { loadConfig } from './config.js'
import { planPrice } from './plan.js'

const json = o => JSON.stringify(o, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
const log = o => console.log(json({ ts: new Date().toISOString(), ...o }))
const done = code => { process.exitCode = code; setTimeout(() => process.exit(code), 300) }

for (const ev of ['uncaughtException', 'unhandledRejection']) {
  process.on(ev, e => {
    log({ status: 'UNHEALTHY', reason: ev.toUpperCase(), detail: String(e?.stack || e).slice(0, 600) })
    done(3)
  })
}

try {
  const cfg = loadConfig()
  log({ status: 'START', chainId: cfg.chainId, dryRun: cfg.dryRun, markets: cfg.markets.map(m => m.marketId), rpc: cfg.rpcUrl })

  setTimeout(() => {
    log({ status: 'UNHEALTHY', reason: 'RUN_TIMEOUT', detail: 'run exceeded RUN_TIMEOUT_SECONDS' })
    done(2)
  }, cfg.timeoutMs).unref()

  const { makeChain } = await import('../../updater/src/chain.js')
  const chain = makeChain({ rpcUrl: cfg.rpcUrl, realm: cfg.realm })

  let signer = null

  if (!cfg.dryRun) {
    const { makeSigner } = await import('../../updater/src/signer.js')

    signer = await makeSigner({
      chainId: cfg.chainId,
      dryRun: cfg.dryRun,
      mainnetSigningAuthorized: cfg.mainnetSigningAuthorized,
      mnemonic: cfg.mnemonic,
      rpcUrl: cfg.rpcUrl,
      realm: cfg.realm,
      gasWanted: cfg.gasWanted,
      gasFee: cfg.gasFee,
      maxDeposit: cfg.maxDeposit,
    })

    if (signer.address !== cfg.reporter) {
      throw new Error('REPORTER_MNEMONIC does not match REPORTER_ADDRESS')
    }

    log({ status: 'SIGNER_READY', address: signer.address })
  }

  const st = await chain.status()

  if (st.chainId !== cfg.chainId) {
    throw new Error(`wrong chain: expected ${cfg.chainId}, received ${st.chainId}`)
  }

  if (Date.now() - st.blockTime > cfg.maxBlockAgeSec * 1000) {
    throw new Error('chain stalled: latest block is too old')
  }

  log({ status: 'CHAIN_OK', height: st.height, blockAgeSec: Math.round((Date.now() - st.blockTime) / 1000) })

  let errors = 0

  for (const m of cfg.markets) {
    try {
      const { height } = await chain.status()
      const mv = await chain.market(m.marketId, height)

      const onchain = {
        hasPrice: mv.oracle.hasPrice,
        tripped: mv.oracle.tripped,
        price: mv.oracle.price,
        maxPriceJumpBps: Number(mv.cfg.maxPriceJumpBps),
      }

      const plan = planPrice({ market: m, onchain, stepMarginBps: cfg.stepMarginBps })

      const base = {
        marketId: m.marketId,
        symbol: m.symbol,
        price: plan.price,
        target: plan.target,
        clamped: plan.clamped,
        onchainPrice: onchain.price,
        tripped: onchain.tripped,
        quorum: mv.oracle.minQuorum,
        registeredReporters: mv.oracle.registeredReporters,
      }

      if (cfg.dryRun) {
        log({ ...base, status: 'DRY_RUN' })
        continue
      }

      log({ ...base, status: 'SUBMITTING' })

      const tx = await signer.submitPrice(m.marketId, plan.price)
      const after = await chain.market(m.marketId, (await chain.status()).height)

      log({
        ...base,
        status: after.oracle.tripped ? 'TRIPPED' : 'CONFIRMED',
        txHash: tx.hash,
        newPrice: after.oracle.price,
        usable: after.oracle.usable,
        reason: after.oracle.unusableReason,
      })

      if (after.oracle.tripped) errors++
    } catch (e) {
      errors++
      log({ marketId: m.marketId, status: 'UNHEALTHY', detail: String(e?.message).slice(0, 200) })
    }
  }

  log({ status: 'FINISHED', errors })
  done(errors ? 1 : 0)
} catch (e) {
  log({ status: 'UNHEALTHY', reason: 'STARTUP', detail: String(e?.stack || e?.message).slice(0, 600) })
  done(1)
}
