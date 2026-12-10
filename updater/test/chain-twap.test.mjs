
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
  assert.equal(snap.liquidity, 20023203921n)
  assert.equal(calls.length, 109)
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
