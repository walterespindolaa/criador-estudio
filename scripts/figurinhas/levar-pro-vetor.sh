#!/bin/sh
# Copia o núcleo das figurinhas (fonte da verdade: Cria) pro Vetor.
# Walter, 26/12/2026: o módulo de figurinhas é o mesmo nos dois sistemas.
# Uso: sh scripts/figurinhas/levar-pro-vetor.sh [pasta do vetor]
set -e
CRIA=$(cd "$(dirname "$0")/../.." && pwd)
VETOR=${1:-$HOME/Code/vetor}
DEST="$VETOR/src/lib/figurinhas-nucleo"
mkdir -p "$DEST" "$VETOR/public/fonts/figurinhas"
for f in "$CRIA"/src/modules/figurinhas/nucleo/*.ts; do
  case "$f" in *.test.ts) continue;; esac
  { echo "/* CÓPIA: a fonte da verdade fica no Cria (src/modules/figurinhas/nucleo). Não edite aqui: edite lá e rode scripts/figurinhas/levar-pro-vetor.sh. */"; cat "$f"; } > "$DEST/$(basename "$f")"
done
for w in sora-500 sora-700 dmserif-400 dmserif-italic fraunces-800 bricolage-800 nunito-600 nunito-700 nunito-800 assin-great-vibes assin-allura assin-delafield assin-la-doulaise assin-muellerhoff; do
  cp "$CRIA/public/fonts/$w.woff" "$VETOR/public/fonts/figurinhas/"
done
echo "núcleo copiado para $DEST"
