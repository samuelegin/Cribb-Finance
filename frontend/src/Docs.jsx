import { Nav, Footer, ONYX_URL, GITHUB_URL } from './site.jsx'
import { REALM } from './lib/config.js'

const SECTIONS = [
  ['overview', 'Overview'], ['how', 'How it works'], ['create', 'Create a Cribb'], ['wallet', 'Wallet & network'], ['builders', 'For builders'], ['risks', 'Risks'],
]
const H = ({ id, children }) => <h2 id={id} className="display scroll-mt-24 text-3xl md:text-5xl">{children}</h2>
const P = ({ children }) => <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate md:text-lg">{children}</p>
const Code = ({ children }) => <code className="break-all rounded bg-paper px-1.5 py-0.5 font-mono text-[13px] text-obsidian">{children}</code>
const Ext = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="font-medium text-obsidian underline decoration-lime decoration-2 underline-offset-4">{children}</a>

export default function Docs() {
  const scrollTo = (e, id) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }
  return (
    <>
      <Nav active="docs" />
      <main className="mx-auto max-w-7xl px-5 pb-24 pt-28 md:px-8 md:pt-32">
        <h1 className="display text-[clamp(3rem,8vw,6rem)]">Docs</h1>
        <div className="mt-10 grid gap-10 md:grid-cols-[200px_1fr] md:gap-16">
          <nav aria-label="On this page" className="md:sticky md:top-24 md:self-start">
            <ul className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-col md:gap-1 md:overflow-visible md:px-0">
              {SECTIONS.map(([id, l]) => <li key={id} className="shrink-0"><a href={`#${id}`} onClick={e => scrollTo(e, id)} className="block whitespace-nowrap rounded-full border border-obsidian/15 px-4 py-1.5 text-sm text-slate transition hover:border-obsidian hover:text-obsidian md:border-0 md:px-0 md:py-1">{l}</a></li>)}
            </ul>
          </nav>
          <div className="min-w-0 space-y-16">
            <section><H id="overview">Overview</H>
              <P>Cribb is a permissionless credit layer for Gno.land. Anyone can open an isolated lending market for a registered GRC20 token. Lenders supply native GNOT and earn interest. Borrowers lock the token as collateral and borrow GNOT against it.</P>
              <P>Every market keeps its own liquidity, reserves, risk parameters and oracle, so trouble in one market does not spill into another.</P></section>
            <section><H id="how">How it works</H>
              <ol className="mt-4 max-w-2xl list-decimal space-y-3 pl-5 text-base leading-relaxed text-slate md:text-lg">
                <li><b className="font-semibold text-obsidian">Supply GNOT</b> to a market to earn interest from borrowers. Withdraw whenever there is available liquidity.</li>
                <li><b className="font-semibold text-obsidian">Deposit collateral.</b> Approve the Cribb realm on the token, then deposit the GRC20 into the market.</li>
                <li><b className="font-semibold text-obsidian">Borrow GNOT</b> up to the market’s max LTV, limited by the oracle price and available liquidity.</li>
                <li><b className="font-semibold text-obsidian">Repay</b> your debt with interest, then withdraw your collateral.</li>
                <li><b className="font-semibold text-obsidian">Liquidation.</b> If a position’s health factor falls below 1.00, anyone can repay part of the debt and receive the collateral plus a bonus.</li>
              </ol>
              <P>Interest follows a kinked, utilization-based curve: rates rise gently until the kink, then steeply, to pull utilization back down.</P>
              <p className="mt-6"><a href="#/app/markets" className="inline-flex rounded-full bg-lime px-6 py-3 font-semibold text-obsidian transition hover:brightness-95">Open markets</a></p></section>
            <section><H id="create">Create a Cribb</H>
              <P>Open <a href="#/app/create" className="font-medium text-obsidian underline decoration-lime decoration-2 underline-offset-4">Create a Cribb</a>, enter the token’s registry key (<Code>gno.land/r/…/token.SYMBOL</Code>) and set its risk parameters: max LTV, liquidation threshold and bonus, interest curve, reserve factor, oracle quorum, price age and jump limits, and minimum debt. The form checks every rule the realm enforces, including that threshold × (1 + bonus) stays at or below 100%, before you can deploy.</P>
              <P>Creating a market does not require you to supply any liquidity.</P></section>
            <section><H id="wallet">Wallet &amp; network</H>
              <P>Cribb uses the <Ext href="https://adena.app">Adena</Ext> wallet on the Gno.land <b className="font-semibold text-obsidian">Onyx testnet</b> (<Code>onyx-1</Code>). Use the wallet button in the app to see your balance, copy your address, switch network or disconnect. Test GNOT is available from the <Ext href="https://faucet.gno.land">faucet</Ext>. Browse the chain on the <Ext href={ONYX_URL}>Onyx explorer</Ext>.</P></section>
            <section><H id="builders">For builders</H>
              <P>Cribb is written in pure Gno. A stateless <Code>/p/</Code> package holds the math and a <Code>/r/</Code> realm holds state. Any realm can import the math or call the read-only JSON views:</P>
              <ul className="mt-4 max-w-2xl list-disc space-y-2 pl-5 text-base text-slate md:text-lg">
                <li><Code>MarketCount()</Code>, <Code>MarketJSON(id, asOf)</Code></li>
                <li><Code>PositionJSON(id, user, asOf)</Code>, <Code>OracleJSON(id, asOf)</Code></li>
                <li><Code>PreviewSupplyShares</Code>, <Code>PreviewWithdrawShares</Code>, <Code>PreviewBorrowShares</Code></li>
                <li><Code>RealmAddress()</Code> — the address to approve on the token realm</li>
              </ul>
              <P>Realm: <Code>{REALM}</Code></P>
              <p className="mt-4"><Ext href={GITHUB_URL}>Source code and full ABI on GitHub ↗</Ext></p></section>
            <section><H id="risks">Risks</H>
              <P>Cribb is an unaudited testnet release. Do not use real funds or mainnet. The reporter-based oracle is a trust assumption: a thin quorum or oracle failure can block borrowing, withdrawals and liquidations, and bad debt can accumulate meanwhile. Contracts can fail and on-chain transactions cannot be reversed.</P></section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
