// PKGPATH: gno.land/r/attacker/wrapper
package wrapper

import (
	"chain"
	"testing"

	cribb "gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb2"
)

func main(cur realm) {
	testing.SetOriginSend(chain.Coins{{Denom: "ugnot", Amount: 1_000_000_000}})

	println("Supply:", revive(func() { cribb.Supply(cross(cur), 1, 0) }))
	println("Repay:", revive(func() { cribb.Repay(cross(cur), 1) }))
	println("Liquidate:", revive(func() { cribb.Liquidate(cross(cur), 1, address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"), 0) }))
}