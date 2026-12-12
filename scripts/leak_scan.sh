#!/usr/bin/env bash
# Usage: scripts/leak_scan.sh   Greps text files (not .git/.venv/binaries) for secrets, local paths, personal names, emails.
# Prints file:line and the matched text only (never whole lines of minified bundles). Exit 1 on any finding.
cd "$(dirname "$0")/.."
SELF=scripts/leak_scan.sh
FILES=$(find . \( -path ./.git -o -path ./.venv -o -name __pycache__ -o -name '*.egg-info' \) -prune -o -type f -print | grep -vE '\.(duckdb|png|ico|mp4)$|^\./model/helios-data/state/|^\./'"$SELF"'$|^\./LICENSE$')
# pattern|label
PATTERNS='sk-[A-Za-z0-9]{20,}|API key shape sk-
Bearer [A-Za-z0-9._-]{12,}|Bearer token
[A-Fa-f0-9]{40,}|long hex (40+)
[A-Za-z0-9+/=]{48,}|long base64-like (48+)
/Users/|absolute user path
zhongqishuai|personal name
[Ff]erdinand|personal name
[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}|email address
MISTRAL_API_KEY *= *[^ ")$]+|key assignment'
fail=0
while IFS='|' read -r pat label; do
  hits=$(printf '%s\n' $FILES | xargs grep -HnoE -- "$pat" 2>/dev/null | cut -c1-160)
  case "$label" in long*) hits=$(printf '%s\n' "$hits" | grep -v '^\./model/helios-data/models/' || true);; esac  # sha256 content hashes of the published model
  [ -n "$hits" ] && { echo "== $label"; echo "$hits"; fail=1; }
done <<< "$PATTERNS"
[ $fail = 0 ] && echo "leak scan: clean ($(printf '%s\n' $FILES | wc -l | tr -d ' ') files)"
exit $fail
