
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  parsePoolExists,
  parsePoolTokenPath,
  parsePoolFee,
  parsePoolSlot0,
  parsePoolObservation,
  parsePoolObserve,
  parsePoolConsult,
  parsePoolLiquidity,
} from '../src/chain.js'

const fixture = name => {
  const text = readFileSync(
    new URL(`./fixtures/onyx-pool/${name}.txt`, import.meta.url),
    'utf8',
  )
  return text.replace(/^height: 0\r?\ndata: /, '').trim()
}

test('pool metadata parsers read live Onyx getter structures', () => {
  assert.equal(parsePoolExists('(true bool)\n(undefined)'), true)
  assert.equal(parsePoolExists('(false bool)\n(undefined)'), false)
  assert.equal(
    parsePoolTokenPath('("gno.land/r/gnoland/wugnot.wugnot" string)\n(undefined)', 'GetToken0Path'),
    'gno.land/r/gnoland/wugnot.wugnot',
  )
  assert.equal(
    parsePoolTokenPath('("gno.land/r/gnoswap/gns.GNS" string)\n(undefined)', 'GetToken1Path'),
    'gno.land/r/gnoswap/gns.GNS',
  )
  assert.equal(parsePoolFee('(3000 uint32)\n(undefined)'), 3000)
})

test('pool metadata parsers reject malformed output', () => {
  assert.throws(() => parsePoolExists('invalid'), e => e.code === 'BAD_POOL_QEVAL')
  assert.throws(() => parsePoolTokenPath('invalid'), e => e.code === 'BAD_POOL_QEVAL')
  assert.throws(() => parsePoolFee('invalid'), e => e.code === 'BAD_POOL_QEVAL')
})

test('GetSlot0 parser reads the captured Onyx structure', () => {
  const result = parsePoolSlot0(fixture('slot0'))

  assert.deepEqual(result, {
    tick: 13826,
    unlocked: true,
    index: 2,
    cardinality: 100,
    cardinalityNext: 100,
  })
})

test('GetObservationAt parser reads initialized observations', () => {
  const result = parsePoolObservation(fixture('observation_1'), 1)

  assert.deepEqual(result, {
    index: 1,
    timestamp: 1796889369,
    tickCumulative: 54933251272n,
    secondsPerLiquidityCumulativeX128: 217293740593799062139409933952854789n,
    initialized: true,
  })
})

test('GetObservationAt parser recognizes uninitialized slots', () => {
  const result = parsePoolObservation(fixture('observation_3'), 3)

  assert.equal(result.timestamp, 1)
  assert.equal(result.tickCumulative, 0n)
  assert.equal(result.initialized, false)
})

test('Observe parser reads both cumulative tick values', () => {
  const result = parsePoolObserve(fixture('observe_1800_0'))

  assert.deepEqual(result.cumulatives, [
    54995938356n,
    55020825156n,
  ])

  assert.deepEqual(result.secondsPerLiquidity, [
    217373360754360418745614454927406205n,
    217403950677075799017860051376444995n,
  ])
})

test('OracleConsult parser reads tick and harmonic mean liquidity', () => {
  assert.deepEqual(parsePoolConsult(fixture('consult_1800')), {
    tick: 13826,
    harmonicMeanLiquidity: 20023203921n,
  })
})

test('GetLiquidity parser reads the liquidity string', () => {
  assert.equal(parsePoolLiquidity(fixture('liquidity')), 20023203921n)
})

test('pool parsers reject malformed output', () => {
  assert.throws(() => parsePoolSlot0('invalid'), e => e.code === 'BAD_POOL_QEVAL')
  assert.throws(() => parsePoolObservation('invalid', 0), e => e.code === 'BAD_POOL_QEVAL')
  assert.throws(() => parsePoolObserve('invalid'), e => e.code === 'BAD_POOL_QEVAL')
  assert.throws(() => parsePoolConsult('invalid'), e => e.code === 'BAD_POOL_QEVAL')
  assert.throws(() => parsePoolLiquidity('invalid'), e => e.code === 'BAD_POOL_QEVAL')
})

