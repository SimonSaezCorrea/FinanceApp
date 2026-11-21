import { z } from "zod";

import { MINOR_GUARDIAN_THRESHOLD_AGE, calculateAgeFromBirthDate, isValidRut } from "./rules";
import { rowId } from "../common/row-id";
import { HELP_SECTION_IDS } from "../help-sections";
import { identifierTypeSchema } from "../reference";

export * from "./rules";

/** Auth domain contracts (seed; expanded during US2 auth migration). */

/** Login is by RUT, not email (Chilean convention, same as most Chilean banking apps) — email
 * stays on the account purely for contact/notifications. Not checksum-validated here on
 * purpose: a malformed RUT should fail the SAME generic `INVALID_CREDENTIALS` a wrong password
 * would, never a distinct "that RUT isn't even valid" response (anti-enumeration). */
export const loginRequestSchema = z.object({
  identifierValue: z.string().trim().min(1).max(20),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const guardianRelationshipSchema = z.enum(["MOTHER", "FATHER", "GUARDIAN", "OTHER"]);

export const guardianAuthorizationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  /** RUT/DNI of the guardian — hashed (never stored raw) at the API boundary, same mechanism
   * as `AccountDeletionLog.identifierHash`. A third party's data, kept to the minimum. */
  identifierValue: z.string().trim().min(1).max(20),
  relationship: guardianRelationshipSchema,
  /** Must be exactly `true` — same unchecked-by-default checkbox discipline as
   * `sensitiveDataConsent` below. This authorization is declarative, not identity-verified:
   * nothing here confirms the person filling the form is really the guardian. */
  accepted: z.literal(true),
});
export type GuardianAuthorization = z.infer<typeof guardianAuthorizationSchema>;

export const localeSchema = z.enum(["es", "en"]);

export const registerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.string().email(),
    password: z.string().min(8).max(200),
    /** The titular's own RUT — mandatory (this app's MVP is Chile-only, so `identifierType` is
     * always "RUT" here, never asked). Checksum-validated (unlike login's own RUT field) since
     * this is registration, not a credential attempt — a malformed RUT here is a genuine input
     * error, not something to hide behind a generic anti-enumeration response. Becomes the
     * login credential (see `loginRequestSchema`), so it's unique across every account. */
    identifierValue: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .refine(isValidRut, { message: "invalid_rut" }),
    /** Required at registration (not left for later in Profile) — the guardian-consent
     * threshold above can't be evaluated without knowing the titular's age from day one. */
    birthDate: z.coerce.date(),
    /** Ley 21.719 Art. 16 reinforced consent: this app's financial data (balances, movements,
     * debts) is "situación socioeconómica", sensitive under Art. 2 letra g) — a bundled generic
     * "I accept the terms" checkbox isn't enough. Must be exactly `true` (an unchecked/omitted
     * checkbox fails validation outright, never silently defaults). */
    sensitiveDataConsent: z.literal(true),
    /** Required (and only meaningful) when `birthDate` puts the titular under
     * `MINOR_GUARDIAN_THRESHOLD_AGE` — see the cross-field `.refine()` below. */
    guardianAuthorization: guardianAuthorizationSchema.optional(),
    /** The language of the page the account was created from (spec 031): the public site sends
     * it so the app opens in that language. Absent, the account starts in Spanish. */
    locale: localeSchema.optional(),
  })
  .refine(
    (v) =>
      calculateAgeFromBirthDate(v.birthDate) >= MINOR_GUARDIAN_THRESHOLD_AGE ||
      v.guardianAuthorization !== undefined,
    {
      message: "guardian authorization is required for a titular under the age threshold",
      path: ["guardianAuthorization"],
    },
  );
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/** `GET /auth/session` (spec 031): whether this browser holds a live session — always a 200, so the
 * public site can ask on every page without a 401 in the console for a signed-out visitor. */
export const sessionStatusSchema = z.object({ signedIn: z.boolean() });
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

/** One consent the user granted, as shown back to them (e.g. a "mis consentimientos" screen). */
export const consentTypeSchema = z.enum([
  "SENSITIVE_DATA_PROCESSING",
  "MINOR_GUARDIAN_AUTHORIZATION",
]);
export const consentRecordSchema = z.object({
  id: rowId,
  type: consentTypeSchema,
  policyVersion: z.string(),
  grantedAt: z.string(),
  revokedAt: z.string().nullable(),
  /** Only set on a `MINOR_GUARDIAN_AUTHORIZATION` row — never the guardian's identifier, which
   * is never sent back past registration (only its hash is stored, server-side only). */
  guardianName: z.string().nullable(),
  guardianRelationship: guardianRelationshipSchema.nullable(),
});
export type ConsentRecord = z.infer<typeof consentRecordSchema>;
export const listConsentsResponseSchema = z.array(consentRecordSchema);
export type ListConsentsResponse = z.infer<typeof listConsentsResponseSchema>;

