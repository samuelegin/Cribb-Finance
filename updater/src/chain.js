import { parseQevalString } from '../../frontend/src/lib/qeval.js'
import { parseMarketView, parseOracleView } from '../../frontend/src/lib/views.js'
import { Reject } from './gnoswap.js'

import { POOL_REALM } from './twap.js'
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Bounded retry for READS only. Transactions are never retried. */
export async function getJson(url, opts, { fetchFn = fetch, timeoutMs = 10000, retries = 2, backoffMs = 500 } = {}) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetchFn(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      if (i >= retries) throw new Reject('FETCH_FAILED', e.name === 'TimeoutError' ? 'timeout' : e.message)
      await sleep(backoffMs * 2 ** i)
    }
  }
}

function malformed(name, raw) {
  throw new Reject('BAD_POOL_QEVAL', `${name}: ${String(raw).slice(0, 240)}`)
}

export function parsePoolExists(raw) {
  const m = String(raw).trim().match(/^\((true|false) bool\)\s*\n\(undefined\)$/)
  if (!m) malformed('ExistsPoolPath', raw)
  return m[1] === 'true'
}

export function parsePoolTokenPath(raw, getter = 'token path') {
  const m = String(raw).trim().match(/^\("([^"]+)" string\)\s*\n\(undefined\)$/)
  if (!m) malformed(getter, raw)
  return m[1]
}

export function parsePoolFee(raw) {
  const m = String(raw).trim().match(/^\((\d+) uint32\)\s*\n\(undefined\)$/)
  if (!m) malformed('GetFee', raw)

  const fee = Number(m[1])
  if (!Number.isSafeInteger(fee)) malformed('GetFee value', raw)
  return fee
}

export function parsePoolSlot0(raw) {
  const m = String(raw).match(
    /,\((-?\d+) int32\),\((\d+) uint8\),\((true|false) bool\),\((\d+) uint16\),\((\d+) uint16\),\((\d+) uint16\)\}\s+gno\.land\/r\/gnoswap\/pool\.Slot0\)\s*$/
  )
  if (!m) malformed('GetSlot0', raw)

  const [, tick, , unlocked, index, cardinality, cardinalityNext] = m
  const result = {
    tick: Number(tick),
    unlocked: unlocked === 'true',
    index: Number(index),
    cardinality: Number(cardinality),
    cardinalityNext: Number(cardinalityNext),
  }

  if (
    !Number.isSafeInteger(result.tick) ||
    !Number.isSafeInteger(result.index) ||
    !Number.isSafeInteger(result.cardinality) ||
    !Number.isSafeInteger(result.cardinalityNext) ||
    result.cardinality < 1 ||
    result.index < 0 ||
    result.index >= result.cardinality ||
    result.cardinalityNext < result.cardinality
  ) malformed('GetSlot0 fields', raw)

  return result
}

function samePoolSlot0(a, b) {
  return (
    a.tick === b.tick &&
    a.unlocked === b.unlocked &&
    a.index === b.index &&
    a.cardinality === b.cardinality &&
    a.cardinalityNext === b.cardinalityNext
  )
}

export function parsePoolObservation(raw, index) {
  const s = String(raw).trim()
  const m = s.match(
    /^\(struct\{\((-?\d+) int64\),\((-?\d+) int64\),\("(\d+)" string\),\((true|false) bool\)\}\s+gno\.land\/r\/gnoswap\/pool\.Observation\)\s*\(undefined\)$/
  )
  if (!m) malformed(`GetObservationAt(${index})`, raw)

  const result = {
    index,
    timestamp: Number(m[1]),
    tickCumulative: BigInt(m[2]),
    secondsPerLiquidityCumulativeX128: BigInt(m[3]),
    initialized: m[4] === 'true',
  }

  if (!Number.isSafeInteger(result.timestamp)) malformed(`GetObservationAt(${index}) timestamp`, raw)
  return result
}

