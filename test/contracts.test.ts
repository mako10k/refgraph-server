import { describe, expect, it } from 'vitest'

import {
  HTTP_OPERATION_ROUTES,
  LOWER_PACKAGE_BASELINES,
  MCP_TOOL_CONTRACTS,
  OAUTH_SCOPES,
  SERVER_CONTRACT_VERSION,
  type RequestContext,
} from '../src/index.js'

describe('server-mvp/v1 scaffold contract', () => {
  it('binds the accepted contract and exact lower-package baselines', () => {
    expect(SERVER_CONTRACT_VERSION).toBe('server-mvp/v1')
    expect(LOWER_PACKAGE_BASELINES).toEqual({
      core: '8373b5b3f182ef504862682e8a7f7c2f46d58a84',
      semantic: '149e453903401580941c3b7b2a460fc5fd095c1b',
      access: 'e57b45dfe629ccf2c32b7232dd616ece73576471',
    })
  })

  it('declares the accepted OAuth scopes and trusted context shape', () => {
    expect(OAUTH_SCOPES).toEqual([
      'llmthink.read',
      'llmthink.write',
      'llmthink.namespace.manage',
      'llmthink.project.manage',
    ])

    const context = {
      requestId: 'req_contract',
      principalId: 'principal_contract',
      authentication: {
        issuer: 'https://issuer.example',
        subject: 'subject',
        audiences: ['refgraph-server'],
        scopes: new Set(['llmthink.read'] as const),
        expiresAt: '2026-08-26T12:00:00Z',
      },
      receivedAt: '2026-08-26T11:00:00Z',
      deadline: '2026-08-26T11:00:01Z',
      client: { kind: 'http' },
    } satisfies RequestContext<string>

    expect(context.principalId).toBe('principal_contract')
    expect('token' in context.authentication).toBe(false)
  })

  it('keeps every MCP tool non-destructive and closed-world', () => {
    expect(Object.keys(MCP_TOOL_CONTRACTS)).toHaveLength(12)
    for (const contract of Object.values(MCP_TOOL_CONTRACTS)) {
      expect(contract.annotations.destructiveHint).toBe(false)
      expect(contract.annotations.openWorldHint).toBe(false)
      expect(contract.annotations.readOnlyHint).toBe(contract.effect === 'read')
    }
  })

  it('declares only the ten accepted private HTTP operations', () => {
    expect(HTTP_OPERATION_ROUTES).toHaveLength(10)
    expect(HTTP_OPERATION_ROUTES.every(([, route]) => route.startsWith('/v1/'))).toBe(true)
  })
})
