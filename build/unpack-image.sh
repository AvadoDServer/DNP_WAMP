#!/bin/sh
# Unpacks the layers of a `docker save` file into a folder, as Docker stacks
# them: in order, and with the files a layer deletes (.wh. entries) removed.
# Usage: unpack-image.sh <image.tar.xz> <folder>
set -eu
mkdir -p /tmp/image "$2"
tar -xJf "$1" -C /tmp/image
for layer in $(tr ',' '\n' </tmp/image/manifest.json | sed -n 's/.*"\([0-9a-f]*\/layer\.tar\)".*/\1/p'); do
    tar -tf "/tmp/image/$layer" | sed -n 's/^\(.*\/\)\{0,1\}\.wh\.\(.*\)$/\1 \2/p' | while IFS=' ' read -r dir name; do
        if [ "$name" = .wh..opq ]; then
            # the layer replaces everything that was in this folder
            find "$2/$dir" -mindepth 1 -maxdepth 1 -exec rm -rf {} + 2>/dev/null || true
        else
            rm -rf "${2:?}/$dir$name"
        fi
    done
    tar -xf "/tmp/image/$layer" -C "$2"
    find "$2" -name '.wh.*' -exec rm -rf {} +
done
rm -rf /tmp/image
