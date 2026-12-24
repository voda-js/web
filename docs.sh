#!/usr/bin/env bash
#
#  (c) 2026 voda.dev, Sofia (BG)
#  All rights reserved.
#
#  replaces docs/ with the documentation of a voda package, inside the header
#  and footer of 404.html, the page with absolute links
#  usage: docs.sh <docs folder of the package>
#
set -euo pipefail

source=$(cd "$1" && pwd)
[[ -f "$source/index.html" ]] || { echo "no documentation in $source" >&2; exit 1; }
cd "$(dirname "${BASH_SOURCE[0]}")"
parts=$(mktemp -d)
trap 'rm -rf "$parts"' EXIT

sed -n '/<link rel="icon"/,/<\/script>/p' 404.html > "$parts/head"
sed -n '/<a class="skip"/,/<\/header>/p' 404.html |
    sed 's|href="/docs/"|& aria-current="true"|' > "$parts/top"
sed -n '/<footer class="foot">/,/<script src="\/assets\/site.js"/p' 404.html > "$parts/foot"

rm -rf docs
cp -r "$source" docs
#  the site has its own style and highlighter; the licenses stay in the archives
rm -rf docs/licenses docs/native docs/style.css docs/prism.js

find docs -name '*.html' -exec sed -i \
    -e "/^<link rel=\"stylesheet\"/{r $parts/head" -e 'd}' \
    -e "/^<body>\$/r $parts/top" \
    -e 's/^<main>$/<main id="main" class="api wrap">/' \
    -e 's/^<main class="viewer">$/<main id="main" class="api wrap viewer">/' \
    -e '/^<script src="[./]*prism\.js">/d' \
    -e "/^<\/main>\$/r $parts/foot" {} +

#  a page whose markup changed would miss a part of the site
for part in '/assets/site.css' 'aria-current="true"' '<main id="main" class="api' 'class="foot"'; do
    missing=$(grep -rL --include='*.html' -- "$part" docs || true)
    [[ -z "$missing" ]] || { printf 'no %s in:\n%s\n' "$part" "$missing" >&2; exit 1; }
done