test('poolSnapshot verifies live pool metadata and assembles the captured snapshot', async () => {
  const { makeChain } = await import('../src/chain.js')

  const rawFixture = name =>
    readFileSync(
      new URL(`./fixtures/onyx-pool/${name}.txt`, import.meta.url),
      'utf8',
    ).replace(/^height: 0\r?\ndata: /, '').trim()

  const responses = {
    exists: '(true bool)\n(undefined)',
    token0: '("gno.land/r/gnoland/wugnot.wugnot" string)\n(undefined)',
    token1: '("gno.land/r/gnoswap/gns.GNS" string)\n(undefined)',
    fee: '(3000 uint32)\n(undefined)',
    slot0: rawFixture('slot0'),
    observation_0: rawFixture('observation_0'),
    observation_1: rawFixture('observation_1'),
    observation_2: rawFixture('observation_2'),
    observation_3: rawFixture('observation_3'),
    observe: rawFixture('observe_1800_0'),
    consult: rawFixture('consult_1800'),
    liquidity: rawFixture('liquidity'),
  }

  const calls = []

  const fetchFn = async (_url, options) => {
    const request = JSON.parse(options.body)
    const input = Buffer.from(request.params.data, 'base64').toString('utf8')
    calls.push(input)

    let raw

    if (input.includes('.ExistsPoolPath(')) {
      raw = responses.exists
    } else if (input.includes('.GetToken0Path(')) {
      raw = responses.token0
    } else if (input.includes('.GetToken1Path(')) {
      raw = responses.token1
    } else if (input.includes('.GetFee(')) {
      raw = responses.fee
    } else if (input.startsWith('gno.land/r/gnoswap/pool.GetSlot0(')) {
      raw = responses.slot0
    } else if (input.includes('.GetObservationAt(')) {
      const match = input.match(/GetObservationAt\(.*,\s*(\d+)\)$/)
      assert.ok(match, `Unexpected observation query: ${input}`)
      const index = Number(match[1])
      raw = responses[`observation_${Math.min(index, 3)}`]
    } else if (input.includes('.Observe(')) {
      raw = responses.observe
    } else if (input.includes('.OracleConsult(')) {
      raw = responses.consult
    } else if (input.includes('.GetLiquidity(')) {
      raw = responses.liquidity
    } else {
      assert.fail(`Unexpected RPC query: ${input}`)
    }

    return {
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: request.id,
        result: {
          response: {
            ResponseBase: {
              Error: null,
              Data: Buffer.from(raw, 'utf8').toString('base64'),
            },
          },
        },
      }),
    }
  }

  const chain = makeChain({
    rpcUrl: 'http://mock',
    realm: 'r',
    http: { fetchFn, retries: 0 },
  })

  const snap = await chain.poolSnapshot(
    {
      path: 'gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000',
      lookbackSec: 1800,
    },
    {
      nowSec: 1796894082,
      lookbackSec: 1800,
    },
  )

  assert.equal(snap.token0, 'gno.land/r/gnoland/wugnot.wugnot')
  assert.equal(snap.token1, 'gno.land/r/gnoswap/gns.GNS')
  assert.equal(snap.fee, 3000)
  assert.equal(snap.spotTick, 13826)
  assert.equal(snap.index, 2)
  assert.equal(snap.cardinality, 100)
  assert.equal(snap.observations.length, 100)

  assert.deepEqual(
    snap.observations.slice(0, 3).map(o => o.initialized),
    [true, true, true],
  )

  assert.ok(snap.observations.slice(3).every(o => !o.initialized))

  assert.deepEqual(snap.cumulatives, [
    54995938356n,
    55020825156n,
  ])

  assert.equal(snap.consultTick, 13826)
  assert.equal(snap.liquidity, 20023203921n) // CURRENT liquidity (GetLiquidity)
  assert.equal(snap.harmonicMeanLiquidity, 20023203921n) // HISTORICAL harmonic mean liquidity (OracleConsult), carried separately
  assert.equal(calls.length, 110) // 109 reads + the closing GetLiquidity re-read
})

