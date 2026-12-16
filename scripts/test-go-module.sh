#!/bin/sh
# Resolve LexSift from a local tag. Only wazero may need a normal download.
set -eu
cd "$(dirname "$0")/.."
tag=${1:?Expected a local vX.Y.Z tag}
test "$(git rev-parse "refs/tags/$tag^{commit}")" = "$(git rev-parse HEAD)"
module=github.com/vergil-lai/lexsift
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
go mod download github.com/tetratelabs/wazero
mkdir -p "$tmp/proxy/github.com" "$tmp/consumer"
ln -s "$(go env GOMODCACHE)/cache/download/github.com/tetratelabs" "$tmp/proxy/github.com/tetratelabs"

# Simulate submodule tags without changing the source checkout or publishing.
git clone --quiet --bare --shared . "$tmp/repo"
for file in src/bindings/go/lib/*/go.mod; do
  dir=${file%/*}
  version=$(awk -v mod="$module/$dir" '$1 == mod && $2 ~ /^v/ {print $2}' go.mod)
  test "$version" = "$tag" || { echo "Update $dir in go.mod to $tag" >&2; exit 1; }
  if ! git -C "$tmp/repo" show-ref --verify --quiet "refs/tags/$dir/$tag"; then
    git -C "$tmp/repo" tag "$dir/$tag" HEAD
  fi
  test "$(git -C "$tmp/repo" rev-parse "refs/tags/$dir/$tag^{commit}")" = "$(git rev-parse HEAD)"
done
export GIT_ALLOW_PROTOCOL=file GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0="url.file://$tmp/repo.insteadOf" GIT_CONFIG_VALUE_0="https://$module"
export GOMODCACHE="$tmp/modules" GOFLAGS=-modcacherw GOPROXY="file://$tmp/proxy,direct" GOSUMDB=off GOWORK=off
cd "$tmp/consumer"
go mod init example.org/consumer
go get "$module@$tag"
cat > main.go <<'GO'
package main

import "github.com/vergil-lai/lexsift"

func main() {
	m, err := lexsift.NewMatcher([]string{"微信"}, nil, nil)
	if err != nil {
		panic(err)
	}
	defer m.Close()
	if ok, err := m.Contains("微😊信"); err != nil || !ok {
		panic("expected a normalized keyword match")
	}
}
GO
go run .

# Build against a file proxy, starting with an empty cache for each mode.
export GOPROXY="file://$tmp/modules/cache/download,file://$tmp/proxy"
for mode in 0 1; do
  export CGO_ENABLED=$mode GOMODCACHE="$tmp/cache-$mode"
  go run -mod=mod .
  count=$(find "$GOMODCACHE" -name liblexsift.a | wc -l)
  test "$count" -eq "$mode" || { echo "Unexpected static library count: $count" >&2; exit 1; }
done
