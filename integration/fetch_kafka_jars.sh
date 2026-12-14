#!/usr/bin/env bash
# Exact Spark 3.5.5 connector artifacts from the successful CI resolution.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
directory=$1
mkdir -p "$directory"
jars=()
while read -r sha path; do
  [[ "$sha" =~ ^[a-f0-9]{64}$ && "$path" =~ ^[A-Za-z0-9._/-]+\.jar$ && "$path" != /* && "$path" != *..* ]]
  file="$directory/${path##*/}"
  if ! printf '%s  %s\n' "$sha" "$file" | sha256sum --status -c 2>/dev/null; then
    curl --fail --silent --show-error --location --retry 3 --retry-max-time 140 \
      --connect-timeout 10 --max-time 60 --proto '=https' \
      "https://repo.maven.apache.org/maven2/$path" -o "$file.part"
    printf '%s  %s\n' "$sha" "$file.part" | sha256sum -c >&2
    mv "$file.part" "$file"
  fi
  jars+=("$file")
done < "$here/kafka-jars.lock"
[[ "${#jars[@]}" == 11 ]]
(IFS=,; printf '%s\n' "${jars[*]}")
