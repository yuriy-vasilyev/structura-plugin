/**
 * Every message key the backend may emit in an `HttpsError` details envelope.
 *
 * Organized by domain. To add a new key:
 *   1. Add it here (source of truth).
 *   2. Run `pnpm sync:contracts` to regenerate `functions/src/i18n-contracts/`.
 *   3. Add the translation to every `web/src/i18n/locales/{lang}/error.json`.
 *   4. If the key takes variables, add a typed entry to `ErrorParams` below.
 *
 * These keys are dotted paths resolved against the client's `error` i18next
 * namespace, so the client call looks like:
 *     t(err.details.messageKey, err.details.params, { ns: "error" })
 * and `error.json` stores nested objects per domain:
 *     { "portal": { "linkInvalid": "This login link is no longer valid." } }
 */
export const ERROR_KEYS = {
  auth: {
    missingAuthHeader: "auth.missingAuthHeader",
    malformedAuthHeader: "auth.malformedAuthHeader",
    invalidToken: "auth.invalidToken",
    notSignedIn: "auth.notSignedIn",
  },
  portal: {
    linkInvalid: "portal.linkInvalid",
    linkExpired: "portal.linkExpired",
    tokenRequired: "portal.tokenRequired",
    tokenGenerationFailed: "portal.tokenGenerationFailed",
    exchangeFailed: "portal.exchangeFailed",
  },
  admin: {
    // Single user-facing message for all insufficient-privilege cases —
    // super_admin-only, staff-or-super_admin, setSystemRole, sendTestEmail.
    // Translators don't need to hand-tune copy for each gate.
    insufficientPrivileges: "admin.insufficientPrivileges",
    manualLicenseMissingFields: "admin.manualLicenseMissingFields",
    userMissingEmail: "admin.userMissingEmail",
    licenseNotFound: "admin.licenseNotFound",
    invalidRole: "admin.invalidRole",
    roleUpdateFailed: "admin.roleUpdateFailed",
    licenseIdRequired: "admin.licenseIdRequired",
    // Incidents dashboard (spec: admin-log-triage.md §5.3) — any shape
    // problem on the `/admin/incidents` query params funnels through
    // this single key. Admin UI is English-only by spec §8 but we still
    // route through the typed error envelope so HttpsError details carry
    // a stable messageKey clients can branch on.
    incidentsInvalidArgument: "admin.incidentsInvalidArgument",
    // Admin analytics dashboard (functions/src/admin/dashboard.ts) — the
    // workspace drill-down endpoint validates its `workspaceId` argument
    // and the existence of the target workspace through these keys.
    workspaceIdRequired: "admin.workspaceIdRequired",
    workspaceNotFound: "admin.workspaceNotFound",
  },
  mail: {
    // `available` is a comma-separated list of template IDs — operator-
    // facing, but it's what the super-admin dropdown echoes back.
    unknownTemplateId: "mail.unknownTemplateId",
    noRecipient: "mail.noRecipient",
  },
  subscriptions: {
    priceIdRequired: "subscriptions.priceIdRequired",
    alreadyActive: "subscriptions.alreadyActive",
    priceNotFound: "subscriptions.priceNotFound",
    productMisconfigured: "subscriptions.productMisconfigured",
    checkoutSessionFailed: "subscriptions.checkoutSessionFailed",
    // Webhook-internal errors — user never sees them directly, but the
    // envelope still keeps Sentry / operator tooling consistent.
    metadataMissingUid: "subscriptions.metadataMissingUid",
    userNotFound: "subscriptions.userNotFound",
    planIdUndeterminable: "subscriptions.planIdUndeterminable",
    audienceMissingOrInvalid: "subscriptions.audienceMissingOrInvalid",
    licenseNotFound: "subscriptions.licenseNotFound",
    ltdMetadataMissing: "subscriptions.ltdMetadataMissing",
    ltdMetadataIncomplete: "subscriptions.ltdMetadataIncomplete",
    // AppSumo lifetime-deal redemption (spec: appsumo-redemption.md §5).
    // Every one of these is customer-facing — the buyer is standing on
    // /redeem with a code they paid for, so the copy has to say what to
    // do next, not just what went wrong.
    appsumoCodeRequired: "subscriptions.appsumoCodeRequired",
    appsumoCodeInvalid: "subscriptions.appsumoCodeInvalid",
    appsumoCodeAlreadyRedeemed: "subscriptions.appsumoCodeAlreadyRedeemed",
    appsumoCodeRefunded: "subscriptions.appsumoCodeRefunded",
    appsumoRateLimited: "subscriptions.appsumoRateLimited",
    appsumoStripeSubscriber: "subscriptions.appsumoStripeSubscriber",
    appsumoRedemptionFailed: "subscriptions.appsumoRedemptionFailed",
  },
  billing: {
    noBillingProfile: "billing.noBillingProfile",
    // Edit billing details: no details-only portal configuration is set
    // (specs/in-portal-billing-design.md §5).
    detailsSessionUnavailable: "billing.detailsSessionUnavailable",
    // Add-on assignment deep-link funnel (spec §11.4).
    addonIdRequired: "billing.addonIdRequired",
    addonUnknown: "billing.addonUnknown",
    addonNotEntitled: "billing.addonNotEntitled",
    addonDeeplinkFailed: "billing.addonDeeplinkFailed",
    // Caller-input validation for the deep-link callable.
    domainRequired: "billing.domainRequired",
    returnToInvalid: "billing.returnToInvalid",
    intentInvalid: "billing.intentInvalid",
    // State-shape errors during deep-link minting + verify + execute.
    activationNotFound: "billing.activationNotFound",
    noSeatsAvailable: "billing.noSeatsAvailable",
    // Funnel-side verify + execute.
    assignmentTokenInvalid: "billing.assignmentTokenInvalid",
    assignmentTokenExpired: "billing.assignmentTokenExpired",
    assignmentFailed: "billing.assignmentFailed",
  },
  channels: {
    // Spec: specs/integrations-store-spec.md §6, §7
    // OAuth lifecycle
    oauthStateInvalid: "channels.oauthStateInvalid",
    oauthCodeExchangeFailed: "channels.oauthCodeExchangeFailed",
    oauthScopeMissing: "channels.oauthScopeMissing",
    // Connection lookup / state
    connectionNotFound: "channels.connectionNotFound",
    connectionExpired: "channels.connectionExpired",
    connectionRevoked: "channels.connectionRevoked",
    // Catalog & entitlement
    integrationUnknown: "channels.integrationUnknown",
    notEntitled: "channels.notEntitled",
    // Publish / dispatch
    publishFailed: "channels.publishFailed",
    rateLimited: "channels.rateLimited",
    webhookUrlInvalid: "channels.webhookUrlInvalid",
    // Adaptation (AI rewrite for a channel)
    adaptationFailed: "channels.adaptationFailed",
  },
  workspaces: {
    // Phase 3.1+3.2 — initially operator-facing only. Phase 3.7
    // wires the portal to workspace UI; Pass A (member role + remove)
    // adds the user-facing rejection paths below. Translations now
    // land in `web/src/i18n/locales/{lang}/error.json`.
    alreadyExists: "workspaces.alreadyExists",
    notFound: "workspaces.notFound",
    memberAlreadyExists: "workspaces.memberAlreadyExists",
    memberNotFound: "workspaces.memberNotFound",
    cannotRemoveLastOwner: "workspaces.cannotRemoveLastOwner",
    // Phase 3.7 Pass A — member role/remove guards.
    invalidRole: "workspaces.invalidRole",
    cannotDemoteLastOwner: "workspaces.cannotDemoteLastOwner",
    cannotChangeOwnRole: "workspaces.cannotChangeOwnRole",
    // `role: "owner"` is refused on the role endpoint — ownership only
    // moves through the transfer flow (2026-09-23).
    ownerRoleViaTransferOnly: "workspaces.ownerRoleViaTransferOnly",
    cannotRemoveSelf: "workspaces.cannotRemoveSelf",
    // Phase 3.7 Pass B — invitation flow.
    invalidEmail: "workspaces.invalidEmail",
    cannotInviteOwner:
      "workspaces.cannotInviteOwner",
    invitationAlreadyMember: "workspaces.invitationAlreadyMember",
    invitationAlreadyPending: "workspaces.invitationAlreadyPending",
    invitationNotFound: "workspaces.invitationNotFound",
    invitationExpired: "workspaces.invitationExpired",
    invitationRevoked: "workspaces.invitationRevoked",
    invitationAlreadyAccepted: "workspaces.invitationAlreadyAccepted",
    invitationEmailMismatch: "workspaces.invitationEmailMismatch",
    // Phase 3.7 Pass C — workspace settings (rename).
    nameRequired: "workspaces.nameRequired",
    nameTooLong: "workspaces.nameTooLong",
    // Phase 3.7 Pass D — transfer ownership.
    cannotTransferToSelf: "workspaces.cannotTransferToSelf",
    targetAlreadyOwner: "workspaces.targetAlreadyOwner",
    // Per-member site visibility — allowedActivationIds guards.
    cannotRestrictAdmin: "workspaces.cannotRestrictAdmin",
    cannotChangeOwnSiteAccess: "workspaces.cannotChangeOwnSiteAccess",
    unknownActivationIds: "workspaces.unknownActivationIds",
    // cloud-only-generation Phase 2 — rejection codes the engine
    // surfaces when key resolution or rate-limiting blocks a run.
    credentialsMissing: "workspaces.credentialsMissing",
    tierQuotaExceeded: "workspaces.tierQuotaExceeded",
    // A Cloud site has used this month's budget for generations that were
    // never billed (stock thrown away, hand-started runs refunded): a
    // hand-started run is refused before any spend (2026-11-13,
    // specs/managed-ai-lineup.md §4.1, functions/src/billing/postQuotaGate.ts).
    unbilledBudgetReached: "workspaces.unbilledBudgetReached",
    // 2026-10-02: per-workspace burst and daily limit on AI calls that run
    // on Structura's keys without counting against a quota (suggestions,
    // onboarding). functions/src/ai/aiCallLimit.ts.
    aiCallRateLimited: "workspaces.aiCallRateLimited",
    // cloud-only-generation Phase 5 — portal-side credential
    // management endpoints (create / revoke). The provider/api-key
    // validation guards live at the wire boundary so a portal compromise
    // can't store junk into the workspace credentials collection.
    credentialInvalidProvider: "workspaces.credentialInvalidProvider",
    credentialInvalidApiKey: "workspaces.credentialInvalidApiKey",
    credentialNotFound: "workspaces.credentialNotFound",
    // Plan-tier entitlement gates — the chosen provider/capability isn't
    // available on the workspace's current plan (mirrors the plugin's
    // Provider_Registry min_tier table + agency-only member invites).
    /** Unreachable since 2026-10-06 (every plan may store every provider); kept for old clients. */
    credentialProviderNotInPlan: "workspaces.credentialProviderNotInPlan",
    inviteNotInPlan: "workspaces.inviteNotInPlan",
    // Portal visual-preset CRUD — a preset still bound to a site
    // can't be deleted (it would break image generation there).
    presetBound: "workspaces.presetBound",
  },
  account: {
    // Account self-deletion (`deleteAccount`) preconditions. The owner
    // must wind these down themselves before we tear the account down:
    // cancellation has refund/proration consequences, and removing the
    // team is an explicit decision we won't make on their behalf.
    cancelSubscriptionFirst: "account.cancelSubscriptionFirst",
    removeMembersFirst: "account.removeMembersFirst",
  },
  sites: {
    // Visual signature plan gate (specs/visual-signatures.md §7): the
    // library and the builder come with paid plans.
    visualSignatureGated: "sites.visualSignatureGated",
    // Recurring character plan gate (specs/visual-signatures.md §13.7): same
    // row as the library; a stored character keeps rendering after a downgrade.
    visualCharacterGated: "sites.visualCharacterGated",
    // Hard cap on the number of sites (activations) a license may own,
    // shared across surfaces (WP + Headless). Surfaced by the portal
    // "Add Site" flow when `activationsCount >= maxSites` so it can prompt an
    // upgrade. (The legacy WP activation path only WARNS over-cap by email;
    // this is the new hard pre-create gate — `specs/v2/headless-surface.md` #15.)
    limitReached: "sites.limitReached",
    // A site with the same host is already active in this workspace —
    // duplicate creates are invariably double-submits or wizard retries.
    alreadyConnected: "sites.alreadyConnected",
    // Anti-rotation: site slots stay committed for the rest of the
    // billing cycle after disconnect, so a 1-site license can't
    // serially generate for unlimited sites by connect → generate →
    // disconnect cycling.
    slotCommitted: "sites.slotCommitted",
    // Image generation (e.g. the headless editor's "Regenerate image") needs a
    // visual preset bound to the site for art direction; surfaced so the dialog
    // can point the user at Settings → Visuals.
    visualPresetUnbound: "sites.visualPresetUnbound",
    // The headless post editor lets you backdate a post's publish date, but a
    // future date is rejected — we don't run a scheduler, so a future date would
    // simply hide the post from the public feed with no way to surface it later.
    publishDateInFuture: "sites.publishDateInFuture",
    // A headless post save that named the version it was edited from
    // (`expectedUpdatedAt`) found a newer version stored, so it was refused
    // rather than overwriting someone else's edit.
    postChangedSinceRead: "sites.postChangedSinceRead",
    // A WordPress site set up in the portal runs no campaign until its plugin
    // connects (specs/portal-site-onboarding.md §4.3). Run now and "Put it on
    // my site" (specs/free-first-article.md §7) name the missing step instead
    // of a generic failure.
    awaitsWordPressPlugin: "sites.awaitsWordPressPlugin",
    // "Put it on my site" on a WordPress site whose recorded plugin predates
    // the delivery poller (2.8.0), which would never pick the article up
    // (specs/free-first-article.md §7).
    pluginUpdateRequired: "sites.pluginUpdateRequired",
    // A managed site has used its monthly image quota (2026-11-12): the
    // portal's Regenerate and the visual signature preview are refused
    // before any provider call (functions/src/licenses/helpers.ts). Carries
    // the UTC-month reset since 2026-11-13.
    imageQuotaExhausted: "sites.imageQuotaExhausted",
  },
  campaigns: {
    // Portal campaign-create gates — parity with the plugin REST path's
    // machine-readable rejections (personas_required, etc.).
    personasRequired: "campaigns.personasRequired",
    /** Since 2026-10-06 only an unknown provider id; no plan narrows providers. */
    providerNotAllowed: "campaigns.providerNotAllowed",
    limitReached: "campaigns.limitReached",
    cadenceLimit: "campaigns.cadenceLimit",
    // Portal "Run now" gates (campaigns/portal-run.ts).
    paused: "campaigns.paused",
    weeklyCapReached: "campaigns.weeklyCapReached",
    /**
     * Every seed in the campaign's keyword bank is covered by a published
     * post and no unused long-tail slot remains. Running anyway would
     * re-serve a covered keyword and publish a near-duplicate `-2` post.
     * Spec: specs/keyword-bank-exhaustion.md §2.4.
     */
    keywordBankExhausted: "campaigns.keywordBankExhausted",
  },
  attachments: {
    // Research attachments on single post generation
    // (specs/design-brief-research-attachments.md). Reject reasons mirror
    // AttachmentRejectReason in functions/src/attachments/extract.ts so the
    // dropzone can render the specific inline error the handoff specifies.
    unsupportedType: "attachments.unsupportedType",
    tooLarge: "attachments.tooLarge",
    // Parsed but no text (scanned/image-only PDF), or failed to parse at all.
    unreadable: "attachments.unreadable",
    // Paid-only feature — free/anonymous tiers get the locked teaser client-side;
    // this key is the server-side backstop.
    planRequired: "attachments.planRequired",
  },
  visualCharacter: {
    // The recurring character's intake and Save (specs/visual-signatures.md
    // §13.12). One key per refusal so the portal can put the error line where
    // the problem is (handoff §2 Save validation, §5 upload states).
    imageWrongType: "visualCharacter.imageWrongType",
    // HEIC has its own wording: it is the iPhone default and we do not convert.
    imageHeic: "visualCharacter.imageHeic",
    imageTooLarge: "visualCharacter.imageTooLarge",
    tooManyImages: "visualCharacter.tooManyImages",
    noImages: "visualCharacter.noImages",
    permissionRequired: "visualCharacter.permissionRequired",
    nameRequired: "visualCharacter.nameRequired",
    descriptionRequired: "visualCharacter.descriptionRequired",
    // Save refusals, in the order Save checks them.
    signatureCannotCarry: "visualCharacter.signatureCannotCarry",
    needsNewSheet: "visualCharacter.needsNewSheet",
    notApproved: "visualCharacter.notApproved",
    // Approve without a drawn sheet.
    noSheet: "visualCharacter.noSheet",
    // The site's image model cannot take reference images (§13.6).
    modelUnavailable: "visualCharacter.modelUnavailable",
    // The sheet render failed; no image was spent.
    sheetFailed: "visualCharacter.sheetFailed",
  },
  apiTokens: {
    // Personal access tokens for the MCP server (specs/mcp-server.md §3.2).
    nameRequired: "apiTokens.nameRequired",
    nameTooLong: "apiTokens.nameTooLong",
    invalidAccessLevel: "apiTokens.invalidAccessLevel",
    invalidExpiry: "apiTokens.invalidExpiry",
    // Workspace plan has no managed AI (Free, BYOK). Customer-caused.
    planRequired: "apiTokens.planRequired",
    // Write and publish levels need the member's role to hold runs.trigger.
    accessLevelNotAllowed: "apiTokens.accessLevelNotAllowed",
    limitReached: "apiTokens.limitReached",
    // Unknown id, another workspace's token, or a plugin token: one answer
    // so the callable never confirms a token exists.
    notFound: "apiTokens.notFound",
  },
  firstArticle: {
    // The free first article (specs/free-first-article.md §5): one key per
    // refusal the portal words differently (§10.1). `notAvailable` covers a
    // switched-off feature, another plan, a used grant and existing articles.
    notAvailable: "firstArticle.notAvailable",
    siteUsed: "firstArticle.siteUsed",
    dayLimit: "firstArticle.dayLimit",
    attemptsUsed: "firstArticle.attemptsUsed",
  },
  common: {
    internal: "common.internal",
  },
} as const;

