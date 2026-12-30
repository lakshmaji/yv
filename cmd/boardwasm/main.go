//go:build js && wasm

// boardwasm carries the board's rules into a browser. It sets
// globalThis.yvBoard(op, bytes), which answers with JSON, and then waits to be
// called. What it can do is in internal/board/wasmapi.
package main

import (
	"syscall/js"

	"yv/internal/board/wasmapi"
)

func main() {
	js.Global().Set("yvBoard", js.FuncOf(func(_ js.Value, args []js.Value) any {
		payload := make([]byte, args[1].Get("length").Int())
		js.CopyBytesToGo(payload, args[1])
		return string(wasmapi.Call(args[0].String(), payload))
	}))
	select {}
}