export function parsePoolObserve(raw) {
  const s = String(raw).trim()
  const m = s.match(
    /^\(slice\[(.*?)\] \[\]int64\)\s*\n\(slice\[(.*?)\] \[\]string\)\s*\n\(undefined\)$/
  )
  if (!m) malformed('Observe', raw)

  const ticks = [...m[1].matchAll(/\((-?\d+) int64\)/g)].map(x => BigInt(x[1]))
  const secondsPerLiquidity = [...m[2].matchAll(/\("(\d+)" string\)/g)].map(x => BigInt(x[1]))

  if (ticks.length !== 2 || secondsPerLiquidity.length !== 2) malformed('Observe result lengths', raw)

  return { cumulatives: ticks, secondsPerLiquidity }
}

export function parsePoolConsult(raw) {
  const s = String(raw).trim()
  const m = s.match(/^\((-?\d+) int32\)\s*\n\("(\d+)" string\)\s*\n\(undefined\)$/)
  if (!m) malformed('OracleConsult', raw)

  const tick = Number(m[1])
  if (!Number.isSafeInteger(tick)) malformed('OracleConsult tick', raw)
  return { tick, harmonicMeanLiquidity: BigInt(m[2]) }
}

export function parsePoolLiquidity(raw) {
  const s = String(raw).trim()
  const m = s.match(/^\("(\d+)" string\)\s*\n\(undefined\)$/)
  if (!m) malformed('GetLiquidity', raw)
  return BigInt(m[1])
}

