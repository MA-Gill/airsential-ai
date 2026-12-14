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
    # Fetch only locked artifacts. Both repositories publish Maven Central.
    ok=0
    for mirror in https://repo.maven.apache.org/maven2 https://maven-central.storage-download.googleapis.com/maven2; do
      if curl --fail --silent --show-error --location --retry 1 --retry-max-time 20 \
          --connect-timeout 8 --max-time 45 --proto '=https' \
          "$mirror/$path" -o "$file.part" &&
          printf '%s  %s\n' "$sha" "$file.part" | sha256sum -c >&2; then
        mv "$file.part" "$file"
        ok=1
        break
      fi
      echo "Unavailable or digest mismatch for $mirror/$path" >&2
    done
    [[ "$ok" == 1 ]] || { echo "No verified artifact for $path" >&2; exit 1; }
  fi
  jars+=("$file")
done < "$here/kafka-jars.lock"
[[ "${#jars[@]}" == 11 ]]
(IFS=,; printf '%s\n' "${jars[*]}")