/**
 * Flat union of every wire-level error key. This is what travels in
 * `HttpsError.details.messageKey` and is what the client passes to `t()`.
 */
export type ErrorKey =
  | (typeof ERROR_KEYS.auth)[keyof typeof ERROR_KEYS.auth]
  | (typeof ERROR_KEYS.portal)[keyof typeof ERROR_KEYS.portal]
  | (typeof ERROR_KEYS.admin)[keyof typeof ERROR_KEYS.admin]
  | (typeof ERROR_KEYS.mail)[keyof typeof ERROR_KEYS.mail]
  | (typeof ERROR_KEYS.subscriptions)[keyof typeof ERROR_KEYS.subscriptions]
  | (typeof ERROR_KEYS.billing)[keyof typeof ERROR_KEYS.billing]
  | (typeof ERROR_KEYS.channels)[keyof typeof ERROR_KEYS.channels]
  | (typeof ERROR_KEYS.workspaces)[keyof typeof ERROR_KEYS.workspaces]
  | (typeof ERROR_KEYS.account)[keyof typeof ERROR_KEYS.account]
  | (typeof ERROR_KEYS.sites)[keyof typeof ERROR_KEYS.sites]
  | (typeof ERROR_KEYS.campaigns)[keyof typeof ERROR_KEYS.campaigns]
  | (typeof ERROR_KEYS.attachments)[keyof typeof ERROR_KEYS.attachments]
  | (typeof ERROR_KEYS.visualCharacter)[keyof typeof ERROR_KEYS.visualCharacter]
  | (typeof ERROR_KEYS.apiTokens)[keyof typeof ERROR_KEYS.apiTokens]
  | (typeof ERROR_KEYS.firstArticle)[keyof typeof ERROR_KEYS.firstArticle]
  | (typeof ERROR_KEYS.common)[keyof typeof ERROR_KEYS.common];

