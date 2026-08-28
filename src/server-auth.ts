import type {
  OAuthScope,
  RequestBudget,
  RequestContext,
  VerifiedAuthentication,
} from './contracts.js'

export const NAMESPACE_PERMISSIONS = [
  'read',
  'write',
  'query',
  'manage_namespace',
  'manage_members',
] as const

export type NamespacePermission = (typeof NAMESPACE_PERMISSIONS)[number]

export const SERVER_OPERATIONS = [
  'namespace_list',
  'namespace_create',
  'namespace_rename',
  'namespace_renew',
  'namespace_promote',
  'project_membership_manage',
  'thought_put',
  'thought_fetch',
  'thought_query',
  'thought_search',
  'thought_audit_text',
  'thought_audit_and_store',
] as const

export type ServerOperation = (typeof SERVER_OPERATIONS)[number]

type OperationEffect = 'private_read' | 'mutation'

export interface ServerOperationPolicy {
  readonly oauthScope: OAuthScope
  readonly namespacePermissions: readonly NamespacePermission[]
  readonly requiresNamespace: boolean
  readonly effect: OperationEffect
  readonly usesBudget: boolean
}

export const SERVER_OPERATION_POLICIES = {
  namespace_list: {
    oauthScope: 'llmthink.read',
    namespacePermissions: [],
    requiresNamespace: false,
    effect: 'private_read',
    usesBudget: false,
  },
  namespace_create: {
    oauthScope: 'llmthink.namespace.manage',
    namespacePermissions: ['manage_namespace'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
  namespace_rename: {
    oauthScope: 'llmthink.namespace.manage',
    namespacePermissions: ['manage_namespace'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
  namespace_renew: {
    oauthScope: 'llmthink.namespace.manage',
    namespacePermissions: ['manage_namespace'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
  namespace_promote: {
    oauthScope: 'llmthink.namespace.manage',
    namespacePermissions: ['manage_namespace'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
  project_membership_manage: {
    oauthScope: 'llmthink.project.manage',
    namespacePermissions: ['manage_members'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
  thought_put: {
    oauthScope: 'llmthink.write',
    namespacePermissions: ['write'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
  thought_fetch: {
    oauthScope: 'llmthink.read',
    namespacePermissions: ['read'],
    requiresNamespace: true,
    effect: 'private_read',
    usesBudget: false,
  },
  thought_query: {
    oauthScope: 'llmthink.read',
    namespacePermissions: ['query', 'read'],
    requiresNamespace: true,
    effect: 'private_read',
    usesBudget: true,
  },
  thought_search: {
    oauthScope: 'llmthink.read',
    namespacePermissions: ['query', 'read'],
    requiresNamespace: true,
    effect: 'private_read',
    usesBudget: true,
  },
  thought_audit_text: {
    oauthScope: 'llmthink.read',
    namespacePermissions: ['read'],
    requiresNamespace: true,
    effect: 'private_read',
    usesBudget: false,
  },
  thought_audit_and_store: {
    oauthScope: 'llmthink.write',
    namespacePermissions: ['read', 'write'],
    requiresNamespace: true,
    effect: 'mutation',
    usesBudget: false,
  },
} as const satisfies Record<ServerOperation, ServerOperationPolicy>

export interface IdentityVerificationRequest {
  readonly bearerToken: string
  readonly expectedIssuer: string
  readonly expectedAudience: string
  readonly expectedResource: string
  readonly now: string
}

export type IdentityRejectionReason =
  'signature' | 'issuer' | 'audience' | 'resource' | 'expired' | 'not_yet_valid' | 'malformed'

export type IdentityVerificationResult =
  | {
      readonly state: 'verified'
      readonly authentication: VerifiedAuthentication
    }
  | {
      readonly state: 'rejected'
      readonly reason: IdentityRejectionReason
    }
  | { readonly state: 'unavailable' }

export interface IdentityVerifier {
  verify(request: IdentityVerificationRequest): Promise<IdentityVerificationResult>
}

export interface PrincipalDirectory<PrincipalId extends string> {
  resolve(issuer: string, subject: string): Promise<PrincipalId | null>
}

export type HiddenMembershipReason = 'absent' | 'revoked' | 'expired'

export type ProjectMembership<PrincipalId extends string, Role extends string> =
  | {
      readonly state: 'active'
      readonly projectId: string
      readonly principalId: PrincipalId
      readonly role: Role
      readonly revision: string
    }
  | {
      readonly state: 'hidden'
      readonly reason: HiddenMembershipReason
    }

export interface ProjectMembershipReader<PrincipalId extends string, Role extends string> {
  readCurrent(input: {
    readonly projectId: string
    readonly principalId: PrincipalId
    readonly at: string
  }): Promise<ProjectMembership<PrincipalId, Role>>
}

export interface RolePermissionPolicy<Role extends string> {
  permissionsFor(role: Role): ReadonlySet<NamespacePermission>
}

export type HiddenNamespaceReason =
  'absent' | 'denied' | 'expired' | 'ancestor_expired' | 'tombstoned' | 'wrong_bound' | 'unreadable'

export type NamespaceAuthorizationDecision =
  | {
      readonly state: 'allowed'
      readonly revision: string
      readonly ancestorRevisions: readonly string[]
    }
  | {
      readonly state: 'hidden'
      readonly reason: HiddenNamespaceReason
    }

export interface NamespaceAuthorization<PrincipalId extends string> {
  authorizeCurrent(input: {
    readonly principalId: PrincipalId
    readonly projectId: string
    readonly namespaceId: string
    readonly permissions: ReadonlySet<NamespacePermission>
    readonly at: string
  }): Promise<NamespaceAuthorizationDecision>
}

export const REQUEST_BUDGET_FIELDS = [
  'maxNamespaces',
  'maxThoughts',
  'maxContentBytes',
  'maxExecutionMs',
  'maxResults',
  'maxSearchCandidates',
  'maxOnDemandEmbeddings',
] as const satisfies readonly (keyof RequestBudget)[]

export interface BudgetSelection {
  readonly policyVersion: string
  readonly budget: RequestBudget
}

type MutableRequestBudget = {
  -readonly [Field in keyof RequestBudget]: RequestBudget[Field]
}

export interface BudgetPolicy<PrincipalId extends string> {
  select(input: {
    readonly principalId: PrincipalId
    readonly projectId: string
    readonly operation: ServerOperation
    readonly requested?: Partial<RequestBudget>
  }): Promise<BudgetSelection>
}

export interface ServerAuthClock {
  now(): string
  monotonicMs(): number
}

export interface ServerAuthIdGenerator {
  createRequestId(): string
  createOperationId(): string
}

export type AuditAuthorizationOutcome = 'allowed' | 'denied'

export interface ProtectedAuditRecord<PrincipalId extends string> {
  readonly schemaVersion: 'server-auth-audit/v1'
  readonly operationId: string
  readonly requestId: string
  readonly serviceIdentity: string
  readonly operation: ServerOperation
  readonly authorizationOutcome: AuditAuthorizationOutcome
  readonly internalReason: string
  readonly resultCategory: 'authorized' | 'denied'
  readonly latencyMs: number
  readonly timestamp: string
  readonly principalId?: PrincipalId
  readonly projectId?: string
  readonly namespaceId?: string
  readonly membershipRevision?: string
  readonly namespaceRevision?: string
  readonly ancestorRevisions?: readonly string[]
  readonly budget?: RequestBudget
  readonly budgetPolicyVersion?: string
  readonly canonicalRequestDigest?: string
  readonly idempotencyKeyDigest?: string
}

export interface AuditJournal<PrincipalId extends string> {
  admit(record: ProtectedAuditRecord<PrincipalId>): Promise<void>
}

export interface OperationalAlert {
  readonly category: 'audit_admission_failed' | 'denied_audit_delivery_failed'
  readonly operationId: string
  readonly requestId: string
  readonly operation: ServerOperation
}

export interface OperationalAlertSink {
  raise(alert: OperationalAlert): Promise<void>
}

export interface ServerAuthorizationConfig {
  readonly expectedIssuer: string
  readonly expectedAudience: string
  readonly expectedResource: string
  readonly serviceIdentity: string
  readonly maxBearerTokenBytes: number
  readonly requestTimeoutMs: number
}

export interface AuthorizationClient {
  readonly kind: 'http' | 'mcp'
  readonly name?: string
  readonly version?: string
}

export interface AuthorizationRequest {
  readonly bearerToken: string
  readonly operation: ServerOperation
  readonly projectId: string
  readonly namespaceId?: string
  readonly requestedBudget?: Partial<RequestBudget>
  readonly requestId?: string
  readonly client?: AuthorizationClient
}

export interface MutationAuthorizationRequest extends AuthorizationRequest {
  readonly canonicalRequestDigest: string
  readonly idempotencyKeyDigest: string
}

export interface AuthorizationGrant<PrincipalId extends string, Role extends string> {
  readonly operationId: string
  readonly operation: ServerOperation
  readonly context: RequestContext<PrincipalId>
  readonly project: {
    readonly id: string
    readonly role: Role
    readonly membershipRevision: string
  }
  readonly namespace?: {
    readonly id: string
    readonly revision: string
    readonly ancestorRevisions: readonly string[]
  }
  readonly budget?: BudgetSelection
}

export interface MutationAuthorization<PrincipalId extends string, Role extends string> {
  readonly grant: AuthorizationGrant<PrincipalId, Role>
  readonly auditIntent: ProtectedAuditRecord<PrincipalId>
}

export type ServerAuthInternalReason =
  | 'invalid_request'
  | 'credential_rejected'
  | 'principal_unmapped'
  | 'missing_scope'
  | `membership_${HiddenMembershipReason}`
  | 'role_ceiling_denied'
  | `namespace_${HiddenNamespaceReason}`
  | 'identity_provider_unavailable'
  | 'principal_directory_unavailable'
  | 'membership_provider_unavailable'
  | 'role_policy_unavailable'
  | 'namespace_authorization_unavailable'
  | 'budget_policy_unavailable'
  | 'audit_unavailable'

export type ExternalAuthError =
  | { readonly status: 400; readonly code: 'invalid_request'; readonly message: 'invalid request' }
  | {
      readonly status: 401
      readonly code: 'unauthenticated'
      readonly message: 'authentication required'
    }
  | { readonly status: 403; readonly code: 'forbidden'; readonly message: 'insufficient scope' }
  | { readonly status: 404; readonly code: 'not_found'; readonly message: 'resource not found' }
  | { readonly status: 503; readonly code: 'unavailable'; readonly message: 'service unavailable' }

const INVALID_REQUEST = {
  status: 400,
  code: 'invalid_request',
  message: 'invalid request',
} as const satisfies ExternalAuthError

const UNAUTHENTICATED = {
  status: 401,
  code: 'unauthenticated',
  message: 'authentication required',
} as const satisfies ExternalAuthError

const FORBIDDEN = {
  status: 403,
  code: 'forbidden',
  message: 'insufficient scope',
} as const satisfies ExternalAuthError

const NOT_FOUND = {
  status: 404,
  code: 'not_found',
  message: 'resource not found',
} as const satisfies ExternalAuthError

const UNAVAILABLE = {
  status: 503,
  code: 'unavailable',
  message: 'service unavailable',
} as const satisfies ExternalAuthError

export class ServerAuthError extends Error {
  readonly external: ExternalAuthError
  readonly internalReason: ServerAuthInternalReason
  readonly requestId: string

  constructor(
    external: ExternalAuthError,
    internalReason: ServerAuthInternalReason,
    requestId: string,
  ) {
    super(external.code)
    this.name = 'ServerAuthError'
    this.external = external
    this.internalReason = internalReason
    this.requestId = requestId
  }
}

export interface ExternalErrorEnvelope {
  readonly error: {
    readonly code: ExternalAuthError['code'] | 'internal'
    readonly message: ExternalAuthError['message'] | 'internal server error'
    readonly request_id: string
  }
}

export function toExternalError(error: unknown, fallbackRequestId: string): ExternalErrorEnvelope {
  if (error instanceof ServerAuthError) {
    return {
      error: {
        code: error.external.code,
        message: error.external.message,
        request_id: error.requestId,
      },
    }
  }

  return {
    error: {
      code: 'internal',
      message: 'internal server error',
      request_id: fallbackRequestId,
    },
  }
}

interface AuthorizationProgress<PrincipalId extends string, Role extends string> {
  readonly operationId: string
  readonly requestId: string
  readonly startedAtMs: number
  readonly at: string
  readonly policy: ServerOperationPolicy
  principalId?: PrincipalId
  role?: Role
  membershipRevision?: string
  namespaceRevision?: string
  ancestorRevisions?: readonly string[]
  budget?: BudgetSelection
  trustedTarget: boolean
}

export interface ServerAuthorizationDependencies<PrincipalId extends string, Role extends string> {
  readonly identityVerifier: IdentityVerifier
  readonly principalDirectory: PrincipalDirectory<PrincipalId>
  readonly memberships: ProjectMembershipReader<PrincipalId, Role>
  readonly rolePolicy: RolePermissionPolicy<Role>
  readonly namespaces: NamespaceAuthorization<PrincipalId>
  readonly budgets: BudgetPolicy<PrincipalId>
  readonly auditJournal: AuditJournal<PrincipalId>
  readonly alerts: OperationalAlertSink
  readonly clock: ServerAuthClock
  readonly ids: ServerAuthIdGenerator
}

export class ServerAuthorizationService<PrincipalId extends string, Role extends string> {
  readonly #config: ServerAuthorizationConfig
  readonly #dependencies: ServerAuthorizationDependencies<PrincipalId, Role>

  constructor(
    config: ServerAuthorizationConfig,
    dependencies: ServerAuthorizationDependencies<PrincipalId, Role>,
  ) {
    validatePositiveInteger(config.maxBearerTokenBytes, 'maxBearerTokenBytes')
    validatePositiveInteger(config.requestTimeoutMs, 'requestTimeoutMs')
    validateNonEmpty(config.expectedIssuer, 'expectedIssuer')
    validateNonEmpty(config.expectedAudience, 'expectedAudience')
    validateNonEmpty(config.expectedResource, 'expectedResource')
    validateNonEmpty(config.serviceIdentity, 'serviceIdentity')
    this.#config = config
    this.#dependencies = dependencies
  }

  async authorizePrivateRead(
    request: AuthorizationRequest,
  ): Promise<AuthorizationGrant<PrincipalId, Role>> {
    const policy = operationPolicy(request.operation)
    if (policy?.effect !== 'private_read') {
      throw new ServerAuthError(
        INVALID_REQUEST,
        'invalid_request',
        this.#safeRequestId(request.requestId),
      )
    }

    const { grant, progress } = await this.#authorize(request, policy)
    const auditRecord = this.#auditRecord(grant, progress, 'allowed', 'authorized')

    try {
      await this.#dependencies.auditJournal.admit(auditRecord)
    } catch {
      await this.#bestEffortAlert({
        category: 'audit_admission_failed',
        operationId: grant.operationId,
        requestId: grant.context.requestId,
        operation: grant.operation,
      })
      throw new ServerAuthError(UNAVAILABLE, 'audit_unavailable', grant.context.requestId)
    }

    return grant
  }

  async authorizeMutation(
    request: MutationAuthorizationRequest,
  ): Promise<MutationAuthorization<PrincipalId, Role>> {
    const policy = operationPolicy(request.operation)
    if (policy?.effect !== 'mutation') {
      throw new ServerAuthError(
        INVALID_REQUEST,
        'invalid_request',
        this.#safeRequestId(request.requestId),
      )
    }
    if (!isDigest(request.canonicalRequestDigest) || !isDigest(request.idempotencyKeyDigest)) {
      throw new ServerAuthError(
        INVALID_REQUEST,
        'invalid_request',
        this.#safeRequestId(request.requestId),
      )
    }

    const { grant, progress } = await this.#authorize(request, policy)
    return {
      grant,
      auditIntent: this.#auditRecord(grant, progress, 'allowed', 'authorized', {
        canonicalRequestDigest: request.canonicalRequestDigest,
        idempotencyKeyDigest: request.idempotencyKeyDigest,
      }),
    }
  }

  async #authorize(
    request: AuthorizationRequest,
    policy: ServerOperationPolicy,
  ): Promise<{
    readonly grant: AuthorizationGrant<PrincipalId, Role>
    readonly progress: AuthorizationProgress<PrincipalId, Role>
  }> {
    const requestId = this.#safeRequestId(request.requestId)
    const operationId = this.#dependencies.ids.createOperationId()
    const at = this.#dependencies.clock.now()
    const progress: AuthorizationProgress<PrincipalId, Role> = {
      operationId,
      requestId,
      startedAtMs: this.#dependencies.clock.monotonicMs(),
      at,
      policy,
      trustedTarget: false,
    }

    try {
      this.#validateRequest(request, requestId, at, policy)
      const authentication = await this.#verifyAuthentication(request.bearerToken, at, requestId)

      if (!authentication.scopes.has(policy.oauthScope)) {
        throw new ServerAuthError(FORBIDDEN, 'missing_scope', requestId)
      }

      const principalId = await this.#resolvePrincipal(authentication, requestId)
      progress.principalId = principalId

      const membership = await this.#readMembership(request.projectId, principalId, at, requestId)
      if (membership.state === 'hidden') {
        throw new ServerAuthError(NOT_FOUND, `membership_${membership.reason}`, requestId)
      }
      if (membership.projectId !== request.projectId || membership.principalId !== principalId) {
        throw new ServerAuthError(UNAVAILABLE, 'membership_provider_unavailable', requestId)
      }
      if (!isBoundedOpaqueId(membership.role) || !isBoundedOpaqueId(membership.revision)) {
        throw new ServerAuthError(UNAVAILABLE, 'membership_provider_unavailable', requestId)
      }
      progress.trustedTarget = true
      progress.role = membership.role
      progress.membershipRevision = membership.revision

      let rolePermissions: ReadonlySet<NamespacePermission>
      try {
        rolePermissions = this.#dependencies.rolePolicy.permissionsFor(membership.role)
      } catch {
        throw new ServerAuthError(UNAVAILABLE, 'role_policy_unavailable', requestId)
      }
      if (!hasEveryPermission(rolePermissions, policy.namespacePermissions)) {
        throw new ServerAuthError(NOT_FOUND, 'role_ceiling_denied', requestId)
      }

      let namespaceEvidence:
        | {
            readonly id: string
            readonly revision: string
            readonly ancestorRevisions: readonly string[]
          }
        | undefined

      if (policy.requiresNamespace) {
        const namespaceId = request.namespaceId
        if (namespaceId === undefined) {
          throw new ServerAuthError(INVALID_REQUEST, 'invalid_request', requestId)
        }
        const decision = await this.#authorizeNamespace(
          principalId,
          request.projectId,
          namespaceId,
          new Set(policy.namespacePermissions),
          at,
          requestId,
        )
        if (decision.state === 'hidden') {
          throw new ServerAuthError(NOT_FOUND, `namespace_${decision.reason}`, requestId)
        }
        if (
          !isBoundedOpaqueId(decision.revision) ||
          !Array.isArray(decision.ancestorRevisions) ||
          !decision.ancestorRevisions.every(isBoundedOpaqueId)
        ) {
          throw new ServerAuthError(UNAVAILABLE, 'namespace_authorization_unavailable', requestId)
        }
        const ancestorRevisions = [...decision.ancestorRevisions]
        namespaceEvidence = {
          id: namespaceId,
          revision: decision.revision,
          ancestorRevisions,
        }
        progress.namespaceRevision = decision.revision
        progress.ancestorRevisions = ancestorRevisions
      }

      const budget = policy.usesBudget
        ? await this.#selectBudget(request, principalId, requestId)
        : undefined
      if (budget !== undefined) progress.budget = budget

      const context = this.#requestContext(request, requestId, principalId, authentication, at)
      const grant: AuthorizationGrant<PrincipalId, Role> = {
        operationId,
        operation: request.operation,
        context,
        project: {
          id: request.projectId,
          role: membership.role,
          membershipRevision: membership.revision,
        },
        ...(namespaceEvidence === undefined ? {} : { namespace: namespaceEvidence }),
        ...(budget === undefined ? {} : { budget }),
      }

      return { grant, progress }
    } catch (error) {
      const normalized =
        error instanceof ServerAuthError
          ? error
          : new ServerAuthError(UNAVAILABLE, 'namespace_authorization_unavailable', requestId)
      await this.#recordDeniedBestEffort(request, progress, normalized.internalReason)
      throw normalized
    }
  }

  #validateRequest(
    request: AuthorizationRequest,
    requestId: string,
    at: string,
    policy: ServerOperationPolicy,
  ): void {
    if (
      request.bearerToken.length === 0 ||
      Buffer.byteLength(request.bearerToken, 'utf8') > this.#config.maxBearerTokenBytes
    ) {
      throw new ServerAuthError(UNAUTHENTICATED, 'credential_rejected', requestId)
    }
    if (!isBoundedOpaqueId(request.projectId)) {
      throw new ServerAuthError(INVALID_REQUEST, 'invalid_request', requestId)
    }
    if (!Number.isFinite(Date.parse(at))) {
      throw new ServerAuthError(UNAVAILABLE, 'identity_provider_unavailable', requestId)
    }
    if (policy.requiresNamespace && !isBoundedOpaqueId(request.namespaceId)) {
      throw new ServerAuthError(INVALID_REQUEST, 'invalid_request', requestId)
    }
    if (!policy.usesBudget && request.requestedBudget !== undefined) {
      throw new ServerAuthError(INVALID_REQUEST, 'invalid_request', requestId)
    }
    if (policy.usesBudget && request.requestedBudget !== undefined) {
      try {
        validatePartialBudget(request.requestedBudget)
      } catch {
        throw new ServerAuthError(INVALID_REQUEST, 'invalid_request', requestId)
      }
    }
  }

  async #verifyAuthentication(
    bearerToken: string,
    at: string,
    requestId: string,
  ): Promise<VerifiedAuthentication> {
    let result: IdentityVerificationResult
    try {
      result = await this.#dependencies.identityVerifier.verify({
        bearerToken,
        expectedIssuer: this.#config.expectedIssuer,
        expectedAudience: this.#config.expectedAudience,
        expectedResource: this.#config.expectedResource,
        now: at,
      })
    } catch {
      throw new ServerAuthError(UNAVAILABLE, 'identity_provider_unavailable', requestId)
    }

    if (result.state === 'unavailable') {
      throw new ServerAuthError(UNAVAILABLE, 'identity_provider_unavailable', requestId)
    }
    if (result.state === 'rejected') {
      throw new ServerAuthError(UNAUTHENTICATED, 'credential_rejected', requestId)
    }
    const authentication = result.authentication

    if (
      authentication.issuer !== this.#config.expectedIssuer ||
      !authentication.audiences.includes(this.#config.expectedAudience) ||
      authentication.subject.length === 0 ||
      !isFuture(authentication.expiresAt, at)
    ) {
      throw new ServerAuthError(UNAUTHENTICATED, 'credential_rejected', requestId)
    }
    return authentication
  }

  async #resolvePrincipal(
    authentication: VerifiedAuthentication,
    requestId: string,
  ): Promise<PrincipalId> {
    let principalId: PrincipalId | null
    try {
      principalId = await this.#dependencies.principalDirectory.resolve(
        authentication.issuer,
        authentication.subject,
      )
    } catch {
      throw new ServerAuthError(UNAVAILABLE, 'principal_directory_unavailable', requestId)
    }
    if (principalId === null) {
      throw new ServerAuthError(UNAUTHENTICATED, 'principal_unmapped', requestId)
    }
    if (!isBoundedOpaqueId(principalId)) {
      throw new ServerAuthError(UNAVAILABLE, 'principal_directory_unavailable', requestId)
    }
    return principalId
  }

  async #readMembership(
    projectId: string,
    principalId: PrincipalId,
    at: string,
    requestId: string,
  ): Promise<ProjectMembership<PrincipalId, Role>> {
    try {
      return await this.#dependencies.memberships.readCurrent({ projectId, principalId, at })
    } catch {
      throw new ServerAuthError(UNAVAILABLE, 'membership_provider_unavailable', requestId)
    }
  }

  async #authorizeNamespace(
    principalId: PrincipalId,
    projectId: string,
    namespaceId: string,
    permissions: ReadonlySet<NamespacePermission>,
    at: string,
    requestId: string,
  ): Promise<NamespaceAuthorizationDecision> {
    try {
      return await this.#dependencies.namespaces.authorizeCurrent({
        principalId,
        projectId,
        namespaceId,
        permissions,
        at,
      })
    } catch {
      throw new ServerAuthError(UNAVAILABLE, 'namespace_authorization_unavailable', requestId)
    }
  }

  async #selectBudget(
    request: AuthorizationRequest,
    principalId: PrincipalId,
    requestId: string,
  ): Promise<BudgetSelection> {
    let selection: BudgetSelection
    try {
      selection = await this.#dependencies.budgets.select({
        principalId,
        projectId: request.projectId,
        operation: request.operation,
        ...(request.requestedBudget === undefined ? {} : { requested: request.requestedBudget }),
      })
    } catch {
      throw new ServerAuthError(UNAVAILABLE, 'budget_policy_unavailable', requestId)
    }
    try {
      validateBudget(selection.budget)
      validateNonEmpty(selection.policyVersion, 'budget policy version')
    } catch {
      throw new ServerAuthError(UNAVAILABLE, 'budget_policy_unavailable', requestId)
    }
    const budget = copyBudget(selection.budget)
    for (const field of REQUEST_BUDGET_FIELDS) {
      const callerMaximum = request.requestedBudget?.[field]
      if (callerMaximum !== undefined) budget[field] = Math.min(budget[field], callerMaximum)
    }
    return { policyVersion: selection.policyVersion, budget }
  }

  #requestContext(
    request: AuthorizationRequest,
    requestId: string,
    principalId: PrincipalId,
    authentication: VerifiedAuthentication,
    at: string,
  ): RequestContext<PrincipalId> {
    const deadline = new Date(Date.parse(at) + this.#config.requestTimeoutMs).toISOString()
    return {
      requestId,
      principalId,
      authentication: {
        issuer: authentication.issuer,
        subject: authentication.subject,
        audiences: [...authentication.audiences],
        scopes: new Set(authentication.scopes),
        expiresAt: authentication.expiresAt,
      },
      receivedAt: at,
      deadline,
      ...(request.client === undefined ? {} : { client: { ...request.client } }),
    }
  }

  #auditRecord(
    grant: AuthorizationGrant<PrincipalId, Role>,
    progress: AuthorizationProgress<PrincipalId, Role>,
    authorizationOutcome: AuditAuthorizationOutcome,
    internalReason: string,
    mutation?: {
      readonly canonicalRequestDigest: string
      readonly idempotencyKeyDigest: string
    },
  ): ProtectedAuditRecord<PrincipalId> {
    const latencyMs = Math.max(0, this.#dependencies.clock.monotonicMs() - progress.startedAtMs)
    return {
      schemaVersion: 'server-auth-audit/v1',
      operationId: grant.operationId,
      requestId: grant.context.requestId,
      serviceIdentity: this.#config.serviceIdentity,
      operation: grant.operation,
      authorizationOutcome,
      internalReason,
      resultCategory: authorizationOutcome === 'allowed' ? 'authorized' : 'denied',
      latencyMs,
      timestamp: this.#dependencies.clock.now(),
      principalId: grant.context.principalId,
      projectId: grant.project.id,
      membershipRevision: grant.project.membershipRevision,
      ...(grant.namespace === undefined
        ? {}
        : {
            namespaceId: grant.namespace.id,
            namespaceRevision: grant.namespace.revision,
            ancestorRevisions: grant.namespace.ancestorRevisions,
          }),
      ...(grant.budget === undefined
        ? {}
        : {
            budget: copyBudget(grant.budget.budget),
            budgetPolicyVersion: grant.budget.policyVersion,
          }),
      ...(mutation === undefined ? {} : mutation),
    }
  }

  async #recordDeniedBestEffort(
    request: AuthorizationRequest,
    progress: AuthorizationProgress<PrincipalId, Role>,
    internalReason: ServerAuthInternalReason,
  ): Promise<void> {
    const latencyMs = Math.max(0, this.#dependencies.clock.monotonicMs() - progress.startedAtMs)
    const record: ProtectedAuditRecord<PrincipalId> = {
      schemaVersion: 'server-auth-audit/v1',
      operationId: progress.operationId,
      requestId: progress.requestId,
      serviceIdentity: this.#config.serviceIdentity,
      operation: request.operation,
      authorizationOutcome: 'denied',
      internalReason,
      resultCategory: 'denied',
      latencyMs,
      timestamp: this.#dependencies.clock.now(),
      ...(progress.principalId === undefined ? {} : { principalId: progress.principalId }),
      ...(progress.trustedTarget ? { projectId: request.projectId } : {}),
      ...(progress.namespaceRevision !== undefined && request.namespaceId !== undefined
        ? { namespaceId: request.namespaceId }
        : {}),
      ...(progress.membershipRevision === undefined
        ? {}
        : { membershipRevision: progress.membershipRevision }),
      ...(progress.namespaceRevision === undefined
        ? {}
        : { namespaceRevision: progress.namespaceRevision }),
      ...(progress.ancestorRevisions === undefined
        ? {}
        : { ancestorRevisions: progress.ancestorRevisions }),
      ...(progress.budget === undefined
        ? {}
        : {
            budget: copyBudget(progress.budget.budget),
            budgetPolicyVersion: progress.budget.policyVersion,
          }),
    }

    try {
      await this.#dependencies.auditJournal.admit(record)
    } catch {
      await this.#bestEffortAlert({
        category: 'denied_audit_delivery_failed',
        operationId: progress.operationId,
        requestId: progress.requestId,
        operation: request.operation,
      })
    }
  }

  async #bestEffortAlert(alert: OperationalAlert): Promise<void> {
    try {
      await this.#dependencies.alerts.raise(alert)
    } catch {
      // Alert delivery must not change the authorization result.
    }
  }

  #safeRequestId(requestId: string | undefined): string {
    if (requestId === undefined) return this.#dependencies.ids.createRequestId()
    if (!/^[A-Za-z0-9._:-]{1,128}$/u.test(requestId)) {
      return this.#dependencies.ids.createRequestId()
    }
    return requestId
  }
}

