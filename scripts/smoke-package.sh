#!/usr/bin/env bash
set -euo pipefail

package_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
temporary_root=$(mktemp -d "${TMPDIR:-/tmp}/refgraph-server-package-smoke.XXXXXX")
consumer_root="$temporary_root/consumer"
trap 'rm -rf -- "$temporary_root"' EXIT

mkdir "$consumer_root"
package_name=$(npm pack --silent --pack-destination "$temporary_root" --prefix "$package_root")
npm install \
  --prefix "$consumer_root" \
  --no-audit \
  --no-fund \
  "$temporary_root/$package_name"

cd "$consumer_root"
node --input-type=module <<'EOF'
import {
  FixedBudgetPolicy,
  HTTP_OPERATION_ROUTES,
  LOWER_PACKAGE_BASELINES,
  MCP_TOOL_CONTRACTS,
  OAUTH_SCOPES,
  REQUEST_BUDGET_FIELDS,
  SERVER_CONTRACT_VERSION,
  SERVER_OPERATION_POLICIES,
  ServerAuthorizationService,
  StaticRolePermissionPolicy,
} from '@mako10k/refgraph-server'

if (SERVER_CONTRACT_VERSION !== 'server-mvp/v1') {
  throw new Error('server contract version is invalid')
}
if (Object.keys(LOWER_PACKAGE_BASELINES).length !== 3) {
  throw new Error('lower package baseline declaration is incomplete')
}
if (OAUTH_SCOPES.length !== 4) throw new Error('OAuth scope declaration is incomplete')
if (HTTP_OPERATION_ROUTES.length !== 10) throw new Error('HTTP route declaration is incomplete')
if (Object.keys(MCP_TOOL_CONTRACTS).length !== 12) {
  throw new Error('MCP tool declaration is incomplete')
}
if (Object.keys(SERVER_OPERATION_POLICIES).length !== 12) {
  throw new Error('server authorization policy declaration is incomplete')
}
if (
  !Object.isFrozen(SERVER_OPERATION_POLICIES) ||
  !Object.values(SERVER_OPERATION_POLICIES).every(
    (policy) => Object.isFrozen(policy) && Object.isFrozen(policy.namespacePermissions),
  ) ||
  !Object.isFrozen(REQUEST_BUDGET_FIELDS)
) {
  throw new Error('server authorization enforcement metadata is mutable')
}
let mutationRejected = false
try {
  SERVER_OPERATION_POLICIES.thought_fetch.requiresNamespace = false
} catch {
  mutationRejected = true
}
if (!mutationRejected || !SERVER_OPERATION_POLICIES.thought_fetch.requiresNamespace) {
  throw new Error('server authorization policy accepted consumer mutation')
}
for (const exportedConstructor of [
  FixedBudgetPolicy,
  ServerAuthorizationService,
  StaticRolePermissionPolicy,
]) {
  if (typeof exportedConstructor !== 'function') {
    throw new Error('server authorization composition export is unavailable')
  }
}
EOF

installed_root="$consumer_root/node_modules/@mako10k/refgraph-server"
test -f "$installed_root/dist/index.js"
test -f "$installed_root/dist/index.d.ts"
unexpected=$(find "$installed_root" -type f \
  ! -path "$installed_root/LICENSE-MIT" \
  ! -path "$installed_root/README.md" \
  ! -path "$installed_root/package.json" \
  ! -path "$installed_root/dist/*" -print)
if [[ -n "$unexpected" ]]; then
  printf 'unexpected installed package files:\n%s\n' "$unexpected" >&2
  exit 1
fi

printf 'Package smoke passed for %s\n' "$package_name"