test('poolSnapshot rejects a missing pool', async () => {
  const { makeChain } = await import('../src/chain.js')

  const fetchFn = async (_url, options) => {
    const request = JSON.parse(options.body)
    const raw = '(false bool)\n(undefined)'

    return {
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: request.id,
        result: {
          response: {
            ResponseBase: {
              Error: null,
              Data: Buffer.from(raw, 'utf8').toString('base64'),
            },
          },
        },
      }),
    }
  }

  const chain = makeChain({
    rpcUrl: 'http://mock',
    realm: 'r',
    http: { fetchFn, retries: 0 },
  })

  await assert.rejects(
    chain.poolSnapshot(
      {
        path: 'gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000',
        lookbackSec: 1800,
      },
      { nowSec: 1796894082, lookbackSec: 1800 },
    ),
    e => e.code === 'POOL_NOT_FOUND',
  )
})

// ---- harmonic mean liquidity, observation reads and mid-read change detection (deterministic mocked RPC) ----
const PATH = 'gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000'
const raw = name => readFileSync(new URL(`./fixtures/onyx-pool/${name}.txt`, import.meta.url), 'utf8').replace(/^height: 0\r?\ndata: /, '').trim()
const ok = text => ({ ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, result: { response: { ResponseBase: { Error: null, Data: Buffer.from(text, 'utf8').toString('base64') } } } }) })

// `over` replaces responses by name; a function value receives the 1-based call number of that getter.
async function mockSnapshot(over = {}) {
  const { makeChain } = await import('../src/chain.js')
  const base = {
    exists: '(true bool)\n(undefined)', token0: '("gno.land/r/gnoland/wugnot.wugnot" string)\n(undefined)', token1: '("gno.land/r/gnoswap/gns.GNS" string)\n(undefined)',
    fee: '(3000 uint32)\n(undefined)', slot0: raw('slot0'), observe: raw('observe_1800_0'), consult: raw('consult_1800'), liquidity: raw('liquidity'),
  }
  const r = { ...base, ...over }
  const n = {}, reads = []
  const pick = (name, input) => { n[name] = (n[name] || 0) + 1; const v = r[name]; return typeof v === 'function' ? v(n[name], input) : v }
  const fetchFn = async (_u, o) => {
    const input = Buffer.from(JSON.parse(o.body).params.data, 'base64').toString('utf8')
    if (input.includes('.ExistsPoolPath(')) return ok(pick('exists', input))
    if (input.includes('.GetToken0Path(')) return ok(pick('token0', input))
    if (input.includes('.GetToken1Path(')) return ok(pick('token1', input))
    if (input.includes('.GetFee(')) return ok(pick('fee', input))
    if (input.includes('.GetSlot0(')) return ok(pick('slot0', input))
    if (input.includes('.GetObservationAt(')) { const i = Number(input.match(/,\s*(\d+)\)$/)[1]); reads.push(i); return ok(raw(`observation_${Math.min(i, 3)}`)) }
    if (input.includes('.Observe(')) return ok(pick('observe', input))
    if (input.includes('.OracleConsult(')) return ok(pick('consult', input))
    if (input.includes('.GetLiquidity(')) return ok(pick('liquidity', input))
    assert.fail(`Unexpected RPC query: ${input}`)
  }
  const chain = makeChain({ rpcUrl: 'http://mock', realm: 'r', http: { fetchFn, retries: 0 } })
  return { chain, reads, snapshot: () => chain.poolSnapshot({ path: PATH, lookbackSec: 1800 }, { nowSec: 1796894082, lookbackSec: 1800 }) }
}

test('poolSnapshot carries OracleConsult harmonic mean liquidity separately from current liquidity', async () => {
  const consult = '(13826 int32)\n("7777" string)\n(undefined)' // deliberately different from GetLiquidity (20023203921)
  const { snapshot } = await mockSnapshot({ consult })
  const s = await snapshot()
  assert.equal(s.harmonicMeanLiquidity, 7777n)
  assert.equal(s.liquidity, 20023203921n)
  assert.equal(s.consultTick, 13826)
})

