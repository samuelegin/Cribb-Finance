// Package cribbtok8 is a TEST FIXTURE ONLY (never part of the Cribb deployment set):
// a real GRC20 token built with the real gno.land/p/nt/grc20/v0 and registered
// in the real gno.land/r/nt/grc20reg/v0, with an unrestricted Faucet and Burn so
// tests can create balances and simulate a token issuer acting against Cribb.
package cribbtok8

import (
	"gno.land/p/nt/grc20/v0"
	"gno.land/r/nt/grc20reg/v0"
)

var (
	Token  *grc20.Token
	ledger *grc20.PrivateLedger
	teller grc20.Teller
)

func init(cur realm) {
	Token, ledger = grc20.NewToken("Cribb Test Token", "CTK8", 8, 0, cur)
	teller = ledger.CallerTeller()
	grc20reg.Register(cross(cur), Token, "")
}

func BalanceOf(owner address) int64             { return teller.BalanceOf(owner) }
func Allowance(owner, spender address) int64    { return teller.Allowance(owner, spender) }
func Transfer(cur realm, to address, a int64)   { check(teller.Transfer(0, cur, to, a)) }
func Approve(cur realm, spender address, a int64) { check(teller.Approve(0, cur, spender, a)) }
func Faucet(cur realm, to address, a int64)     { check(ledger.Mint(to, a)) }
func Burn(cur realm, from address, a int64)     { check(ledger.Burn(from, a)) }

func check(err error) {
	if err != nil {
		panic(err)
	}
}
