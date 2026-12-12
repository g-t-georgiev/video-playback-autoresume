#!/usr/bin/env bash
# Publishes the GitHub Releases in a plan from tooling/release/release.ts (`apply`
# or `prerelease`), each tagged at <commit>, with its notes and built assets.
#
#   .github/scripts/publish-releases.sh <plan.json> <commit>
#
# Needs GH_TOKEN with contents: write, jq, and the builds the plan's assets name.
set -euo pipefail

plan=$1
commit=$2
assets_root=$(mktemp -d)

jq -c '.[]' "$plan" | while read -r entry; do
  tag=$(jq -r .tag <<<"$entry")
  dir="$assets_root/$tag"
  mkdir -p "$dir"
  jq -r '.assets[] | "\(.path)\t\(.name)"' <<<"$entry" | while IFS=$'\t' read -r path name; do
    cp "$path" "$dir/$name"
  done

  flags=()
  if [[ $(jq -r .prerelease <<<"$entry") == true ]]; then flags+=(--prerelease); fi
  if [[ $(jq -r .latest <<<"$entry") == true ]]; then flags+=(--latest); else flags+=(--latest=false); fi

  echo "Publishing $tag at ${commit:0:7}"
  gh release create "$tag" "$dir"/* </dev/null \
    --target "$commit" \
    --title "$(jq -r .title <<<"$entry")" \
    --notes-file "$(jq -r .notes <<<"$entry")" \
    "${flags[@]}"
done
