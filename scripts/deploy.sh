#!/bin/sh
# Builds the site and publishes dist/ to the gh-pages branch.
set -e
cd "$(dirname "$0")/.."
npm run build
touch dist/.nojekyll
export GIT_INDEX_FILE="$(pwd)/.git/pages-index"
rm -f "$GIT_INDEX_FILE"
# Exact bytes: the service worker refuses files that differ from its hashes.
git -c core.autocrlf=false --work-tree=dist add -A -f .
tree=$(git write-tree)
rm -f "$GIT_INDEX_FILE"
unset GIT_INDEX_FILE
commit=$(git commit-tree "$tree" -p gh-pages -m "Deploy $(git rev-parse --short HEAD)")
git branch -f gh-pages "$commit"
git push origin gh-pages
