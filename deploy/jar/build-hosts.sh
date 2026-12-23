#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../server"
for arch in x86_64 aarch64; do
  target="${arch}-unknown-linux-musl"
  key=${target//-/_}
  upper=$(printf '%s' "$key" | tr '[:lower:]' '[:upper:]')
  export "CC_$key=$arch-linux-musl-gcc" "AR_$key=$arch-linux-musl-ar"
  export "CARGO_TARGET_${upper}_LINKER=$arch-linux-musl-gcc"
  cargo build --locked --release -p jar-host --target "$target"
  mkdir -p "target/jar-hosts/$arch"
  cp "target/$target/release/jar-host" "target/jar-hosts/$arch/"
done
cp ../deploy/jar/{install-host.sh,jar-host.service} target/jar-hosts/