export class FixedBudgetPolicy<PrincipalId extends string> implements BudgetPolicy<PrincipalId> {
  readonly #policyVersion: string
  readonly #maximum: RequestBudget

  constructor(policyVersion: string, maximum: RequestBudget) {
    validateNonEmpty(policyVersion, 'policyVersion')
    validateBudget(maximum)
    this.#policyVersion = policyVersion
    this.#maximum = copyBudget(maximum)
  }

  select(input: { readonly requested?: Partial<RequestBudget> }): Promise<BudgetSelection> {
    const requested = input.requested
    if (requested !== undefined) validatePartialBudget(requested)
    const budget = copyBudget(this.#maximum)
    for (const field of REQUEST_BUDGET_FIELDS) {
      const value = requested?.[field]
      if (value !== undefined) budget[field] = Math.min(value, this.#maximum[field])
    }
    return Promise.resolve({ policyVersion: this.#policyVersion, budget })
  }
}

export class StaticRolePermissionPolicy<Role extends string> implements RolePermissionPolicy<Role> {
  readonly #permissions: ReadonlyMap<Role, ReadonlySet<NamespacePermission>>

  constructor(permissions: ReadonlyMap<Role, ReadonlySet<NamespacePermission>>) {
    this.#permissions = new Map(
      [...permissions].map(([role, values]) => [role, new Set(values)] as const),
    )
  }

  permissionsFor(role: Role): ReadonlySet<NamespacePermission> {
    return this.#permissions.get(role) ?? new Set()
  }
}

function hasEveryPermission(
  actual: ReadonlySet<NamespacePermission>,
  required: readonly NamespacePermission[],
): boolean {
  return required.every((permission) => actual.has(permission))
}

function operationPolicy(operation: unknown): ServerOperationPolicy | undefined {
  if (
    typeof operation !== 'string' ||
    !Object.prototype.hasOwnProperty.call(SERVER_OPERATION_POLICIES, operation)
  ) {
    return undefined
  }
  return SERVER_OPERATION_POLICIES[operation as ServerOperation]
}

function validateNonEmpty(value: string | undefined, field: string): asserts value is string {
  if (value === undefined || value.length === 0) {
    throw new TypeError(`${field} must be non-empty`)
  }
}

function validatePositiveInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${field} must be a positive safe integer`)
  }
}

function isFuture(candidate: string, at: string): boolean {
  const candidateTime = Date.parse(candidate)
  const atTime = Date.parse(at)
  return Number.isFinite(candidateTime) && Number.isFinite(atTime) && candidateTime > atTime
}

function isBoundedOpaqueId(value: string | undefined): value is string {
  const bytes = value === undefined ? 0 : Buffer.byteLength(value, 'utf8')
  if (value === undefined || bytes === 0 || bytes > 512) return false
  for (const character of value) {
    const codePoint = character.codePointAt(0)
    if (codePoint !== undefined && (codePoint <= 0x1f || codePoint === 0x7f)) return false
  }
  return true
}

function isDigest(value: string): boolean {
  return /^sha256:[0-9a-f]{64}$/u.test(value)
}

function validateBudget(budget: RequestBudget): void {
  for (const field of REQUEST_BUDGET_FIELDS) {
    const minimum = field === 'maxOnDemandEmbeddings' ? 0 : 1
    if (!Number.isSafeInteger(budget[field]) || budget[field] < minimum) {
      throw new TypeError(`${field} must be a finite safe integer >= ${minimum}`)
    }
  }
}

function validatePartialBudget(budget: Partial<RequestBudget>): void {
  for (const field of REQUEST_BUDGET_FIELDS) {
    const value = budget[field]
    if (value === undefined) continue
    const minimum = field === 'maxOnDemandEmbeddings' ? 0 : 1
    if (!Number.isSafeInteger(value) || value < minimum) {
      throw new TypeError(`${field} must be a finite safe integer >= ${minimum}`)
    }
  }
}

function copyBudget(budget: RequestBudget): MutableRequestBudget {
  return {
    maxNamespaces: budget.maxNamespaces,
    maxThoughts: budget.maxThoughts,
    maxContentBytes: budget.maxContentBytes,
    maxExecutionMs: budget.maxExecutionMs,
    maxResults: budget.maxResults,
    maxSearchCandidates: budget.maxSearchCandidates,
    maxOnDemandEmbeddings: budget.maxOnDemandEmbeddings,
  }
}
