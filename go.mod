module github.com/vergil-lai/lexsift

go 1.21

require (
	github.com/tetratelabs/wazero v1.8.2
	github.com/vergil-lai/lexsift/src/bindings/go/lib/aarch64-apple-darwin v0.3.0
	github.com/vergil-lai/lexsift/src/bindings/go/lib/aarch64-unknown-linux-gnu v0.3.0
	github.com/vergil-lai/lexsift/src/bindings/go/lib/aarch64-unknown-linux-musl v0.3.0
	github.com/vergil-lai/lexsift/src/bindings/go/lib/x86_64-apple-darwin v0.3.0
	github.com/vergil-lai/lexsift/src/bindings/go/lib/x86_64-unknown-linux-gnu v0.3.0
	github.com/vergil-lai/lexsift/src/bindings/go/lib/x86_64-unknown-linux-musl v0.3.0
)

// Local builds use archives from this checkout. Consumers resolve the tagged modules.
replace (
	github.com/vergil-lai/lexsift/src/bindings/go/lib/aarch64-apple-darwin => ./src/bindings/go/lib/aarch64-apple-darwin
	github.com/vergil-lai/lexsift/src/bindings/go/lib/aarch64-unknown-linux-gnu => ./src/bindings/go/lib/aarch64-unknown-linux-gnu
	github.com/vergil-lai/lexsift/src/bindings/go/lib/aarch64-unknown-linux-musl => ./src/bindings/go/lib/aarch64-unknown-linux-musl
	github.com/vergil-lai/lexsift/src/bindings/go/lib/x86_64-apple-darwin => ./src/bindings/go/lib/x86_64-apple-darwin
	github.com/vergil-lai/lexsift/src/bindings/go/lib/x86_64-unknown-linux-gnu => ./src/bindings/go/lib/x86_64-unknown-linux-gnu
	github.com/vergil-lai/lexsift/src/bindings/go/lib/x86_64-unknown-linux-musl => ./src/bindings/go/lib/x86_64-unknown-linux-musl
)