export function makeChain({ rpcUrl, realm, http }) {
  const rpc = async (method, params) => {
    const j = await getJson(
      rpcUrl,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      },
      http,
    )
    if (j.error || !j.result) throw new Reject('RPC_ERROR', j.error?.message || 'no result')
    return j.result
  }

  const qevalRaw = async (pkgPath, expr) => {
    const input = `${pkgPath}.${expr}`
    const r = (await rpc('abci_query', {
      path: 'vm/qeval',
      data: Buffer.from(input, 'utf8').toString('base64'),
    })).response

    if (r?.ResponseBase?.Error || !r?.ResponseBase?.Data) {
      throw new Reject('RPC_ERROR', `query failed: ${input}`)
    }

    return Buffer.from(r.ResponseBase.Data, 'base64').toString('utf8')
  }

  const qeval = async expr => parseQevalString(await qevalRaw(realm, expr))

  const poolQuery = expr => qevalRaw(POOL_REALM, expr)
  const poolPathArg = path => JSON.stringify(path)

  return {
    async status() {
      const s = await rpc('status', {})
      return {
        chainId: s.node_info.network,
        height: BigInt(s.sync_info.latest_block_height),
        blockTime: Date.parse(s.sync_info.latest_block_time),
      }
    },

    market: async (id, h) => parseMarketView(await qeval(`MarketJSON(${id}, ${h})`)),
    oracle: async (id, h) => parseOracleView(await qeval(`OracleJSON(${id}, ${h})`)),

    async poolSnapshot(pl, { nowSec, lookbackSec } = {}) {
      if (!pl || typeof pl.path !== 'string' || !pl.path) {
        throw new Reject('BAD_PARAMETER', 'pool.path')
      }
      if (!Number.isSafeInteger(nowSec) || nowSec <= 0) {
        throw new Reject('BAD_PARAMETER', 'pool nowSec')
      }
      if (!Number.isSafeInteger(lookbackSec) || lookbackSec <= 0) {
        throw new Reject('BAD_PARAMETER', 'pool lookbackSec')
      }
      if (lookbackSec !== pl.lookbackSec) {
        throw new Reject('BAD_PARAMETER', 'pool lookback mismatch')
      }

      const parts = pl.path.split(':')
      if (parts.length !== 3 || parts.some(part => !part)) {
        throw new Reject('BAD_PARAMETER', 'pool.path must contain token0:token1:fee')
      }

      const [expectedToken0, expectedToken1, feeText] = parts
      if (!/^\d+$/.test(feeText)) {
        throw new Reject('BAD_PARAMETER', 'pool.path fee must be an integer')
      }
      const expectedFee = Number(feeText)
      if (!Number.isSafeInteger(expectedFee)) {
        throw new Reject('BAD_PARAMETER', 'pool.path fee is invalid')
      }

      const path = poolPathArg(pl.path)

      // Verify the live pool identity before trusting any price observations.
      const existsRaw = await poolQuery(`ExistsPoolPath(${path})`)
      if (!parsePoolExists(existsRaw)) {
        throw new Reject('POOL_NOT_FOUND', pl.path)
      }

      const token0Raw = await poolQuery(`GetToken0Path(${path})`)
      const token0 = parsePoolTokenPath(token0Raw, 'GetToken0Path')
      if (token0 !== expectedToken0) {
        throw new Reject('POOL_TOKEN_MISMATCH', `token0 expected ${expectedToken0}, received ${token0}`)
      }

      const token1Raw = await poolQuery(`GetToken1Path(${path})`)
      const token1 = parsePoolTokenPath(token1Raw, 'GetToken1Path')
      if (token1 !== expectedToken1) {
        throw new Reject('POOL_TOKEN_MISMATCH', `token1 expected ${expectedToken1}, received ${token1}`)
      }

      const feeRaw = await poolQuery(`GetFee(${path})`)
      const fee = parsePoolFee(feeRaw)
      if (fee !== expectedFee) {
        throw new Reject('POOL_FEE_MISMATCH', `expected ${expectedFee}, received ${fee}`)
      }

      const slot0Raw = await poolQuery(`GetSlot0(${path})`)
      const slot0 = parsePoolSlot0(slot0Raw)

      if (!slot0.unlocked) {
        throw new Reject('POOL_LOCKED', 'pool is locked before snapshot')
      }

      // Read every currently active ring-buffer slot. cardinalityNext is only
      // reserved capacity and must never be mistaken for initialized history.
      const observations = []
      for (let i = 0; i < slot0.cardinality; i++) {
        const raw = await poolQuery(`GetObservationAt(${path}, ${i})`)
        observations.push(parsePoolObservation(raw, i))
      }

      const observeRaw = await poolQuery(`Observe(${path}, []uint32{${lookbackSec}, 0})`)
      const observed = parsePoolObserve(observeRaw)

      const consultRaw = await poolQuery(`OracleConsult(${path}, ${lookbackSec})`)
      const consult = parsePoolConsult(consultRaw)

      const liquidityRaw = await poolQuery(`GetLiquidity(${path})`)
      const liquidity = parsePoolLiquidity(liquidityRaw)

      // Detect visible pool changes during collection. This is NOT an atomic snapshot: each qeval below runs against whatever
      // block is latest when it is served (no verified pinned height), so the reads can span several blocks. A change that
      // leaves Slot0 and current liquidity identical is not detectable here (see README "Snapshot consistency").
      const finalSlot0Raw = await poolQuery(`GetSlot0(${path})`)
      const finalSlot0 = parsePoolSlot0(finalSlot0Raw)

      if (!finalSlot0.unlocked) {
        throw new Reject('POOL_LOCKED', 'pool is locked after snapshot collection')
      }

      // Current liquidity is not part of Slot0, so it is re-read and compared separately (a mint/burn/swap landing mid-collection
      // would otherwise go unnoticed). Harmonic mean liquidity is NOT re-compared: it legitimately drifts with block time.
      const finalLiquidity = parsePoolLiquidity(await poolQuery(`GetLiquidity(${path})`))
      if (finalLiquidity !== liquidity) {
        throw new Reject('POOL_CHANGED_DURING_READ', `current liquidity before ${liquidity}; after ${finalLiquidity}`)
      }

      if (!samePoolSlot0(slot0, finalSlot0)) {
        throw new Reject(
          'POOL_CHANGED_DURING_READ',
          `before tick/index/cardinality ${slot0.tick}/${slot0.index}/${slot0.cardinality}; after ${finalSlot0.tick}/${finalSlot0.index}/${finalSlot0.cardinality}`,
        )
      }

      return {
        nowSec,
        token0,
        token1,
        fee,
        spotTick: slot0.tick,
        index: slot0.index,
        cardinality: slot0.cardinality,
        observations,
        cumulatives: observed.cumulatives,
        consultTick: consult.tick,
        // OracleConsult's HISTORICAL harmonic mean liquidity (BigInt) and GetLiquidity's CURRENT liquidity (BigInt, `liquidity`):
        // same raw unit, different quantities. Both are enforced separately by evaluateTwap.
        harmonicMeanLiquidity: consult.harmonicMeanLiquidity,
        liquidity,
      }
    },
  }
}