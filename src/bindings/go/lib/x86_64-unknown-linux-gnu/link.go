// Package lib links the prebuilt Rust archive for this target.
package lib

// #cgo LDFLAGS: ${SRCDIR}/liblexsift.a -ldl -lpthread -lm -lrt -lutil
import "C"