/** Moneda principal del usuario. El MVP opera en Chile con tres monedas: peso,
 * dólar y `CLF` (el código ISO 4217 de la UF, que la app nunca convierte a pesos). */
export const preferredCurrencySchema = z.enum(["CLP", "USD", "CLF"]);
/** Any ISO 4217 alpha code from the reference `Currency` list (not restricted like the primary currency). */
export const currencyCodeSchema = z.string().trim().length(3);
/** At most this many extra currencies (the MVP catalogue has 3). Bounds what a preferences
 * update stores and what removing them costs (run-3: an unbounded list of duplicates turned one
 * request into millions of usage queries). */
export const EXTRA_CURRENCIES_MAX = 10;
/** The extra currencies a person picks: upper-case ISO 4217 alpha codes, each once. */
export const extraCurrenciesSchema = z
  .array(currencyCodeSchema.toUpperCase().regex(/^[A-Z]{3}$/))
  .max(EXTRA_CURRENCIES_MAX)
  .transform((codes) => [...new Set(codes)]);
export const themeSchema = z.enum(["dark", "light", "system"]);

export const currentUserSchema = z.object({
  id: rowId,
  email: z.string().email().nullable(),
  name: z.string().nullable(),
  preferredCurrency: preferredCurrencySchema,
  locale: localeSchema,
  theme: themeSchema,
  memberSinceYear: z.number(),
  countryId: rowId.nullable(),
  countryName: z.string().nullable(),
  addressStreet: z.string().nullable(),
  addressCity: z.string().nullable(),
  addressRegion: z.string().nullable(),
  addressPostalCode: z.string().nullable(),
  /** ISO date string ("YYYY-MM-DD"), for hydrating the edit form. The main Profile view only
   * ever renders the derived `age` below — hiding the exact date is a UI choice, not an API one. */
  birthDate: z.string().nullable(),
  /** Full years elapsed since birthDate, or null if unset. Computed on-read. */
  age: z.number().nullable(),
  identifierType: identifierTypeSchema.nullable(),
  identifierValue: z.string().nullable(),
  phone: z.string().nullable(),
  /** Masks monetary amounts on the Panel, an account's own balance and Ahorros when true
   * (specs/020) — never Movimientos, Deudas, Recurrentes or Cuotas/Facturación. */
  hideBalances: z.boolean(),
  /** Extra currencies the user wants tracked, on top of preferredCurrency (any ISO 4217 code from
   * the reference `Currency` list — not restricted to the primary three) — also the universe
   * offered by every "pick a currency for a new record" selector in the app. Selection only — no
   * live FX. A currency can't be removed while any of the user's own records still use it. */
  extraCurrencies: z.array(currencyCodeSchema),
  /** % of a monthly budget target at which to warn the user. Stored for the Notifications UI
   * only — no real alert is sent, and no budget-target field exists to compute it against. */
  budgetAlertThreshold: z.number().int().min(1).max(100).nullable(),
  /** Whether login requires a TOTP (or recovery code) second factor (specs/021). */
  mfaEnabled: z.boolean(),
  /** Which second factor (specs/040): `null` without MFA. Optional so the app still reads an API
   * that predates it (absent with `mfaEnabled` = the authenticator app). */
  mfaMethod: z.enum(["totp", "email"]).nullable().optional(),
  /** How many single-use recovery codes are still unused — never the codes themselves, which
   * are shown exactly once, at activation confirmation. Always 0 when mfaEnabled is false. */
  mfaRecoveryCodesRemaining: z.number().int().min(0),
  /** Whether the primary email was confirmed through its link (specs/032). Unconfirmed, the app
   * shows a "confirm your email" notice and the password can't be recovered by email. A pending
   * change of address is read from `GET /auth/me/emails`. */
  emailVerified: z.boolean(),
  /** The first-steps guide was finished or closed: the app never shows it again. */
  onboardingClosed: z.boolean(),
  /** The newest Novedades version the person saw (spec 038, `1.2`); null = none. Optional so
   * the app still reads an API that predates it (the app deploys first). */
  releaseNotesSeenVersion: z.string().nullable().optional(),
  /** The usage-guide sections (spec 043) whose guide the person already opened. Optional so the
   * app still reads an API that predates it; an unknown value is ignored by the app. */
  helpSeen: z.array(z.string()).optional(),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

/** A Novedades version (spec 038): `1.2` — the deploy that published records, tagged `v1.2`.
 * A business identifier, never a row id. */
export const releaseVersionSchema = z.string().regex(/^\d{1,4}\.\d{1,4}$/);

/** `POST /auth/me/release-notes/seen`: the newest version the person just saw. */
export const markReleaseNotesSeenRequestSchema = z
  .object({ version: releaseVersionSchema })
  .strict();
export type MarkReleaseNotesSeenRequest = z.infer<typeof markReleaseNotesSeenRequestSchema>;

/** `POST /auth/me/help/seen` (spec 043): the usage-guide section whose guide was just opened. */
export const markHelpSeenRequestSchema = z.object({ section: z.enum(HELP_SECTION_IDS) }).strict();
export type MarkHelpSeenRequest = z.infer<typeof markHelpSeenRequestSchema>;

/** `email` is not editable here (specs/032): changing it goes through `POST /auth/me/emails`,
 * which leaves the new address pending until confirmed. `.strict()` so sending it is a
 * validation error instead of being silently dropped. */
export const updateProfileRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    countryId: rowId.nullable().optional(),
    addressStreet: z.string().trim().max(200).nullable().optional(),
    addressCity: z.string().trim().max(120).nullable().optional(),
    addressRegion: z.string().trim().max(120).nullable().optional(),
    addressPostalCode: z.string().trim().max(20).nullable().optional(),
    birthDate: z.coerce.date().nullable().optional(),
    identifierType: identifierTypeSchema.nullable().optional(),
    identifierValue: z.string().trim().max(30).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.identifierType !== "RUT" || !data.identifierValue || isValidRut(data.identifierValue),
    { message: "invalid_rut", path: ["identifierValue"] },
  );
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(200),
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const updatePreferencesRequestSchema = z.object({
  preferredCurrency: preferredCurrencySchema.optional(),
  locale: localeSchema.optional(),
  theme: themeSchema.optional(),
  hideBalances: z.boolean().optional(),
  extraCurrencies: extraCurrenciesSchema.optional(),
  budgetAlertThreshold: z.number().int().min(1).max(100).nullable().optional(),
});
export type UpdatePreferencesRequest = z.infer<typeof updatePreferencesRequestSchema>;

/** Ley 21.719 Art. 11 supresión: every row this user owns, across every table, is deleted (the
 * `onDelete: Cascade` on every `userId` FK does the actual removal).
 * `keepHistory` is DEPRECATED and ignored (2026-10-14): the "keep an anonymized history" option
 * was removed — the history it kept still held account numbers, free text naming third parties
 * and a pattern that re-identifies a person, i.e. pseudonymized personal data with no legal basis
 * once the person asked to be deleted. Still accepted so a cached app keeps working during a
 * deploy; drop it once no client sends it. */
export const deleteAccountRequestSchema = z.object({
  password: z.string().min(1),
  keepHistory: z.boolean().optional(),
});
export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;

// ---- Account emails (specs/032) ----

/** The token from an email link. Loose on purpose: any malformed, unknown, expired or used token
 * gets the same `EMAIL_TOKEN_INVALID` from the server, never a format-specific validation error. */
export const emailLinkTokenSchema = z.string().trim().min(1).max(200);

/** `POST /auth/email/verify` (no session): confirms an address with its link's token. */
export const verifyEmailRequestSchema = z.object({ token: emailLinkTokenSchema });
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

/** `POST /auth/password/forgot` (no session). Same leniency as `loginRequestSchema`: the answer is
 * identical whatever the RUT, so a malformed one isn't singled out either. */
export const forgotPasswordRequestSchema = z.object({
  identifierValue: z.string().trim().min(1).max(20),
});
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

/** `POST /auth/password/reset` (no session). Same password rules as registration. */
export const resetPasswordRequestSchema = z.object({
  token: emailLinkTokenSchema,
  newPassword: z.string().min(8).max(200),
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

/** One address in the account's email list: the primary (receives email, recovers the password),
 * the pending one (a requested change awaiting its link) or history. */
export const userEmailStatusSchema = z.enum(["PRIMARY", "PENDING", "PAST"]);
export type UserEmailStatus = z.infer<typeof userEmailStatusSchema>;

export const userEmailSchema = z.object({
  id: rowId,
  address: z.string(),
  status: userEmailStatusSchema,
  verifiedAt: z.string().nullable(),
  createdAt: z.string(),
  replacedAt: z.string().nullable(),
});
export type UserEmail = z.infer<typeof userEmailSchema>;

/** `GET /auth/me/emails`: primary first, then the pending one, then history newest first. */
export const listUserEmailsResponseSchema = z.object({ items: z.array(userEmailSchema) });
export type ListUserEmailsResponse = z.infer<typeof listUserEmailsResponseSchema>;

/** `POST /auth/me/emails`: asks to change the email; the address stays pending until confirmed. */
export const requestEmailChangeSchema = z.object({ address: z.string().trim().email().max(254) });
export type RequestEmailChange = z.infer<typeof requestEmailChangeSchema>;

export const userEmailResponseSchema = z.object({ item: userEmailSchema });
export type UserEmailResponse = z.infer<typeof userEmailResponseSchema>;

// ---- MFA (specs/021) ----

/** The second-factor methods (specs/040): an authenticator app, or a code sent by email. */
export const mfaMethodSchema = z.enum(["totp", "email"]);
export type MfaMethod = z.infer<typeof mfaMethodSchema>;

/** `POST /auth/login`'s response shape. With MFA active, no session is issued yet — only a
 * `mfa_pending_token` cookie (set by the controller, not part of this body) — and `user` is
 * omitted entirely rather than sent partial/placeholder data. */
export const loginResponseSchema = z.discriminatedUnion("mfaRequired", [
  z.object({
    mfaRequired: z.literal(true),
    /** Which second factor to ask for (specs/040). Absent from an older API = the app. */
    mfaMethod: mfaMethodSchema.optional(),
    /** `email` only: whether a code was sent now (false = resend limit or email unavailable). */
    codeSent: z.boolean().optional(),
    /** `email` only, with `codeSent: false` by the limit: seconds until another can be sent. */
    retryAfterSeconds: z.number().int().min(0).optional(),
  }),
  z.object({ mfaRequired: z.literal(false), user: currentUserSchema }),
]);
export type LoginResponse = z.infer<typeof loginResponseSchema>;

/** Single field, either a 6-digit TOTP or an `XXXX-XXXX` recovery code — the server tells them
 * apart by format (FR-007), the client never chooses a path. Used both to confirm an enrollment
 * (TOTP only, in practice) and to complete a pending login's second factor. */
export const mfaCodeSchema = z.string().trim().min(6).max(20);

/** `POST /auth/me/mfa/enroll` (specs/040): which method to set up. Absent = the app (older
 * clients). With MFA already active this CHANGES the method and needs a recent step-up. */
export const startMfaEnrollmentRequestSchema = z.object({ method: mfaMethodSchema.optional() });
export type StartMfaEnrollmentRequest = z.infer<typeof startMfaEnrollmentRequestSchema>;

export const startMfaEnrollmentResponseSchema = z.union([
  z.object({
    /** Absent from an older API. */
    method: z.literal("totp").optional(),
    qrCodeDataUrl: z.string(),
    /** Plaintext secret, shown ONLY in this response, as the manual-entry alternative to
     * scanning the QR — never exposed again after enrollment is confirmed. */
    secret: z.string(),
  }),
  /** A code went to the confirmed email; confirming it activates (or switches to) email codes. */
  z.object({ method: z.literal("email"), codeSent: z.literal(true) }),
]);
export type StartMfaEnrollmentResponse = z.infer<typeof startMfaEnrollmentResponseSchema>;

export const confirmMfaEnrollmentRequestSchema = z.object({ code: mfaCodeSchema });
export type ConfirmMfaEnrollmentRequest = z.infer<typeof confirmMfaEnrollmentRequestSchema>;

export const confirmMfaEnrollmentResponseSchema = z.object({
  /** The 10 recovery codes, in plaintext, shown exactly once — never returned by any other
   * endpoint or response afterward. `null` when this confirmed a METHOD CHANGE (specs/040): the
   * existing codes are kept. */
  recoveryCodes: z.array(z.string()).nullable(),
});
export type ConfirmMfaEnrollmentResponse = z.infer<typeof confirmMfaEnrollmentResponseSchema>;

export const disableMfaRequestSchema = z.object({ password: z.string().min(1) });
export type DisableMfaRequest = z.infer<typeof disableMfaRequestSchema>;

export const verifyMfaLoginRequestSchema = z.object({
  code: mfaCodeSchema,
  /** Remember this browser for `TRUSTED_DEVICE_DAYS` (specs/040). */
  rememberDevice: z.boolean().optional().default(false),
});
export type VerifyMfaLoginRequest = z.input<typeof verifyMfaLoginRequestSchema>;

/** `POST /auth/login/mfa-resend` and `POST /auth/sessions/step-up/email-code` (specs/040). */
export const mfaCodeSentResponseSchema = z.object({ codeSent: z.literal(true) });
export type MfaCodeSentResponse = z.infer<typeof mfaCodeSentResponseSchema>;

/** `POST /auth/me/mfa/recovery-codes` (specs/040): 10 new codes, shown once; the old ones died. */
export const regenerateRecoveryCodesResponseSchema = z.object({
  recoveryCodes: z.array(z.string()).length(10),
});
export type RegenerateRecoveryCodesResponse = z.infer<typeof regenerateRecoveryCodesResponseSchema>;

/** A browser remembered to skip the second factor (specs/040). */
export const trustedDeviceSchema = z.object({
  id: z.string(),
  deviceLabel: z.string(),
  createdAt: z.string(),
  expiresAt: z.string(),
  lastUsedAt: z.string().nullable(),
  /** This browser's own `mfa_trusted` cookie points at it. */
  isCurrent: z.boolean(),
});
export type TrustedDevice = z.infer<typeof trustedDeviceSchema>;

export const listTrustedDevicesResponseSchema = z.object({ items: z.array(trustedDeviceSchema) });
export type ListTrustedDevicesResponse = z.infer<typeof listTrustedDevicesResponseSchema>;

// ---- Passkeys / WebAuthn (specs/022) ----

/** What the FIDO catalog says about a passkey's authenticator (specs/041): `verified` when its
 * attestation was verified against the catalog, `compromised` when that model was later (or
 * already) declared compromised — it no longer works —, `unverified` for every other passkey
 * (synced passkeys, no attestation, registered before). */
export const passkeyStatusSchema = z.enum(["unverified", "verified", "compromised"]);
export type PasskeyStatus = z.infer<typeof passkeyStatusSchema>;

/** Never exposes `credentialId`/`publicKey` — those are verification details, not UI data. */
export const passkeySchema = z.object({
  id: rowId,
  name: z.string(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
  /** Absent from an API before specs/041: read as `unverified`. */
  status: passkeyStatusSchema.optional(),
  /** The authenticator model per the FIDO catalog, only for a verified (or compromised) passkey. */
  authenticatorName: z.string().nullable().optional(),
  compromisedAt: z.string().nullable().optional(),
});

/** A passkey that can still sign in and confirm identity (specs/041). */
export function isPasskeyUsable(passkey: Pick<z.infer<typeof passkeySchema>, "status">): boolean {
  return passkey.status !== "compromised";
}

/** `POST /auth/me/passkeys/register-suggestion` (specs/041): the browser's registration response,
 * read only to suggest a name from the authenticator's model. Nothing is verified or saved. */
export const passkeyRegistrationSuggestionRequestSchema = z.object({ response: z.unknown() });
export type PasskeyRegistrationSuggestionRequest = z.infer<
  typeof passkeyRegistrationSuggestionRequestSchema
>;
export const passkeyRegistrationSuggestionResponseSchema = z.object({
  suggestedName: z.string().nullable(),
});
export type PasskeyRegistrationSuggestionResponse = z.infer<
  typeof passkeyRegistrationSuggestionResponseSchema
>;
export type Passkey = z.infer<typeof passkeySchema>;

/** The options object is whatever `@simplewebauthn/server` generates — its exact shape is fixed
 * by the WebAuthn standard, not by this contract; passed straight to
 * `navigator.credentials.create()`/`.get()` in the browser. */
export const startPasskeyRegistrationResponseSchema = z.object({ options: z.unknown() });
export type StartPasskeyRegistrationResponse = z.infer<
  typeof startPasskeyRegistrationResponseSchema
>;

/** `response` is `navigator.credentials.create()`'s own return value, serialized to JSON by the
 * frontend's own base64url helpers (never validated shape-wise here — the WebAuthn library does
 * that server-side). */
export const confirmPasskeyRegistrationRequestSchema = z.object({
  name: z.string().trim().min(1).max(60),
  response: z.unknown(),
});
export type ConfirmPasskeyRegistrationRequest = z.infer<
  typeof confirmPasskeyRegistrationRequestSchema
>;

export const listPasskeysResponseSchema = z.array(passkeySchema);
export type ListPasskeysResponse = z.infer<typeof listPasskeysResponseSchema>;

/** specs/025 — same validation as the name chosen at registration time. */
export const renamePasskeyRequestSchema = z.object({
  name: z.string().trim().min(1).max(60),
});
export type RenamePasskeyRequest = z.infer<typeof renamePasskeyRequestSchema>;

/** `identifierValue` (the titular's RUT, same login credential as password login) omitted =
 * discoverable/"usernameless" login: the browser offers any resident passkey for this site on
 * its own, with nothing typed. */
export const startPasskeyLoginRequestSchema = z.object({
  identifierValue: z.string().trim().min(1).max(20).optional(),
});
export type StartPasskeyLoginRequest = z.infer<typeof startPasskeyLoginRequestSchema>;

/** Always the same shape whether or not the email has any passkeys (FR-005a, no
 * user-enumeration) — `options.allowCredentials` is simply empty in that case. */
export const startPasskeyLoginResponseSchema = z.object({ options: z.unknown() });
export type StartPasskeyLoginResponse = z.infer<typeof startPasskeyLoginResponseSchema>;

export const verifyPasskeyLoginRequestSchema = z.object({
  response: z.unknown(),
});
export type VerifyPasskeyLoginRequest = z.infer<typeof verifyPasskeyLoginRequestSchema>;

// ---- Sessions / devices (specs/023) ----

/** `isCurrent` is never stored — it's derived per-request by comparing each row against
 * the `sid` of the access token making the call (data-model.md). */
export const sessionSchema = z.object({
  id: rowId,
  deviceLabel: z.string().nullable(),
  country: z.string().nullable(),
  /** Best-effort, less reliable than `country` (carrier NAT/mobile often resolves to
   * the ISP's own city) — shown as an extra detail, never load-bearing. */
  city: z.string().nullable(),
  createdAt: z.string(),
  lastUsedAt: z.string(),
  /** `null` = open/active. Set once a session stops being usable (explicit close,
   * revoke-others, logout, or natural time expiry) — a closed session stays visible,
   * marked as such, for a retention window before it's purged for good
   * (amendment 2026-09-19, supersedes the original no-history design). */
  closedAt: z.string().nullable(),
  isCurrent: z.boolean(),
});
export type Session = z.infer<typeof sessionSchema>;

export const listSessionsResponseSchema = z.array(sessionSchema);
export type ListSessionsResponse = z.infer<typeof listSessionsResponseSchema>;

// ---- Step-up before closing sessions (2026-09-25) ----

/** How long a step-up verification lets the session that did it close other sessions. */
export const STEP_UP_WINDOW_MINUTES = 5;

export const stepUpMethodSchema = z.enum(["totp", "email", "passkey", "password"]);
export type StepUpMethod = z.infer<typeof stepUpMethodSchema>;

/** Which methods may verify a step-up: a second factor when the user has one (TOTP and/or a
 * passkey — then the password alone is NOT enough), the password only when they have neither.
 * Shared by the API (which enforces it) and the web (which offers exactly these). */
export function stepUpMethodsFor(input: {
  /** The account's second factor (specs/040); wins over `mfaEnabled` when given. */
  mfaMethod?: MfaMethod | null;
  /** Older callers: MFA on = the authenticator app. */
  mfaEnabled?: boolean;
  passkeyCount: number;
}): StepUpMethod[] {
  const methods: StepUpMethod[] = [];
  const method = input.mfaMethod ?? (input.mfaEnabled ? "totp" : null);
  if (method) methods.push(method);
  if (input.passkeyCount > 0) methods.push("passkey");
  return methods.length > 0 ? methods : ["password"];
}

/** `POST /auth/sessions/step-up` — TOTP code or password. A passkey goes through its own
 * two-step ceremony (`/step-up/passkey-options` → `/step-up/passkey-verify`). */
export const stepUpRequestSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("totp"),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  }),
  /** The code `POST /auth/sessions/step-up/email-code` just sent (specs/040). */
  z.object({
    method: z.literal("email"),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  }),
  z.object({ method: z.literal("password"), password: z.string().min(1) }),
]);
export type StepUpRequest = z.infer<typeof stepUpRequestSchema>;

export const stepUpResponseSchema = z.object({
  /** ISO instant until which this session may close others without verifying again. */
  verifiedUntil: z.string(),
});
export type StepUpResponse = z.infer<typeof stepUpResponseSchema>;
