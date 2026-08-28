import { describe, expect, it } from 'vitest'

import {
  FixedBudgetPolicy,
  REQUEST_BUDGET_FIELDS,
  SERVER_OPERATION_POLICIES,
  ServerAuthError,
  ServerAuthorizationService,
  StaticRolePermissionPolicy,
  toExternalError,
  type AuditJournal,
  type AuthorizationRequest,
  type BudgetPolicy,
  type BudgetSelection,
  type HiddenNamespaceReason,
  type IdentityVerificationRequest,
  type IdentityVerificationResult,
  type IdentityVerifier,
  type MutationAuthorizationRequest,
  type NamespaceAuthorization,
  type NamespaceAuthorizationDecision,
  type NamespacePermission,
  type OAuthScope,
  type OperationalAlert,
  type OperationalAlertSink,
  type PrincipalDirectory,
  type ProjectMembership,
  type ProjectMembershipReader,
  type ProtectedAuditRecord,
  type RequestBudget,
  type RolePermissionPolicy,
  type ServerAuthClock,
  type ServerAuthIdGenerator,
  type ServerAuthorizationConfig,
  type ServerAuthorizationDependencies,
  type VerifiedAuthentication,
} from '../src/index.js'

type PrincipalId = `principal_${string}`
type Role = 'viewer' | 'editor' | 'owner'

const NOW = '2026-08-28T08:22:18.000Z'
const SECRET_TOKEN = 'secret-bearer-token'

const maximumBudget = {
  maxNamespaces: 4,
  maxThoughts: 100,
  maxContentBytes: 100_000,
  maxExecutionMs: 2_000,
  maxResults: 25,
  maxSearchCandidates: 200,
  maxOnDemandEmbeddings: 3,
} as const satisfies RequestBudget

class FakeClock implements ServerAuthClock {
  monotonic = 100

  now(): string {
    return NOW
  }

  monotonicMs(): number {
    return this.monotonic++
  }
}

class FakeIds implements ServerAuthIdGenerator {
  requestSequence = 0
  operationSequence = 0

  createRequestId(): string {
    this.requestSequence += 1
    return `req_generated_${this.requestSequence}`
  }

  createOperationId(): string {
    this.operationSequence += 1
    return `op_generated_${this.operationSequence}`
  }
}

class FakeIdentityVerifier implements IdentityVerifier {
  readonly calls: IdentityVerificationRequest[] = []
  mode: 'verified' | 'rejected' | 'unavailable' | 'throw' = 'verified'
  resultOverride?: unknown
  authentication: VerifiedAuthentication = {
    issuer: 'https://issuer.example',
    subject: 'subject-1',
    audiences: ['refgraph-server'],
    scopes: new Set<OAuthScope>([
      'llmthink.read',
      'llmthink.write',
      'llmthink.namespace.manage',
      'llmthink.project.manage',
    ]),
    expiresAt: '2026-08-28T09:22:18.000Z',
  }

  verify(request: IdentityVerificationRequest): Promise<IdentityVerificationResult> {
    this.calls.push(request)
    if (this.resultOverride !== undefined) {
      return Promise.resolve(this.resultOverride as IdentityVerificationResult)
    }
    if (this.mode === 'throw') return Promise.reject(new Error('identity provider unavailable'))
    if (this.mode === 'unavailable') return Promise.resolve({ state: 'unavailable' })
    if (this.mode === 'rejected') {
      return Promise.resolve({ state: 'rejected', reason: 'signature' })
    }
    return Promise.resolve({ state: 'verified', authentication: this.authentication })
  }
}

class FakePrincipalDirectory implements PrincipalDirectory<PrincipalId> {
  readonly calls: Array<{ readonly issuer: string; readonly subject: string }> = []
  result: PrincipalId | null = 'principal_1'

  resolve(issuer: string, subject: string): Promise<PrincipalId | null> {
    this.calls.push({ issuer, subject })
    return Promise.resolve(this.result)
  }
}

class FakeMembershipReader implements ProjectMembershipReader<PrincipalId, Role> {
  readonly calls: Array<{
    readonly projectId: string
    readonly principalId: PrincipalId
    readonly at: string
  }> = []
  result: ProjectMembership<PrincipalId, Role> = {
    state: 'active',
    projectId: 'project-1',
    principalId: 'principal_1',
    role: 'editor',
    revision: 'membership-revision-1',
  }

