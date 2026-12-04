# SECURITY_NOTES — Milestone 02

> ## Document status (read first)
> This file mixes **current Stage B** notes and **historical Stage A** text. Historical text is kept unchanged on purpose; where it is superseded, a `Stage B update` note follows it.
>
> | Topic | Stage A text said | Current (Stage B) state |
> |---|---|---|
> | GRC20 adapter | not implemented; `CreateMarket` fails closed with `ErrTokenRegistryUnverified` | **Implemented** (`grc20_adapter.gno`), tested locally against a real `grc20` token and the vendored `grc20reg`. **Not verified against Onyx's deployed registry.** |
> | Allowance / spender semantics | unverified | **Defined and tested locally**: spender is the Cribb realm address (`RealmAddress()`). Not verified on a live node. |
> | `gno.land/p/nt/avl/v0` API | assumed from memory | Compiles and passes tests on Gno v1.8.0; still documented upstream as unaudited. |
> | Getters / primitive `CreateMarket` | missing | Closed (`MarketJSON`, `PositionJSON`, `OracleJSON`, `Preview*Shares`, `RealmAddress`, `CreateMarketSimple`). |
> | "Do not deploy" | absolute | Still true for **mainnet and real funds**. A testnet-only (Onyx) deployment for experimentation is planned (`DEPLOYMENT_ONYX.md`); it is not evidence of safety. |
> | Oracle | trust assumption | **Unchanged and still a trust assumption** (see below). |
>
> ### Oracle: deliberately deferred, open risks
> The oracle implementation was **not** redesigned, replaced or weakened in Stage B or in the documentation/deployment-preparation task. Improvements are deferred until after testnet testing. Open and prominent:
> - The reporter-based oracle is a **trust assumption** (reporter honesty).
> - **First-price and price-manipulation risks remain** (no baseline for the first price; the price may be walked by up to `MaxPriceJumpBps` per accepted update, every block).
> - A **thin quorum can cause denial of service**.
> - **Oracle failures can block borrowing, collateral withdrawals and liquidations**, so bad debt can accumulate meanwhile.
> - Testnet experimentation must **not** be represented as proof of financial safety. Cribb is **not audited, not production ready and not safe for real funds**.


## Stage B notes (UNAUDITED)

