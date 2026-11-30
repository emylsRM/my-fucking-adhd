#!/usr/bin/env bash
# Configura il repository GitHub per compilare e firmare l'APK, poi avvia la build.
# Requisiti: gh (autenticato con `gh auth login`), keytool (JDK), openssl.
#
# Uso:
#   tools/setup-github.sh ubiquint/my-fucking-adhd [https://server] [google-services.json]
set -euo pipefail

REPO="${1:?Indica il repository, es. ubiquint/my-fucking-adhd}"
SERVER="${2:-}"
GSJ="${3:-}"
for c in gh keytool openssl; do command -v "$c" >/dev/null || { echo "Manca $c"; exit 1; }; done

KS="${MFA_KEYSTORE:-$HOME/.mfadhd/mfadhd-release.jks}"
mkdir -p "$(dirname "$KS")" && chmod 700 "$(dirname "$KS")"
if [ ! -f "$KS" ]; then
  PW="$(openssl rand -base64 32 | tr -dc 'A-Za-z0-9' | cut -c1-28)"
  keytool -genkeypair -keystore "$KS" -alias mfadhd -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$PW" -keypass "$PW" -dname "CN=My F*cking ADHD, C=IT" >/dev/null
  printf '%s' "$PW" > "$KS.password"
  chmod 600 "$KS" "$KS.password"
  echo "Chiave di firma creata: $KS (password in $KS.password)."
  echo ">>> Salva entrambi nel password manager: senza, l'app non si potrà più aggiornare."
fi
PW="$(cat "$KS.password")"

base64 < "$KS" | tr -d '\n' | gh secret set MFA_KEYSTORE_BASE64 -R "$REPO"
printf '%s' "$PW" | gh secret set MFA_KEYSTORE_PASSWORD -R "$REPO"
printf '%s' "$PW" | gh secret set MFA_KEY_PASSWORD -R "$REPO"
printf 'mfadhd' | gh secret set MFA_KEY_ALIAS -R "$REPO"
echo "Segreti di firma impostati."

if [ -n "$SERVER" ]; then gh variable set MFA_SERVER_URL -R "$REPO" --body "$SERVER"; echo "MFA_SERVER_URL = $SERVER"; fi
if [ -n "$GSJ" ]; then base64 < "$GSJ" | tr -d '\n' | gh secret set GOOGLE_SERVICES_JSON -R "$REPO"; echo "google-services.json caricato."; fi

echo
echo "SHA-1 da registrare su Firebase e sul client OAuth Android:"
keytool -list -v -keystore "$KS" -storepass "$PW" 2>/dev/null | grep -E 'SHA1:' | sed 's/^[[:space:]]*//'
echo
gh workflow run android.yml -R "$REPO" && echo "Build avviata: gh run watch -R $REPO" || echo "Avvia la build da Actions → APK Android → Run workflow"