  readCurrent(input: {
    readonly projectId: string
    readonly principalId: PrincipalId
    readonly at: string
  }): Promise<ProjectMembership<PrincipalId, Role>> {
    this.calls.push(input)
    return Promise.resolve(this.result)
  }
}

class FakeNamespaceAuthorization implements NamespaceAuthorization<PrincipalId> {
  readonly calls: Array<{
    readonly principalId: PrincipalId
    readonly projectId: string
    readonly namespaceId: string
    readonly permissions: ReadonlySet<NamespacePermission>
    readonly at: string
  }> = []
  result: NamespaceAuthorizationDecision = {
    state: 'allowed',
    revision: 'namespace-revision-1',
    ancestorRevisions: ['ancestor-revision-1'],
  }

  authorizeCurrent(input: {
    readonly principalId: PrincipalId
    readonly projectId: string
    readonly namespaceId: string
    readonly permissions: ReadonlySet<NamespacePermission>
    readonly at: string
  }): Promise<NamespaceAuthorizationDecision> {
    this.calls.push(input)
    return Promise.resolve(this.result)
  }
}

class FakeAuditJournal implements AuditJournal<PrincipalId> {
  readonly records: ProtectedAuditRecord<PrincipalId>[] = []
  fail = false

  admit(record: ProtectedAuditRecord<PrincipalId>): Promise<void> {
    if (this.fail) return Promise.reject(new Error('audit unavailable'))
    this.records.push(record)
    return Promise.resolve()
  }
}

class FakeAlerts implements OperationalAlertSink {
  readonly alerts: OperationalAlert[] = []

  raise(alert: OperationalAlert): Promise<void> {
    this.alerts.push(alert)
    return Promise.resolve()
  }
}

interface Fixture {
  readonly service: ServerAuthorizationService<PrincipalId, Role>
  readonly verifier: FakeIdentityVerifier
  readonly principals: FakePrincipalDirectory
  readonly memberships: FakeMembershipReader
  readonly namespaces: FakeNamespaceAuthorization
  readonly audit: FakeAuditJournal
  readonly alerts: FakeAlerts
  readonly rolePolicy: RolePermissionPolicy<Role>
  readonly config: ServerAuthorizationConfig
  readonly dependencies: ServerAuthorizationDependencies<PrincipalId, Role>
}

function fixture(
  budgets: BudgetPolicy<PrincipalId> = new FixedBudgetPolicy<PrincipalId>(
    'budget-v1',
    maximumBudget,
  ),
): Fixture {
  const verifier = new FakeIdentityVerifier()
  const principals = new FakePrincipalDirectory()
  const memberships = new FakeMembershipReader()
  const namespaces = new FakeNamespaceAuthorization()
  const audit = new FakeAuditJournal()
  const alerts = new FakeAlerts()
  const rolePolicy = new StaticRolePermissionPolicy<Role>(
    new Map([
      ['viewer', new Set<NamespacePermission>(['read'])],
      ['editor', new Set<NamespacePermission>(['read', 'write', 'query', 'manage_namespace'])],
      [
        'owner',
        new Set<NamespacePermission>([
          'read',
          'write',
          'query',
          'manage_namespace',
          'manage_members',
        ]),
      ],
    ]),
  )
  const config: ServerAuthorizationConfig = {
    expectedIssuer: 'https://issuer.example',
    expectedAudience: 'refgraph-server',
    expectedResource: 'https://refgraph.example',
    serviceIdentity: 'refgraph-server-test',
    maxBearerTokenBytes: 8_192,
    requestTimeoutMs: 2_000,
  }
  const dependencies: ServerAuthorizationDependencies<PrincipalId, Role> = {
    identityVerifier: verifier,
    principalDirectory: principals,
    memberships,
    rolePolicy,
    namespaces,
    budgets,
    auditJournal: audit,
    alerts,
    clock: new FakeClock(),
    ids: new FakeIds(),
  }
  const service = new ServerAuthorizationService<PrincipalId, Role>(config, dependencies)
  return {
    service,
    verifier,
    principals,
    memberships,
    namespaces,
    audit,
    alerts,
    rolePolicy,
    config,
    dependencies,
  }
}