### GRC20 adapter
- Spender is the **Cribb realm address**: `grc20reg.TransferFrom` spends as the calling realm, and `DepositCollateral` only pulls from the *caller*. Users approve exactly what they deposit; an approval to the realm cannot be spent on someone else's behalf by Cribb code.
- The engine still measures balance deltas (exact-delta on deposit, solvency `balance >= accounted collateral` before deposit/withdraw), so a token issuer that burns/moves the realm's balance halts that market (`ErrCollateralInsolvent`) instead of letting it misaccount. It cannot make the market solvent again.
- The engine wraps any `TransferFrom` error into the generic `ErrTokenTransferFailed`; the adapter's finer errors (allowance / balance) are not shown to users.
- **Permissionless token choice is unchanged**: any registered GRC20 can be a collateral token. The token realm's author controls mint/burn/freeze semantics of that market's collateral. Isolated markets contain the damage to that market; there is no allowlist (product decision, not made here).
- Failed token calls panic (registry `TransferFrom` has no error return). Safety then depends on **chain-level rollback of the whole tx**, which was NOT verified on a node (the unit-test VM keeps the other realm's state after a caught panic).

### Stage B: oracle (review result, not a security upgrade)
Reviewed `oracle.gno` against its tests; no logic defect found. New adversarial tests pin the behaviour:
- Only registered reporters can submit; removal is immediate; only the admin removes/recovers.
- 3 fresh reporters: one liar (high or low, in any address order) cannot move the median or trip the breaker.
- **Thin quorum (2 fresh reporters, quorum 2): one liar has half the weight of the mean and can trip the breaker => borrow/withdraw/liquidate blocked (DoS, not theft).** Recovery needs: remove liar, add an honest reporter, in-band quorum price. Recommendation (not enforced, would change Stage A semantics/tests): operate with quorum >= 3 and >= 5 reporters.
- **A first price has no baseline**: an absurd first price is accepted; the market is then recoverable only by a sane quorum tripping the breaker plus the admin's `RecoverOracle`.
- A price walk of up to MaxPriceJumpBps per accepted update is allowed every block; colluding reporters can move the price arbitrarily fast. Trust = reporter honesty. No verified on-chain price source was available, so none was integrated (inventing one is out of scope).
- Admin and reporter keys are single points of trust; no timelock/multisig exists.

### Views
Read-only, copy-based; a test asserts stored state is unchanged after repeated calls at a far-future height. `asOfHeight` is caller-supplied: a client can pass a wrong height and see wrong *display* values; entry points never use view data.



Unaudited financial code. Compiled and tested on Gno v1.8.0 (see BUILD_STATUS.md) but NOT audited. Do not deploy.

> *Stage B update: "do not deploy" remains in force for mainnet and real funds. Onyx-testnet-only deployment for experiments is covered by `../DEPLOYMENT_ONYX.md`.*

## Threat model (summary)
Adversaries: malicious borrowers/lenders/liquidators, malicious or fee-charging
collateral tokens (including reentrant ones), colluding or compromised oracle
reporters, a malicious market creator, a compromised administrator, MEV/ordering
within a block.

## Oracle assumptions
- A quorum of authorized reporters is **not** a trustworthy oracle. Reporter
  collusion/compromise, a manipulable source, thin liquidity in the underlying
  market, and governance mistakes can all produce a "valid" wrong price.
- Quorum can be as low as 1 (market creator chooses it, 1..32). Lenders must
  check each market's quorum; the admin chooses reporters, the creator cannot.
- Median defeats a minority of bad reporters only if quorum >= 3 and honest
  reporters are the majority. Even count uses floor of the middle pair.
- The jump check is per update; repeated in-band steps (<= MaxPriceJumpBps) can
  walk a price anywhere, and a legitimate crash larger than the band trips the
  breaker, blocking borrows, collateral withdrawals **and liquidations** until
  the admin runs `RecoverOracle`. During that window bad debt can accumulate.
  Recovery uses the reporters' own median; whoever controls a quorum of
  reporters controls recovery.
- Staleness is measured from the last accepted aggregate and the current fresh
  quorum; reporters must keep submitting within `MaxPriceAgeBlocks`.
- Same-block price updates are allowed.

## Administrator trust
Can: add/remove reporters, pause/unpause, trigger oracle recovery, hand over the
role (two-step). Cannot (no code path exists): withdraw funds, change positions,
debt, supply, collateral token, risk config or accounting. Can still harm users
indirectly: removing reporters or pausing blocks borrowing/collateral exits and
can freeze price-dependent actions; a captured reporter set can mis-price.
The initial admin is the namespace owner address constant in `cribb.gno`.
Admin key loss/compromise has no on-chain remedy.

## Token risks
- **The production GRC20 adapter is NOT implemented.** The GRC20/registry API
  could not be verified (no source or network access).
  > *Stage B update: superseded. The adapter exists and is tested locally; Onyx's deployed registry is still unverified (see status table above).* `tokenResolver` defaults
  to a resolver that returns `ErrTokenRegistryUnverified`, so `CreateMarket`
  fails closed on-chain. Tests replace it with fakes; fakes prove engine logic
  only, not compatibility with any real token.
- Defences implemented: exact balance-delta check on incoming and outgoing
  transfers (rejects fee-on-transfer, burns, rebases within a call), decimals
  check at creation and on every use, identity = registry path, one market per
  path, realm token balance must cover accounted collateral before payouts.
- Not defended: tokens that rebase *between* calls (balance later below
  accounted collateral -> payouts fail with `ErrCollateralInsolvent`), tokens
  that can be paused/blacklisted/upgraded by an owner, tokens with hooks that
  call into other realms in ways the lock does not model, admin-mintable tokens.
- Allowance semantics (who is `spender`, which Teller/CallerTeller is used) are
  unverified.
  > *Stage B update: spender = the Cribb realm address; tested locally, unverified on a live node.*

## External calls, rollback and reentrancy
- Ordering: incoming token call before any credit; outgoing calls after state
  commit; on failure the engine restores a snapshot of exactly the touched
  market, position and `totalCash`.
- Entry points panic on any error, which is **assumed** to revert the whole
  transaction (state and attached coins). This VM behaviour was not verified.
  Where an irreversible external effect already happened (collateral sent, then
  native refund fails), the engine restores its own state but relies on the VM
  rollback for the token movement. Tests simulate this only with fakes.
- A boolean lock rejects reentrant engine calls during token transfers. A lock
  is not proof of safety: it does not cover cross-realm reentry into other
  realms' state, and it is only as good as the assumption that a panic rolls the
  lock back or the call returns normally.
- `banker.SendCoins` is assumed to panic on failure; the adapter cannot return
  an error for it.

## Bad debt
Only recognised when a liquidation exhausts collateral (reserves first, then
lender write-down; see ARCHITECTURE.md). Unrecognised cases: a position holding
**non-zero but worthless** collateral (value rounds to 0) with debt cannot be
liquidated (`ErrInsufficientCollateral`/`ErrDustLiquidation`) and its debt stays
on the books until the borrower acts. Losses are permanent; no recovery or
insurance exists; reserves can never be withdrawn in this milestone.

## Accounting limits inherited from Milestone 01
`uint64` amounts: a market's supply is capped near 1.8e13 ugnot (shares start at
1e6 per ugnot); 18-decimal collateral caps near 18.4 tokens per position.
Virtual shares make donation inflation unprofitable but do not fully protect a
victim in extreme cases; `minShares` is the user's floor. Raw transfers to the
realm are not accounted and cannot move share prices.

