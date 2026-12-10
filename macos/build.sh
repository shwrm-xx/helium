#!/usr/bin/env bash
# Construit build/Helium.app puis build/Helium-<version>.dmg (Apple Silicon).
#
#   SIGN_ID="Developer ID Application: …"   certificat de signature (sinon signature ad hoc)
#   NOTARY_PROFILE=helium                   profil `xcrun notarytool store-credentials`
#                                           (sinon pas de notarisation)
#
# Embarque : node, gs, ffmpeg (Homebrew) et leurs bibliothèques, le serveur, dist/ et les
# dépendances npm de production.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/build"
# Assemblage hors de ~/Documents : la synchro iCloud y réappose des attributs étendus que
# codesign refuse. Seul le DMG revient dans build/.
STAGE="${TMPDIR:-/tmp}/helium-build"
APP="$STAGE/Helium.app"
VERSION="$(node -p "require('$ROOT/package.json').version")"
SIGN_ID="${SIGN_ID:--}"
NOTARY_PROFILE="${NOTARY_PROFILE:-}"

for bin in node gs ffmpeg dylibbundler; do
  command -v "$bin" >/dev/null || { echo "Manque : $bin (brew install $bin)" >&2; exit 1; }
done

echo "▸ Build du front"
(cd "$ROOT" && npm run build >/dev/null)

echo "▸ Structure de l'app"
rm -rf "$STAGE" "$OUT"/Helium-*.dmg
mkdir -p "$OUT"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Frameworks" "$APP/Contents/Resources/app"
sed "s/__VERSION__/$VERSION/g" "$ROOT/macos/Info.plist" > "$APP/Contents/Info.plist"

echo "▸ Coque Swift"
swiftc -O -target arm64-apple-macos13.0 "$ROOT/macos/Helium.swift" -o "$APP/Contents/MacOS/Helium"

echo "▸ Binaires embarqués et leurs bibliothèques"
for bin in node gs ffmpeg; do
  cp "$(realpath "$(command -v "$bin")")" "$APP/Contents/MacOS/$bin"
  chmod u+w "$APP/Contents/MacOS/$bin"
done
dylibbundler -of -b -cd \
  -x "$APP/Contents/MacOS/node" -x "$APP/Contents/MacOS/gs" -x "$APP/Contents/MacOS/ffmpeg" \
  -s "$(dirname "$(realpath "$(command -v node)")")/../lib" -s "$(brew --prefix)/lib" \
  -d "$APP/Contents/Frameworks" -p @executable_path/../Frameworks/ >/dev/null </dev/null
# dylibbundler ajoute parfois le même LC_RPATH deux fois, ce que dyld refuse au lancement.
while IFS= read -r -d '' f; do
  file -b "$f" | grep -q 'Mach-O' || continue
  otool -l "$f" | awk '/LC_RPATH/{getline; getline; print $2}' | sort | uniq -d | while read -r rp; do
    install_name_tool -delete_rpath "$rp" "$f" 2>/dev/null
  done
done < <(find "$APP/Contents/MacOS" "$APP/Contents/Frameworks" -type f -print0)
cp -R "$(brew --prefix ghostscript)/share/ghostscript" "$APP/Contents/Resources/ghostscript"

echo "▸ Serveur et dépendances npm de production"
cp -R "$ROOT/server" "$ROOT/shared" "$ROOT/dist" "$ROOT/package.json" "$ROOT/package-lock.json" \
  "$APP/Contents/Resources/app/"
(cd "$APP/Contents/Resources/app" && npm ci --omit=dev --no-audit --no-fund >/dev/null)

echo "▸ Signature ($SIGN_ID)"
xattr -cr "$APP"   # codesign refuse les attributs étendus (Finder, quarantaine)
SIGN_OPTS=(--force --sign "$SIGN_ID")
# Runtime durci (exigé par la notarisation) seulement avec un vrai certificat : en ad hoc, sans
# Team ID, la validation des bibliothèques refuserait de charger les dylibs embarquées.
[ "$SIGN_ID" != "-" ] && SIGN_OPTS+=(--options runtime --timestamp)
# De l'intérieur vers l'extérieur : bibliothèques et modules natifs, puis exécutables, puis l'app.
while IFS= read -r -d '' f; do
  case "$f" in "$APP/Contents/MacOS/"*) continue ;; esac
  if file -b "$f" | grep -q 'Mach-O'; then codesign "${SIGN_OPTS[@]}" "$f"; fi
done < <(find "$APP/Contents" -type f -print0)
codesign "${SIGN_OPTS[@]}" --entitlements "$ROOT/macos/node.entitlements" "$APP/Contents/MacOS/node"
codesign "${SIGN_OPTS[@]}" "$APP/Contents/MacOS/gs" "$APP/Contents/MacOS/ffmpeg"
codesign "${SIGN_OPTS[@]}" "$APP"
codesign --verify --deep --strict "$APP"

echo "▸ DMG"
DMG="$OUT/Helium-$VERSION.dmg"
mkdir -p "$STAGE/dmg"
ditto "$APP" "$STAGE/dmg/Helium.app"
ln -s /Applications "$STAGE/dmg/Applications"
hdiutil create -volname Helium -srcfolder "$STAGE/dmg" -format UDZO -ov "$DMG" >/dev/null
[ "$SIGN_ID" != "-" ] && codesign --force --timestamp --sign "$SIGN_ID" "$DMG"

if [ -n "$NOTARY_PROFILE" ]; then
  echo "▸ Notarisation"
  xcrun notarytool submit "$DMG" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$DMG"
fi

echo "✓ App : $APP"
echo "✓ $DMG ($(du -h "$DMG" | cut -f1))"