test('OracleConsult parser: zero parses (rejected later by evaluateTwap), negative or missing harmonic mean liquidity is malformed', () => {
  assert.equal(parsePoolConsult('(13826 int32)\n("0" string)\n(undefined)').harmonicMeanLiquidity, 0n)
  for (const bad of ['(13826 int32)\n("-5" string)\n(undefined)', '(13826 int32)\n(undefined)', '(13826 int32)\n("abc" string)\n(undefined)', '(13826 int32)\n(5 uint64)\n(undefined)', '(13826 int32)\n("" string)\n(undefined)'])
    assert.throws(() => parsePoolConsult(bad), e => e.code === 'BAD_POOL_QEVAL', bad)
})

test('UNITS (captured Onyx fixtures): harmonic mean liquidity is raw pool liquidity L, the same unit as GetLiquidity', () => {
  // GnoSwap/Uniswap-style definition: HML = secondsAgo * 2^128 / (secondsPerLiquidityCumulativeX128[now] - [secondsAgo ago]).
  // Reproducing the OracleConsult value from the Observe data proves the unit; it is evidence, not a runtime check (same data, same pool).
  const { secondsPerLiquidity } = parsePoolObserve(fixture('observe_1800_0'))
  const hml = (1800n * (1n << 128n)) / (secondsPerLiquidity[1] - secondsPerLiquidity[0])
  assert.equal(hml, parsePoolConsult(fixture('consult_1800')).harmonicMeanLiquidity)
  assert.equal(hml, parsePoolLiquidity(fixture('liquidity'))) // equal here only because liquidity was constant over the window
})

test('observation reads stop at cardinality: cardinalityNext is reserved capacity, never history', async () => {
  const slot0 = raw('slot0').replace('(100 uint16),(100 uint16)}', '(100 uint16),(500 uint16)}')
  assert.equal(parsePoolSlot0(slot0).cardinalityNext, 500)
  const { snapshot, reads } = await mockSnapshot({ slot0 })
  const s = await snapshot()
  assert.equal(reads.length, 100)
  assert.equal(Math.max(...reads), 99)
  assert.equal(s.cardinality, 100)
  assert.equal(s.observations.length, 100)
  // malformed: cardinalityNext below cardinality is refused outright
  assert.throws(() => parsePoolSlot0(raw('slot0').replace('(100 uint16),(100 uint16)}', '(100 uint16),(50 uint16)}')), e => e.code === 'BAD_POOL_QEVAL')
})

test('poolSnapshot fails closed when the pool is locked or Slot0 changes while it is being read', async () => {
  const slot0 = raw('slot0')
  const moved = slot0.replace('(13826 int32)', '(13827 int32)')
  const newObs = slot0.replace('(2 uint16),(100 uint16)', '(3 uint16),(100 uint16)')
  for (const [label, second] of [['tick', moved], ['observation index', newObs]]) {
    const { snapshot } = await mockSnapshot({ slot0: n => (n === 1 ? slot0 : second) })
    await assert.rejects(snapshot(), e => e.code === 'POOL_CHANGED_DURING_READ', label)
  }
  const locked = slot0.replace('(true bool)', '(false bool)')
  await assert.rejects((await mockSnapshot({ slot0: locked })).snapshot(), e => e.code === 'POOL_LOCKED')
  await assert.rejects((await mockSnapshot({ slot0: n => (n === 1 ? slot0 : locked) })).snapshot(), e => e.code === 'POOL_LOCKED')
})

test('poolSnapshot fails closed when current liquidity changes while it is being read', async () => {
  const { snapshot } = await mockSnapshot({ liquidity: n => (n === 1 ? '("20023203921" string)\n(undefined)' : '("20023203922" string)\n(undefined)') })
  await assert.rejects(snapshot(), e => e.code === 'POOL_CHANGED_DURING_READ' && /liquidity/.test(e.message))
  // unchanged liquidity passes
  assert.equal((await (await mockSnapshot()).snapshot()).liquidity, 20023203921n)
})