## AVL dependency
> *Stage B update: the package compiles and its tests pass on Gno v1.8.0, so the "assumed from memory" API risk below is reduced; it remains upstream-unaudited.*

`gno.land/p/nt/avl/v0` is documented upstream as **unaudited**. Import path and
API (`NewTree`, `Get`, `Set`, `Remove`, `Iterate`, `Size`) are assumed from
memory/spec and unverified. Iteration order is key-sorted (deterministic).

## Other known limitations
- Gas is unmeasured: oracle loops (<=32 reporters), the bit-by-bit 192-bit
  division, and unbounded market count (Render iterates all markets).
- Permissionless creation lets anyone create markets with unusual but valid
  parameters and pick the quorum; markets are only as safe as their parameters.
- No pagination, no events (audit records only), no reserve withdrawal, no
  repay-on-behalf, no protocol fee sink.
- Entry points (actions.gno) are covered by `actions_test.gno` and a filetest on
  Gno v1.8.0 with the real banker/OriginSend, but with a FAKE collateral token;
  the GRC20/Onyx adapter is unverified and fails closed. Real `maketx run` /
  node-level behaviour is not integration-tested (see BUILD_STATUS.md).

## Payment safety (payable entry points)
`unsafe.OriginSend()` reports the coins attached to the original transaction,
not what this realm received. An intermediary code realm or a `maketx run`
ephemeral realm can consume that envelope and still call us. `Supply`, `Repay`
and `Liquidate` therefore require `cur.Previous().IsUserCall()` before reading
it (`IsUser()` is NOT sufficient: it accepts `maketx run`). Consequence: other
realms cannot supply/repay/liquidate on behalf of users via these functions;
that is intentional. Defence in depth: the engine's native-backing check still
fails closed if the realm balance does not cover accounted cash. Tested with
simulated caller shapes plus one real cross-realm filetest; see BUILD_STATUS.md
for what is not proven.

## Stage A note -- resolver plumbing (no risk closed)
The package-level `tokenResolver` described under "Token risks" no longer exists;
the resolver is per call (`Env.Tokens`, built from the live `cur`) and a missing one
fails closed. This is a refactor only. Every unresolved token risk listed above
remains open: no real adapter, allowance semantics still unproven on a real token,
no decision on a token allowlist (registry membership is not trust: a token's own
realm can mint and burn), and panic behaviour of the Onyx registry inside the
engine's rollback logic untested. New surface to review: `tokenResolverFactory` is a
mutable package-level function variable that exists for test injection; it holds no
realm and no resolver instance. Stage B must also decide how `gno test` and the
build resolve the GRC20/registry dependencies (default remote is mainnet).

## Stage A final audit note -- test seam removed
The "new surface to review" above (`tokenResolverFactory`, a mutable package-level
function variable) NO LONGER EXISTS in this drop. The production resolver comes from
the plain function `productionResolver(cur)`; no production file contains a permissive
resolver, and no package-level resolver or factory remains
(`python tools/stage_a_checks.py static`). The earlier note is kept above as history.
New surface to review: the four unexported `*With` bodies take a `TokenResolver`
parameter; they are unexported so other realms cannot call them, and the only
production callers are the exported wrappers, which pass `productionResolver(cur)`.
`newEnv` accepts any resolver, so a future edit that passes something else at a
wrapper is the remaining regression risk; it is guarded by tests that run the real
exported entry points and by the scripted mutations. This drop's tests were NOT run
with Gno by the auditor. All unresolved token risks above remain open.
