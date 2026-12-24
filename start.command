#!/bin/bash
cd "$(dirname "$0")" || exit 1
export DATA_DIR="$HOME/Library/Application Support/AccountBook/data"
node server.js
