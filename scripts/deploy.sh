#!/usr/bin/env bash
# Deploy the pushed branch to the followthrough Sprite.
# Run from a machine with the Sprites CLI signed in. A checkpoint is taken first,
# so a bad deploy or migration can be rolled back with: sprite restore <version>
set -euo pipefail

BRANCH="${1:-$(git rev-parse --abbrev-ref HEAD)}"
REPO="https://github.com/Datwebguy/followthrough-.git"
DIR="/home/sprite/followthrough"

echo "Checkpoint before deploy"
sprite checkpoint create

echo "Updating code on the Sprite ($BRANCH)"
sprite exec --no-stdin -- bash -c "
  set -e
  if [ -d $DIR/.git ]; then
    cd $DIR && git fetch origin $BRANCH && git checkout -q $BRANCH && git reset -q --hard origin/$BRANCH
  else
    git clone -q --branch $BRANCH $REPO $DIR && cd $DIR
  fi
  npm ci --omit=dev --no-audit --no-fund
"

echo "Starting the web service"
sprite exec --no-stdin -- bash -c "
  if sprite-env services get web >/dev/null 2>&1; then
    sprite-env services restart web
  else
    sprite-env services create web --cmd node --args server.js --dir $DIR --http-port 8080
  fi
"
