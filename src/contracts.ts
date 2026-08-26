export const SERVER_CONTRACT_VERSION = 'server-mvp/v1' as const

export const LOWER_PACKAGE_BASELINES = {
  core: '8373b5b3f182ef504862682e8a7f7c2f46d58a84',
  semantic: '149e453903401580941c3b7b2a460fc5fd095c1b',
  access: 'e57b45dfe629ccf2c32b7232dd616ece73576471',
} as const

export const OAUTH_SCOPES = [
  'llmthink.read',
  'llmthink.write',
  'llmthink.namespace.manage',
  'llmthink.project.manage',
] as const

export type OAuthScope = (typeof OAUTH_SCOPES)[number]

export interface VerifiedAuthentication {
  readonly issuer: string
  readonly subject: string
  readonly audiences: readonly string[]
  readonly scopes: ReadonlySet<OAuthScope>
  readonly expiresAt: string
}

/**
 * Transport adapters bind this parameter to the stable PrincipalID returned by the accepted
 * access package. Keeping it generic lets this scaffold remain installable until the exact lower
 * packages provide consumable Git dependency artifacts.
 */
export interface RequestContext<PrincipalId extends string> {
  readonly requestId: string
  readonly principalId: PrincipalId
  readonly authentication: VerifiedAuthentication
  readonly receivedAt: string
  readonly deadline: string
  readonly client?: {
    readonly kind: 'http' | 'mcp'
    readonly name?: string
    readonly version?: string
  }
}

export interface RequestBudget {
  readonly maxNamespaces: number
  readonly maxThoughts: number
  readonly maxContentBytes: number
  readonly maxExecutionMs: number
  readonly maxResults: number
  readonly maxSearchCandidates: number
  readonly maxOnDemandEmbeddings: number
}

export interface McpToolAnnotations {
  readonly readOnlyHint: boolean
  readonly destructiveHint: false
  readonly openWorldHint: false
}

export type McpDomainEffect = 'read' | 'write'

const readAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
} as const satisfies McpToolAnnotations

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
} as const satisfies McpToolAnnotations

export const MCP_TOOL_CONTRACTS = {
  namespace_list: { effect: 'read', annotations: readAnnotations },
  namespace_create: { effect: 'write', annotations: writeAnnotations },
  namespace_renew: { effect: 'write', annotations: writeAnnotations },
  namespace_promote: { effect: 'write', annotations: writeAnnotations },
  thought_search: { effect: 'read', annotations: readAnnotations },
  thought_fetch: { effect: 'read', annotations: readAnnotations },
  thought_put: { effect: 'write', annotations: writeAnnotations },
  thought_query: { effect: 'read', annotations: readAnnotations },
  thought_audit_text: { effect: 'read', annotations: readAnnotations },
  thought_audit_and_store: { effect: 'write', annotations: writeAnnotations },
  search: { effect: 'read', annotations: readAnnotations },
  fetch: { effect: 'read', annotations: readAnnotations },
} as const satisfies Record<
  string,
  { readonly effect: McpDomainEffect; readonly annotations: McpToolAnnotations }
>

export type McpToolName = keyof typeof MCP_TOOL_CONTRACTS

export const HTTP_OPERATION_ROUTES = [
  ['GET', '/v1/namespaces', 'namespace_list'],
  ['POST', '/v1/namespaces', 'namespace_create'],
  ['PATCH', '/v1/namespaces/{namespace_id}', 'namespace_rename'],
  ['POST', '/v1/namespaces/{namespace_id}:renew', 'namespace_renew'],
  ['POST', '/v1/namespaces/{namespace_id}:promote', 'namespace_promote'],
  ['POST', '/v1/namespaces/{namespace_id}/thoughts', 'thought_put'],
  ['GET', '/v1/namespaces/{namespace_id}/thoughts/{thought_id}', 'thought_fetch'],
  ['POST', '/v1/thoughts:query', 'thought_query'],
  ['POST', '/v1/thoughts:search', 'thought_search'],
  ['GET', '/v1/search-results/{result_id}', 'search_result_fetch'],
] as const
