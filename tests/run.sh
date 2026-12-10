#!/bin/bash
# usage: ./run.sh script.py
cd "$(dirname "$0")"
node server.mjs > server.log 2>&1 &
SP=$!
sleep 0.8
timeout 280 python3 "$@"
RC=$?
kill $SP 2>/dev/null
exit $RC
