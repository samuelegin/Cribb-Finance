import { GnoWallet, GnoJSONRPCProvider } from '@gnolang/gno-js-client'
import { TransactionEndpoint } from '@gnolang/tm2-js-client'
import { assertMayBroadcast } from './authorize.js'

/** Signs MsgCall SubmitPrice(marketID uint64, price uint64). Error text is reduced so signer material cannot leak. */
export async function makeSigner(cfg) {
  assertMayBroadcast(cfg) // no wallet is even constructed unless this chain may be signed for
  const { mnemonic, rpcUrl, realm, gasWanted, gasFee, maxDeposit } = cfg
  let wallet
  try { wallet = await GnoWallet.fromMnemonic(mnemonic.trim()) } catch { throw new Error('REPORTER_MNEMONIC is invalid') }
  wallet.connect(await GnoJSONRPCProvider.create(rpcUrl))
  return {
    address: await wallet.getAddress(),
    async submitPrice(marketId, price) {
      const r = await wallet.callMethod(realm, 'SubmitPrice', [String(marketId), String(price)], TransactionEndpoint.BROADCAST_TX_COMMIT,
        undefined, new Map([['ugnot', maxDeposit]]), { gas_wanted: BigInt(gasWanted), gas_fee: `${gasFee}ugnot` })
      return { hash: r.hash, height: r.height }
    },
  }
}
