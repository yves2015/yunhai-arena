#!/bin/sh
# Hvigor rejects Chinese characters in project paths. Stage only the sources
# it needs under an ASCII path and leave the original tree untouched.
set -eu
cd "$(dirname "$0")"
project=$PWD

if [ ! -f entry/src/main/resources/rawfile/game/index.html ]; then
  echo '缺少游戏入口 entry/src/main/resources/rawfile/game/index.html' >&2
  exit 1
fi

ide=${DEVECO_STUDIO_HOME:-/Applications/DevEco-Studio.app/Contents}
if [ -x "$ide/tools/hvigor/bin/hvigorw" ]; then
  export DEVECO_SDK_HOME="$ide/sdk"
  export JAVA_HOME="$ide/jbr/Contents/Home"
  export NODE_HOME="$ide/tools/node"
  export PATH="$NODE_HOME/bin:$JAVA_HOME/bin:$ide/tools/ohpm/bin:$ide/tools/hvigor/bin:$PATH"
fi
for tool in ohpm hvigorw unzip; do
  if ! command -v "$tool" >/dev/null; then
    echo "找不到 $tool，请检查 DevEco Studio 安装目录和 PATH。" >&2
    exit 1
  fi
done

stage=$(mktemp -d /tmp/yunhai-build.XXXXXXXX)
trap 'cd "$project" && rm -r "$stage"' EXIT
trap 'exit 1' INT HUP TERM
mkdir -p "$stage/entry"
cp -R AppScope hvigor hvigorfile.ts build-profile.json5 oh-package.json5 "$stage/"
cp -R entry/src entry/hvigorfile.ts entry/build-profile.json5 entry/oh-package.json5 "$stage/entry/"
cd "$stage"
find entry/src AppScope -name '.DS_Store' -delete
find entry/src/main/resources/rawfile/game -depth -type d -empty -delete
ohpm install
hvigorw --mode module -p product=default -p module=entry@default -p buildMode=debug assembleHap --no-daemon

out=entry/build/default/outputs/default
kind=unsigned
if [ -f "$out/entry-default-signed.hap" ]; then kind=signed; fi
hap="$out/entry-default-$kind.hap"
# Compare every shipped game asset against the source, including WebP and scripts.
unzip -q "$hap" 'resources/rawfile/game/*' -d check
diff -qr entry/src/main/resources/rawfile/game check/resources/rawfile/game
mkdir -p "$project/dist"
target="$project/dist/云海争鸣-$kind.hap"
cp "$hap" "$target"
echo "已核对离线资源并生成 $target"