function readRequest(operation: 'thought_fetch' | 'thought_query' = 'thought_fetch') {
  return {
    bearerToken: SECRET_TOKEN,
    operation,
    projectId: 'project-1',
    namespaceId: 'namespace-1',
    requestId: 'req_fixed',
    client: { kind: 'http' },
  } as const satisfies AuthorizationRequest
}

function mutationRequest(): MutationAuthorizationRequest {
  return {
    bearerToken: SECRET_TOKEN,
    operation: 'thought_put',
    projectId: 'project-1',
    namespaceId: 'namespace-1',
    requestId: 'req_fixed',
    client: { kind: 'mcp', name: 'test-client' },
    canonicalRequestDigest: digest('a'),
    idempotencyKeyDigest: digest('b'),
  }
}

function digest(character: string): string {
  return `sha256:${character.repeat(64)}`
}

async function externalEnvelope(action: Promise<unknown>) {
  try {
    await action
  } catch (error) {
    return toExternalError(error, 'req_fallback')
  }
  throw new Error('expected authorization failure')
}

describe('server authorization composition', () => {
  it('requires both query and read before indexed-search results can be materialized', () => {
    expect(SERVER_OPERATION_POLICIES.thought_search.namespacePermissions).toEqual(['query', 'read'])
  })

  it('deep-freezes every public value that is also used for authorization enforcement', () => {
    expect(Object.isFrozen(SERVER_OPERATION_POLICIES)).toBe(true)
    for (const policy of Object.values(SERVER_OPERATION_POLICIES)) {
      expect(Object.isFrozen(policy)).toBe(true)
      expect(Object.isFrozen(policy.namespacePermissions)).toBe(true)
    }
    expect(Object.isFrozen(REQUEST_BUDGET_FIELDS)).toBe(true)

    const fetchPolicy = SERVER_OPERATION_POLICIES.thought_fetch as unknown as {
      requiresNamespace: boolean
      namespacePermissions: string[]
    }
    const budgetFields = REQUEST_BUDGET_FIELDS as unknown as string[]
    expect(() => {
      fetchPolicy.requiresNamespace = false
    }).toThrow(TypeError)
    expect(() => {
      fetchPolicy.namespacePermissions.length = 0
    }).toThrow(TypeError)
    expect(() => {
      budgetFields.length = 0
    }).toThrow(TypeError)

    expect(SERVER_OPERATION_POLICIES.thought_fetch.requiresNamespace).toBe(true)
    expect(SERVER_OPERATION_POLICIES.thought_fetch.namespacePermissions).toEqual(['read'])
    expect(REQUEST_BUDGET_FIELDS).toHaveLength(7)
  })

  it('does not expose mutable backing sets from the static role policy', () => {
    const policy = new StaticRolePermissionPolicy<Role>(
      new Map([['viewer', new Set<NamespacePermission>(['read'])]]),
    )
    const returned = policy.permissionsFor('viewer') as Set<NamespacePermission>

    returned.add('write')

    expect(policy.permissionsFor('viewer')).toEqual(new Set(['read']))
  })

  it('snapshots config and dependency references at construction', async () => {
    const f = fixture()
    const replacementMemberships = new FakeMembershipReader()
    replacementMemberships.result = { state: 'hidden', reason: 'revoked' }
    const mutableConfig = f.config as { expectedIssuer: string }
    const mutableDependencies = f.dependencies as {
      memberships: ProjectMembershipReader<PrincipalId, Role>
    }

    mutableConfig.expectedIssuer = 'https://attacker.example'
    mutableDependencies.memberships = replacementMemberships

    await expect(f.service.authorizePrivateRead(readRequest())).resolves.toMatchObject({
      context: { principalId: 'principal_1' },
    })
    expect(f.verifier.calls[0]?.expectedIssuer).toBe('https://issuer.example')
    expect(f.memberships.calls).toHaveLength(1)
    expect(replacementMemberships.calls).toHaveLength(0)
  })

  it('verifies every request and derives the Principal without retaining the bearer token', async () => {
    const f = fixture()

    const first = await f.service.authorizePrivateRead(readRequest())
    const second = await f.service.authorizePrivateRead(readRequest())

    expect(f.verifier.calls).toHaveLength(2)
    expect(f.principals.calls).toHaveLength(2)
    expect(f.memberships.calls).toHaveLength(2)
    expect(f.namespaces.calls).toHaveLength(2)
    expect(f.verifier.calls[0]).toMatchObject({
      bearerToken: SECRET_TOKEN,
      expectedIssuer: 'https://issuer.example',
      expectedAudience: 'refgraph-server',
      expectedResource: 'https://refgraph.example',
      now: NOW,
    })
    expect(first.context.principalId).toBe('principal_1')
    expect(second.context.principalId).toBe('principal_1')
    expect(JSON.stringify(first.context)).not.toContain(SECRET_TOKEN)
    expect(JSON.stringify(f.audit.records)).not.toContain(SECRET_TOKEN)
    expect(f.audit.records).toHaveLength(2)
  })

  it('returns authentication failure before Principal, membership, or namespace lookup', async () => {
    const f = fixture()
    f.verifier.mode = 'rejected'

    await expect(f.service.authorizePrivateRead(readRequest())).rejects.toMatchObject({
      external: { status: 401, code: 'unauthenticated' },
    })
    expect(f.principals.calls).toHaveLength(0)
    expect(f.memberships.calls).toHaveLength(0)
    expect(f.namespaces.calls).toHaveLength(0)
  })

  it('distinguishes identity-provider unavailability from credential rejection', async () => {
    for (const mode of ['unavailable', 'throw'] as const) {
      const f = fixture()
      f.verifier.mode = mode

      await expect(f.service.authorizePrivateRead(readRequest())).rejects.toMatchObject({
        external: { status: 503, code: 'unavailable' },
        internalReason: 'identity_provider_unavailable',
      })
      expect(f.principals.calls).toHaveLength(0)
      expect(f.memberships.calls).toHaveLength(0)
      expect(f.namespaces.calls).toHaveLength(0)
    }
  })

  it('fails closed on unknown adapter discriminants at every authorization boundary', async () => {
    const identityFixture = fixture()
    identityFixture.verifier.resultOverride = {
      state: 'cached',
      authentication: identityFixture.verifier.authentication,
    }
    await expect(identityFixture.service.authorizePrivateRead(readRequest())).rejects.toMatchObject(
      {
        external: { status: 503, code: 'unavailable' },
        internalReason: 'identity_provider_unavailable',
      },
    )
    expect(identityFixture.principals.calls).toHaveLength(0)

    const membershipFixture = fixture()
    membershipFixture.memberships.result = {
      state: 'cached',
      projectId: 'project-1',
      principalId: 'principal_1',
      role: 'editor',
      revision: 'membership-revision-1',
    } as unknown as ProjectMembership<PrincipalId, Role>
    await expect(
      membershipFixture.service.authorizePrivateRead(readRequest()),
    ).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'membership_provider_unavailable',
    })
    expect(membershipFixture.namespaces.calls).toHaveLength(0)

    const namespaceFixture = fixture()
    namespaceFixture.namespaces.result = {
      state: 'cached',
      revision: 'namespace-revision-1',
      ancestorRevisions: ['ancestor-revision-1'],
    } as unknown as NamespaceAuthorizationDecision
    await expect(
      namespaceFixture.service.authorizePrivateRead(readRequest()),
    ).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'namespace_authorization_unavailable',
    })
  })

  it('fails closed on malformed positive adapter payloads', async () => {
    const identityFixture = fixture()
    identityFixture.verifier.resultOverride = {
      state: 'verified',
      authentication: {
        ...identityFixture.verifier.authentication,
        scopes: ['llmthink.read'],
      },
    }
    await expect(identityFixture.service.authorizePrivateRead(readRequest())).rejects.toMatchObject(
      {
        external: { status: 503, code: 'unavailable' },
        internalReason: 'identity_provider_unavailable',
      },
    )

    const membershipFixture = fixture()
    membershipFixture.memberships.result = {
      state: 'active',
      projectId: 'project-1',
      principalId: 'principal_1',
      role: 'editor',
    } as unknown as ProjectMembership<PrincipalId, Role>
    await expect(
      membershipFixture.service.authorizePrivateRead(readRequest()),
    ).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'membership_provider_unavailable',
    })

    const namespaceFixture = fixture()
    namespaceFixture.namespaces.result = {
      state: 'allowed',
      revision: 'namespace-revision-1',
      ancestorRevisions: 'not-an-array',
    } as unknown as NamespaceAuthorizationDecision
    await expect(
      namespaceFixture.service.authorizePrivateRead(readRequest()),
    ).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'namespace_authorization_unavailable',
    })
  })

  it('checks coarse OAuth scope before protected membership and namespace lookups', async () => {
    const f = fixture()
    f.verifier.authentication = {
      ...f.verifier.authentication,
      scopes: new Set<OAuthScope>(['llmthink.read']),
    }

    await expect(f.service.authorizeMutation(mutationRequest())).rejects.toMatchObject({
      external: { status: 403, code: 'forbidden' },
    })
    expect(f.memberships.calls).toHaveLength(0)
    expect(f.namespaces.calls).toHaveLength(0)
  })

  it('fails closed when an active membership is returned for another binding', async () => {
    const f = fixture()
    f.memberships.result = {
      state: 'active',
      projectId: 'another-project',
      principalId: 'principal_1',
      role: 'editor',
      revision: 'membership-revision-1',
    }

    await expect(f.service.authorizeMutation(mutationRequest())).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'membership_provider_unavailable',
    })
    expect(f.namespaces.calls).toHaveLength(0)
    expect(f.audit.records[0]).not.toHaveProperty('projectId')
    expect(f.audit.records[0]).not.toHaveProperty('namespaceId')
  })

  it('fails closed when an authorization adapter returns malformed revision evidence', async () => {
    const f = fixture()
    f.namespaces.result = { state: 'allowed', revision: '', ancestorRevisions: [] }

    await expect(f.service.authorizeMutation(mutationRequest())).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'namespace_authorization_unavailable',
    })
    expect(f.audit.records[0]).toHaveProperty('projectId', 'project-1')
    expect(f.audit.records[0]).not.toHaveProperty('namespaceId')
  })

  it('gives membership, role-ceiling, and hidden namespace failures one external shape', async () => {
    const membershipFixture = fixture()
    membershipFixture.memberships.result = { state: 'hidden', reason: 'revoked' }
    const membershipEnvelope = await externalEnvelope(
      membershipFixture.service.authorizeMutation(mutationRequest()),
    )

    const roleFixture = fixture()
    roleFixture.memberships.result = {
      state: 'active',
      projectId: 'project-1',
      principalId: 'principal_1',
      role: 'viewer',
      revision: 'membership-revision-1',
    }
    const roleEnvelope = await externalEnvelope(
      roleFixture.service.authorizeMutation(mutationRequest()),
    )

    for (const reason of [
      'absent',
      'denied',
      'expired',
      'ancestor_expired',
      'tombstoned',
      'wrong_bound',
      'unreadable',
    ] as const satisfies readonly HiddenNamespaceReason[]) {
      const namespaceFixture = fixture()
      namespaceFixture.namespaces.result = { state: 'hidden', reason }
      const envelope = await externalEnvelope(
        namespaceFixture.service.authorizeMutation(mutationRequest()),
      )
      expect(envelope).toEqual(membershipEnvelope)
      expect(envelope).toEqual(roleEnvelope)
      expect(namespaceFixture.audit.records[0]).not.toHaveProperty('namespaceId')
    }

    expect(membershipEnvelope).toEqual({
      error: {
        code: 'not_found',
        message: 'resource not found',
        request_id: 'req_fixed',
      },
    })
  })

  it('re-reads current membership so revocation rejects a later consume or replay check', async () => {
    const f = fixture()

    const first = await f.service.authorizeMutation(mutationRequest())
    f.memberships.result = { state: 'hidden', reason: 'revoked' }

    await expect(f.service.authorizeMutation(mutationRequest())).rejects.toMatchObject({
      external: { status: 404, code: 'not_found' },
    })
    expect(first.grant.project.membershipRevision).toBe('membership-revision-1')
    expect(f.verifier.calls).toHaveLength(2)
    expect(f.memberships.calls).toHaveLength(2)
    expect(f.namespaces.calls).toHaveLength(1)
  })

  it('caps every query budget dimension and permits only smaller caller limits', async () => {
    const f = fixture()
    const raised = Object.fromEntries(
      REQUEST_BUDGET_FIELDS.map((field) => [field, maximumBudget[field] + 10]),
    ) as unknown as RequestBudget

    const capped = await f.service.authorizePrivateRead({
      ...readRequest('thought_query'),
      requestedBudget: raised,
    })
    expect(capped.budget?.budget).toEqual(maximumBudget)

    for (const field of REQUEST_BUDGET_FIELDS) {
      const smaller = field === 'maxOnDemandEmbeddings' ? 0 : 1
      const grant = await f.service.authorizePrivateRead({
        ...readRequest('thought_query'),
        requestedBudget: { [field]: smaller },
      })
      expect(grant.budget?.budget[field]).toBe(smaller)
      for (const otherField of REQUEST_BUDGET_FIELDS) {
        if (otherField !== field) {
          expect(grant.budget?.budget[otherField]).toBe(maximumBudget[otherField])
        }
      }
    }
  })

  it('enforces a smaller caller budget even when a custom policy returns a larger selection', async () => {
    const oversizedPolicy: BudgetPolicy<PrincipalId> = {
      select(): Promise<BudgetSelection> {
        return Promise.resolve({
          policyVersion: 'oversized-policy',
          budget: {
            ...maximumBudget,
            maxResults: maximumBudget.maxResults + 100,
          },
        })
      },
    }
    const f = fixture(oversizedPolicy)

    const grant = await f.service.authorizePrivateRead({
      ...readRequest('thought_query'),
      requestedBudget: { maxResults: 2 },
    })

    expect(grant.budget?.budget.maxResults).toBe(2)
    expect(grant.budget?.policyVersion).toBe('oversized-policy')
  })

  it('fails closed before private disclosure when protected audit admission is unavailable', async () => {
    const f = fixture()
    f.audit.fail = true

    await expect(f.service.authorizePrivateRead(readRequest())).rejects.toMatchObject({
      external: { status: 503, code: 'unavailable' },
      internalReason: 'audit_unavailable',
    })
    expect(f.alerts.alerts).toEqual([
      {
        category: 'audit_admission_failed',
        operationId: 'op_generated_1',
        requestId: 'req_fixed',
        operation: 'thought_fetch',
      },
    ])
  })

  it('returns an atomic mutation audit intent without separately admitting success', async () => {
    const f = fixture()

    const authorization = await f.service.authorizeMutation(mutationRequest())

    expect(f.audit.records).toHaveLength(0)
    expect(authorization.auditIntent).toMatchObject({
      schemaVersion: 'server-auth-audit/v1',
      operationId: 'op_generated_1',
      requestId: 'req_fixed',
      principalId: 'principal_1',
      projectId: 'project-1',
      namespaceId: 'namespace-1',
      membershipRevision: 'membership-revision-1',
      namespaceRevision: 'namespace-revision-1',
      canonicalRequestDigest: digest('a'),
      idempotencyKeyDigest: digest('b'),
    })
    expect(JSON.stringify(authorization.auditIntent)).not.toContain(SECRET_TOKEN)
  })

  it('keeps the original denial when denied-audit delivery and its alert both fail', async () => {
    const f = fixture()
    f.namespaces.result = { state: 'hidden', reason: 'denied' }
    f.audit.fail = true
    f.alerts.raise = () => Promise.reject(new Error('alert unavailable'))

    await expect(f.service.authorizeMutation(mutationRequest())).rejects.toMatchObject({
      external: { status: 404, code: 'not_found' },
      internalReason: 'namespace_denied',
    })
  })

  it('rejects an operation effect mismatch and malformed mutation digests', async () => {
    const f = fixture()

    await expect(
      f.service.authorizePrivateRead({
        ...readRequest(),
        operation: 'not-an-operation',
      } as unknown as AuthorizationRequest),
    ).rejects.toMatchObject({
      external: { status: 400, code: 'invalid_request' },
    })

    await expect(
      f.service.authorizeMutation({
        ...mutationRequest(),
        operation: 'thought_fetch',
      }),
    ).rejects.toBeInstanceOf(ServerAuthError)
    await expect(
      f.service.authorizeMutation({
        ...mutationRequest(),
        canonicalRequestDigest: 'not-a-digest',
      }),
    ).rejects.toMatchObject({
      external: { status: 400, code: 'invalid_request' },
    })
    expect(f.verifier.calls).toHaveLength(0)
  })
})