/**
 * Per-key typed parameter map. Keys that take variables MUST be listed here
 * so TypeScript forces callers of `httpsError()` to supply them.
 *
 * Keys that take no variables are simply omitted.
 */
export interface ErrorParams {
  "auth.invalidToken": { reason: string };
  "mail.unknownTemplateId": { available: string };
  // Channels — operator-facing detail rendered into the user message.
  // Billing — operator-facing detail for unknown add-on echoes.
  "billing.addonUnknown": { id: string };
  "billing.addonNotEntitled": { addonId: string };
  "billing.activationNotFound": { domain: string };
  "billing.noSeatsAvailable": { addonId: string; maxSeats: number };
  "channels.integrationUnknown": { id: string };
  "channels.notEntitled": { sku: string };
  "channels.publishFailed": { reason: string };
  "channels.rateLimited": { retryAfterSeconds: number };
  "channels.adaptationFailed": { reason: string };
  "sites.limitReached": { maxSites: number };
  "sites.alreadyConnected": { domain: string };
  "sites.slotCommitted": { maxSites: number };
  /** `minVersion`: the first plugin release that picks articles up from the portal. */
  "sites.pluginUpdateRequired": { minVersion: string };
  "campaigns.limitReached": { limit: number };
  "campaigns.cadenceLimit": { maxPerWeek: number };
  /**
   * `resetsAt`: wall-clock ms of the next UTC month, when the site's images
   * reset. Added 2026-11-13; optional on read (older functions omit it).
   */
  "sites.imageQuotaExhausted": { resetsAt: number };
  /** `resetsAt`: wall-clock ms of the next UTC month, when hand-started runs open again. */
  "workspaces.unbilledBudgetReached": { resetsAt: number };
  "subscriptions.appsumoRateLimited": { retryAfterSeconds: number };
  "apiTokens.nameTooLong": { maxLength: number };
  "apiTokens.limitReached": { limit: number };
}
