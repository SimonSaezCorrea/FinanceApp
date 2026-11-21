import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";

import { auth } from "@finance/contracts";

import { ACCESS_COOKIE, JwtAuthGuard, REFRESH_COOKIE } from "../../../infra/auth/jwt-auth.guard";
import { CurrentUser, type AuthUser } from "../../../infra/auth/current-user.decorator";
import { claimOnce, releaseClaim } from "../../../infra/auth/one-time-claims";
import { requiresSecureCookies } from "../../../infra/config/origins.config";
import { ZodParamsPipe } from "../../../infra/http/zod-params.pipe";
import { ZodValidationPipe } from "../../../infra/http/zod-validation.pipe";
import { RateLimit, RateLimitGuard } from "../../../infra/http/rate-limit";
import { ChangePasswordCommand } from "../application/commands/change-password.command";
import { CloseSessionCommand } from "../application/commands/close-session.command";
import { ConfirmMfaEnrollmentCommand } from "../application/commands/confirm-mfa-enrollment.command";
import { ConfirmPasskeyRegistrationCommand } from "../application/commands/confirm-passkey-registration.command";
import { DeleteAccountCommand } from "../application/commands/delete-account.command";
import { DisableMfaCommand } from "../application/commands/disable-mfa.command";
import type { LoginResult } from "../application/commands/login.handler";
import { LoginCommand } from "../application/commands/login.command";
import { LogoutCommand } from "../application/commands/logout.command";
import type { AuthResult } from "../application/commands/register.handler";
import { RefreshTokenCommand } from "../application/commands/refresh-token.command";
import { RegisterCommand } from "../application/commands/register.command";
import { RemovePasskeyCommand } from "../application/commands/remove-passkey.command";
import { RenamePasskeyCommand } from "../application/commands/rename-passkey.command";
import { RevokeOtherSessionsCommand } from "../application/commands/revoke-other-sessions.command";
import { RegenerateRecoveryCodesCommand } from "../application/commands/regenerate-recovery-codes.command";
import { ResendMfaLoginCodeCommand } from "../application/commands/resend-mfa-login-code.command";
import { SendStepUpEmailCodeCommand } from "../application/commands/send-step-up-email-code.command";
import { StartMfaEnrollmentCommand } from "../application/commands/start-mfa-enrollment.command";
import type { StartPasskeyLoginResult } from "../application/commands/start-passkey-login.handler";
import { StartPasskeyLoginCommand } from "../application/commands/start-passkey-login.command";
import { StartPasskeyRegistrationCommand } from "../application/commands/start-passkey-registration.command";
import { StartStepUpPasskeyCommand } from "../application/commands/start-step-up-passkey.command";
import { UpdatePreferencesCommand } from "../application/commands/update-preferences.command";
import { UpdateProfileCommand } from "../application/commands/update-profile.command";
import { VerifyMfaLoginCommand } from "../application/commands/verify-mfa-login.command";
import { VerifyPasskeyLoginCommand } from "../application/commands/verify-passkey-login.command";
import { VerifyStepUpPasskeyCommand } from "../application/commands/verify-step-up-passkey.command";
import { VerifyStepUpCommand } from "../application/commands/verify-step-up.command";
import { CloseOnboardingCommand } from "../application/commands/close-onboarding.command";
import { MarkReleaseNotesSeenCommand } from "../application/commands/mark-release-notes-seen.command";
import { MarkHelpSeenCommand } from "../application/commands/mark-help-seen.command";
import { ForgotPasswordCommand } from "../application/commands/forgot-password.command";
import { RemoveUserEmailCommand } from "../application/commands/remove-user-email.command";
import { RequestEmailChangeCommand } from "../application/commands/request-email-change.command";
import { ResendVerificationCommand } from "../application/commands/resend-verification.command";
import { ResetPasswordCommand } from "../application/commands/reset-password.command";
import { VerifyEmailCommand } from "../application/commands/verify-email.command";
import { ListUserEmailsQuery } from "../application/queries/list-user-emails.query";
import { userEmailIdParamsSchema } from "./dto/user-email-id.params";
import { MfaPendingTokenInvalidError, PasskeyChallengeInvalidError } from "../domain/errors";
import { PasskeyChallengeToken } from "../application/passkey-challenge-token";
import { TokenIssuer, type TokenPair } from "../application/token-issuer";
import { GetMeQuery } from "../application/queries/get-me.query";
import { GetSessionStatusQuery } from "../application/queries/get-session-status.query";
import { ListConsentsQuery } from "../application/queries/list-consents.query";
import { ListPasskeysQuery } from "../application/queries/list-passkeys.query";
import { ListSessionsQuery } from "../application/queries/list-sessions.query";
import { passkeyIdParamsSchema } from "./dto/passkey-id.params";
import { sessionIdParamsSchema } from "./dto/session-id.params";
import { RemoveTrustedDeviceCommand } from "../application/commands/remove-trusted-device.command";
import { ListTrustedDevicesQuery } from "../application/queries/list-trusted-devices.query";
import { SuggestPasskeyNameQuery } from "../application/queries/suggest-passkey-name.query";
import type { VerifyMfaLoginResult } from "../application/commands/verify-mfa-login.handler";
import {
  TRUSTED_DEVICE_COOKIE,
  TRUSTED_DEVICE_COOKIE_MAX_AGE_MS,
  TRUSTED_DEVICE_COOKIE_PATH,
} from "../application/trusted-device-cookie";
import {
  LOGIN_DEVICE_COOKIE,
  LOGIN_DEVICE_COOKIE_MAX_AGE_MS,
  LOGIN_DEVICE_COOKIE_PATH,
} from "../application/login-device";

const MFA_PENDING_COOKIE = "mfa_pending_token";
const MFA_PENDING_COOKIE_MAX_AGE_MS = 5 * 60 * 1000;
const PASSKEY_CHALLENGE_COOKIE = "passkey_challenge_token";
const PASSKEY_CHALLENGE_COOKIE_MAX_AGE_MS = 5 * 60 * 1000;
/** Its own cookie, apart from the login ceremony's, so the two can never clobber each other. */
const STEP_UP_CHALLENGE_COOKIE = "step_up_challenge_token";

function parseDurationMs(s: string): number {
  const match = /^(\d+)([smhd])$/.exec(s);
  if (!match?.[1] || !match[2]) {
    throw new Error(`Invalid token duration format: "${s}". Use a number followed by s/m/h/d.`);
  }
  const n = Number.parseInt(match[1], 10);
  const units: Record<string, number> = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return n * (units[match[2]] ?? 0);
}

/**
 * Facade (FR-012): translates each HTTP request into a command/query and
 * dispatches it via `CommandBus`/`QueryBus` — never constructs an aggregate,
 * never calls a repository, never contains a business-rule `if`. Cookie
 * setting stays a presentation-layer concern (an HTTP response detail), same
 * as `accounts`' Facade owning its own response shaping.
 */
@Controller("auth")
export class AuthController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly config: ConfigService,
    private readonly tokenIssuer: TokenIssuer,
    private readonly passkeyChallenge: PasskeyChallengeToken,
  ) {}

  @Post("register")
  @UseGuards(RateLimitGuard)
  @RateLimit("authEmail")
  async register(
    @Req() req: Request,
    @Body(new ZodValidationPipe(auth.registerRequestSchema)) body: auth.RegisterRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.CurrentUser> {
    const { tokens, user, loginDeviceToken } = await this.commandBus.execute<
      RegisterCommand,
      AuthResult
    >(new RegisterCommand(body, this.deviceFrom(req)));
    this.setAuthCookies(res, tokens);
    this.setLoginDeviceCookie(res, loginDeviceToken);
    return user;
  }

  @Post("login")
  @UseGuards(RateLimitGuard)
  @RateLimit("authAttempt")
  @HttpCode(200)
  async login(
    @Req() req: Request,
    @Body(new ZodValidationPipe(auth.loginRequestSchema)) body: auth.LoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.LoginResponse> {
    const result = await this.commandBus.execute<LoginCommand, LoginResult>(
      new LoginCommand(
        body,
        this.deviceFrom(req),
        this.trustedDeviceToken(req),
        this.loginDeviceToken(req),
      ),
    );
    if (result.mfaRequired) {
      res.cookie(MFA_PENDING_COOKIE, result.mfaPendingToken, {
        ...this.cookieBase(),
        maxAge: MFA_PENDING_COOKIE_MAX_AGE_MS,
      });
      return {
        mfaRequired: true,
        mfaMethod: result.mfaMethod,
        ...(result.codeSent !== undefined ? { codeSent: result.codeSent } : {}),
        ...(result.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: result.retryAfterSeconds }
          : {}),
      };
    }
    this.setAuthCookies(res, result.tokens);
    this.setLoginDeviceCookie(res, result.loginDeviceToken);
    return { mfaRequired: false, user: result.user };
  }

  /** "Reenviar código" while signing in with the email method (specs/040). */
  @Post("login/mfa-resend")
  @UseGuards(RateLimitGuard)
  @RateLimit("authEmail")
  @HttpCode(200)
  resendMfaLoginCode(@Req() req: Request): Promise<auth.MfaCodeSentResponse> {
    const pendingToken = (req.cookies as Record<string, string> | undefined)?.[MFA_PENDING_COOKIE];
    const { sub: userId } = this.tokenIssuer.verifyMfaPending(pendingToken ?? "");
    return this.commandBus.execute(new ResendMfaLoginCodeCommand(userId));
  }

  @Post("login/mfa-verify")
  @UseGuards(RateLimitGuard)
  @RateLimit("authAttempt")
  @HttpCode(200)
  async verifyMfaLogin(
    @Req() req: Request,
    @Body(new ZodValidationPipe(auth.verifyMfaLoginRequestSchema)) body: auth.VerifyMfaLoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: auth.CurrentUser }> {
    const pendingToken = (req.cookies as Record<string, string> | undefined)?.[MFA_PENDING_COOKIE];
    const pending = this.tokenIssuer.verifyMfaPending(pendingToken ?? "");
    const userId = pending.sub;
    // Single-use once it signs someone in (security run-3): claimed for the attempt, given back
    // when the attempt fails (a mistyped code can be tried again within the token's 5 minutes).
    const claim = pending.jti ? `mfa-pending:${pending.jti}` : null;
    if (claim && !claimOnce(claim, pending.expiresAtMs)) throw new MfaPendingTokenInvalidError();
    let result: VerifyMfaLoginResult;
    try {
      result = await this.commandBus.execute<VerifyMfaLoginCommand, VerifyMfaLoginResult>(
        new VerifyMfaLoginCommand(userId, body, this.deviceFrom(req)),
      );
    } catch (error) {
      if (claim) releaseClaim(claim);
      throw error;
    }
    const { tokens, user, trustedDeviceToken, loginDeviceToken } = result;
    res.clearCookie(MFA_PENDING_COOKIE, this.cookieBase());
    this.setAuthCookies(res, tokens);
    this.setLoginDeviceCookie(res, loginDeviceToken);
    if (trustedDeviceToken) {
      // Flags written out, not spread from cookieBase(): CodeQL doesn't follow the spread.
      res.cookie(TRUSTED_DEVICE_COOKIE, trustedDeviceToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: requiresSecureCookies(this.config),
        path: TRUSTED_DEVICE_COOKIE_PATH,
        maxAge: TRUSTED_DEVICE_COOKIE_MAX_AGE_MS,
      });
    }
    return { user };
  }

  @Post("login/passkey-options")
  @UseGuards(RateLimitGuard)
  @RateLimit("authAttempt")
  @HttpCode(200)
  async startPasskeyLogin(
    @Body(new ZodValidationPipe(auth.startPasskeyLoginRequestSchema))
    body: auth.StartPasskeyLoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.StartPasskeyLoginResponse> {
    const { options, userId, discoverable } = await this.commandBus.execute<
      StartPasskeyLoginCommand,
      StartPasskeyLoginResult
    >(new StartPasskeyLoginCommand(body.identifierValue));
    const challenge = (options as { challenge: string }).challenge;
    res.cookie(
      PASSKEY_CHALLENGE_COOKIE,
      this.passkeyChallenge.issue({ challenge, userId, discoverable }, "login"),
      { ...this.cookieBase(), maxAge: PASSKEY_CHALLENGE_COOKIE_MAX_AGE_MS },
    );
    return { options };
  }

  @Post("login/passkey-verify")
  @UseGuards(RateLimitGuard)
  @RateLimit("authAttempt")
  @HttpCode(200)
  async verifyPasskeyLogin(
    @Req() req: Request,
    @Body(new ZodValidationPipe(auth.verifyPasskeyLoginRequestSchema))
    body: auth.VerifyPasskeyLoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: auth.CurrentUser }> {
    const cookieToken = (req.cookies as Record<string, string> | undefined)?.[
      PASSKEY_CHALLENGE_COOKIE
    ];
    const { challenge, userId, discoverable } = this.passkeyChallenge.verify(
      cookieToken ?? "",
      "login",
    );
    const { tokens, user, loginDeviceToken } = await this.commandBus.execute<
      VerifyPasskeyLoginCommand,
      AuthResult
    >(
      new VerifyPasskeyLoginCommand(
        body.response,
        challenge,
        userId,
        discoverable,
        this.deviceFrom(req),
      ),
    );
    res.clearCookie(PASSKEY_CHALLENGE_COOKIE, this.cookieBase());
    this.setAuthCookies(res, tokens);
    this.setLoginDeviceCookie(res, loginDeviceToken);
    return { user };
  }

  @Post("refresh")
  @UseGuards(RateLimitGuard)
  @RateLimit("sessionCheck")
  @HttpCode(204)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    const tokens = await this.commandBus.execute<RefreshTokenCommand, TokenPair>(
      new RefreshTokenCommand(token),
    );
    this.setAuthCookies(res, tokens);
  }

  @Post("logout")
  @UseGuards(RateLimitGuard)
  @RateLimit("sessionCheck")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    await this.commandBus.execute<LogoutCommand, void>(new LogoutCommand(token));
    res.clearCookie(ACCESS_COOKIE, this.cookieBase());
    res.clearCookie(REFRESH_COOKIE, this.cookieBase());
  }

  /** Whether this browser holds a live session, as a 200 `{ signedIn }` instead of a 401 (spec
   * 031): the public site asks on every page to offer "Ir a la app". No auth guard on purpose. */
  @Get("session")
  @UseGuards(RateLimitGuard)
  @RateLimit("sessionCheck")
  session(@Req() req: Request): Promise<auth.SessionStatus> {
    const cookies = req.cookies as Record<string, string> | undefined;
    return this.queryBus.execute(
      new GetSessionStatusQuery(cookies?.[ACCESS_COOKIE], cookies?.[REFRESH_COOKIE]),
    );
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser): Promise<auth.CurrentUser> {
    return this.queryBus.execute(new GetMeQuery(user.id));
  }

  @Patch("me")
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.updateProfileRequestSchema)) body: auth.UpdateProfileRequest,
  ): Promise<auth.CurrentUser> {
    return this.commandBus.execute(new UpdateProfileCommand(user.id, body, user.sessionId));
  }

  @Post("me/password")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit("sessionPassword")
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.changePasswordRequestSchema)) body: auth.ChangePasswordRequest,
  ): Promise<void> {
    return this.commandBus.execute(new ChangePasswordCommand(user.id, body, user.sessionId));
  }

  @Patch("me/preferences")
  @UseGuards(JwtAuthGuard)
  updatePreferences(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.updatePreferencesRequestSchema))
    body: auth.UpdatePreferencesRequest,
  ): Promise<auth.CurrentUser> {
    return this.commandBus.execute(new UpdatePreferencesCommand(user.id, body));
  }

  @Post("me/mfa/enroll")
  @UseGuards(JwtAuthGuard)
  startMfaEnrollment(
    @CurrentUser() user: AuthUser,
    // Optional: older clients POST with no body (= the app).
    @Body(new ZodValidationPipe(auth.startMfaEnrollmentRequestSchema.optional()))
    body: auth.StartMfaEnrollmentRequest | undefined,
  ): Promise<auth.StartMfaEnrollmentResponse> {
    return this.commandBus.execute(
      new StartMfaEnrollmentCommand(user.id, body ?? {}, user.sessionId),
    );
  }

  @Post("me/mfa/confirm")
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit("mfaEnrollment")
  confirmMfaEnrollment(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.confirmMfaEnrollmentRequestSchema))
    body: auth.ConfirmMfaEnrollmentRequest,
  ): Promise<auth.ConfirmMfaEnrollmentResponse> {
    return this.commandBus.execute(new ConfirmMfaEnrollmentCommand(user.id, body, user.sessionId));
  }

  /** New recovery codes (specs/040 US1): spends the session's recent step-up; shown once. */
  @Post("me/mfa/recovery-codes")
  @UseGuards(JwtAuthGuard)
  regenerateRecoveryCodes(
    @CurrentUser() user: AuthUser,
  ): Promise<auth.RegenerateRecoveryCodesResponse> {
    return this.commandBus.execute(new RegenerateRecoveryCodesCommand(user.id, user.sessionId));
  }

  /** Browsers that skip the second factor (specs/040 US2); `isCurrent` marks this one. */
  @Get("me/mfa/trusted-devices")
  @UseGuards(JwtAuthGuard)
  listTrustedDevices(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ): Promise<auth.ListTrustedDevicesResponse> {
    return this.queryBus.execute(
      new ListTrustedDevicesQuery(user.id, this.trustedDeviceToken(req)),
    );
  }

  @Delete("me/mfa/trusted-devices/:id")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  removeTrustedDevice(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(sessionIdParamsSchema)) params: { id: string },
  ): Promise<void> {
    return this.commandBus.execute(new RemoveTrustedDeviceCommand(user.id, params.id));
  }

  @Post("me/mfa/disable")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit("sessionPassword")
  disableMfa(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.disableMfaRequestSchema)) body: auth.DisableMfaRequest,
  ): Promise<void> {
    return this.commandBus.execute(new DisableMfaCommand(user.id, body, user.sessionId));
  }

  @Post("me/passkeys/register-options")
  @UseGuards(JwtAuthGuard)
  async startPasskeyRegistration(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.StartPasskeyRegistrationResponse> {
    const { options } = await this.commandBus.execute<
      StartPasskeyRegistrationCommand,
      auth.StartPasskeyRegistrationResponse
    >(new StartPasskeyRegistrationCommand(user.id, user.sessionId));
    const challenge = (options as { challenge: string }).challenge;
    res.cookie(
      PASSKEY_CHALLENGE_COOKIE,
      this.passkeyChallenge.issue({ challenge, userId: user.id, discoverable: false }, "register"),
      { ...this.cookieBase(), maxAge: PASSKEY_CHALLENGE_COOKIE_MAX_AGE_MS },
    );
    return { options };
  }

  /** A name for the passkey being registered, from its model (specs/041). Reads only. */
  @Post("me/passkeys/register-suggestion")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  suggestPasskeyName(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.passkeyRegistrationSuggestionRequestSchema))
    body: auth.PasskeyRegistrationSuggestionRequest,
  ): Promise<auth.PasskeyRegistrationSuggestionResponse> {
    return this.queryBus.execute(new SuggestPasskeyNameQuery(user.id, body.response));
  }

  @Post("me/passkeys/register-verify")
  @UseGuards(JwtAuthGuard)
  async confirmPasskeyRegistration(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Body(new ZodValidationPipe(auth.confirmPasskeyRegistrationRequestSchema))
    body: auth.ConfirmPasskeyRegistrationRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.Passkey> {
    const cookieToken = (req.cookies as Record<string, string> | undefined)?.[
      PASSKEY_CHALLENGE_COOKIE
    ];
    const { challenge, userId } = this.passkeyChallenge.verify(cookieToken ?? "", "register");
    if (userId !== user.id) {
      res.clearCookie(PASSKEY_CHALLENGE_COOKIE, this.cookieBase());
      throw new PasskeyChallengeInvalidError();
    }
    const created = await this.commandBus.execute<ConfirmPasskeyRegistrationCommand, auth.Passkey>(
      new ConfirmPasskeyRegistrationCommand(
        user.id,
        body.name,
        body.response,
        challenge,
        user.sessionId,
      ),
    );
    res.clearCookie(PASSKEY_CHALLENGE_COOKIE, this.cookieBase());
    return created;
  }

  @Get("me/consents")
  @UseGuards(JwtAuthGuard)
  listConsents(@CurrentUser() user: AuthUser): Promise<auth.ListConsentsResponse> {
    return this.queryBus.execute(new ListConsentsQuery(user.id));
  }

  @Get("me/passkeys")
  @UseGuards(JwtAuthGuard)
  listPasskeys(@CurrentUser() user: AuthUser): Promise<auth.ListPasskeysResponse> {
    return this.queryBus.execute(new ListPasskeysQuery(user.id));
  }

  @Delete("me/passkeys/:id")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  removePasskey(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(passkeyIdParamsSchema)) params: { id: string },
  ): Promise<void> {
    return this.commandBus.execute(new RemovePasskeyCommand(user.id, params.id, user.sessionId));
  }

  @Patch("me/passkeys/:id")
  @UseGuards(JwtAuthGuard)
  renamePasskey(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(passkeyIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(auth.renamePasskeyRequestSchema)) body: auth.RenamePasskeyRequest,
  ): Promise<auth.Passkey> {
    return this.commandBus.execute(new RenamePasskeyCommand(user.id, params.id, body.name));
  }

  @Get("sessions")
  @UseGuards(JwtAuthGuard)
  listSessions(@CurrentUser() user: AuthUser): Promise<auth.ListSessionsResponse> {
    return this.queryBus.execute(new ListSessionsQuery(user.id, user.sessionId));
  }

  @Delete("sessions/:id")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  closeSession(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(sessionIdParamsSchema)) params: { id: string },
  ): Promise<void> {
    return this.commandBus.execute(new CloseSessionCommand(user.id, params.id, user.sessionId));
  }

  @Post("sessions/revoke-others")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  revokeOtherSessions(@CurrentUser() user: AuthUser): Promise<void> {
    return this.commandBus.execute(new RevokeOtherSessionsCommand(user.id, user.sessionId));
  }

  /** Step-up before closing sessions (2026-09-25): TOTP code or password (password only when the
   * user has neither TOTP nor a passkey). Stamps the caller's own session. */
  @Post("sessions/step-up")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit("sessionPassword")
  verifyStepUp(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.stepUpRequestSchema)) body: auth.StepUpRequest,
  ): Promise<auth.StepUpResponse> {
    return this.commandBus.execute(new VerifyStepUpCommand(user.id, user.sessionId, body));
  }

  /** Sends a step-up code to the confirmed email (specs/040, email method). */
  @Post("sessions/step-up/email-code")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  sendStepUpEmailCode(@CurrentUser() user: AuthUser): Promise<auth.MfaCodeSentResponse> {
    return this.commandBus.execute(new SendStepUpEmailCodeCommand(user.id));
  }

  @Post("sessions/step-up/passkey-options")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async startStepUpPasskey(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.StartPasskeyLoginResponse> {
    const options = await this.commandBus.execute<StartStepUpPasskeyCommand, { challenge: string }>(
      new StartStepUpPasskeyCommand(user.id),
    );
    res.cookie(
      STEP_UP_CHALLENGE_COOKIE,
      this.passkeyChallenge.issue(
        { challenge: options.challenge, userId: user.id, discoverable: false },
        "step-up",
      ),
      { ...this.cookieBase(), maxAge: PASSKEY_CHALLENGE_COOKIE_MAX_AGE_MS },
    );
    return { options };
  }

  @Post("sessions/step-up/passkey-verify")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async verifyStepUpPasskey(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Body(new ZodValidationPipe(auth.verifyPasskeyLoginRequestSchema))
    body: auth.VerifyPasskeyLoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<auth.StepUpResponse> {
    const cookieToken = (req.cookies as Record<string, string> | undefined)?.[
      STEP_UP_CHALLENGE_COOKIE
    ];
    const { challenge, userId } = this.passkeyChallenge.verify(cookieToken ?? "", "step-up");
    res.clearCookie(STEP_UP_CHALLENGE_COOKIE, this.cookieBase());
    return this.commandBus.execute(
      new VerifyStepUpPasskeyCommand(user.id, user.sessionId, body.response, challenge, userId),
    );
  }

  @Post("me/delete-account")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit("sessionPassword")
  async deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.deleteAccountRequestSchema)) body: auth.DeleteAccountRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteAccountCommand(user.id, body, user.sessionId));
    res.clearCookie(ACCESS_COOKIE, this.cookieBase());
    res.clearCookie(REFRESH_COOKIE, this.cookieBase());
  }

  /** The first-steps guide was finished or closed: it never shows again, on any device. */
  @Post("me/onboarding/close")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  closeOnboarding(@CurrentUser() user: AuthUser): Promise<void> {
    return this.commandBus.execute(new CloseOnboardingCommand(user.id));
  }

  /** Novedades (spec 038): the person saw up to `version`; the dot goes away on every device. */
  @Post("me/release-notes/seen")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  markReleaseNotesSeen(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.markReleaseNotesSeenRequestSchema))
    body: auth.MarkReleaseNotesSeenRequest,
  ): Promise<void> {
    return this.commandBus.execute(new MarkReleaseNotesSeenCommand(user.id, body.version));
  }

  /** Usage guide (spec 043): the person opened a section's guide; its dot goes away everywhere. */
  @Post("me/help/seen")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  markHelpSeen(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.markHelpSeenRequestSchema))
    body: auth.MarkHelpSeenRequest,
  ): Promise<void> {
    return this.commandBus.execute(new MarkHelpSeenCommand(user.id, body.section));
  }

  // --- Account emails (specs/032) -------------------------------------------------------------

  /** Public: the link in "Confirma tu correo" lands on the site, which posts its token here. */
  @Post("email/verify")
  @UseGuards(RateLimitGuard)
  @RateLimit("authAttempt")
  @HttpCode(200)
  async verifyEmail(
    @Body(new ZodValidationPipe(auth.verifyEmailRequestSchema)) body: auth.VerifyEmailRequest,
  ): Promise<{ verified: true }> {
    await this.commandBus.execute(new VerifyEmailCommand(body.token));
    return { verified: true };
  }

  @Post("email/verification")
  @HttpCode(202)
  @UseGuards(JwtAuthGuard)
  async resendVerification(@CurrentUser() user: AuthUser): Promise<Record<string, never>> {
    await this.commandBus.execute(new ResendVerificationCommand(user.id));
    return {};
  }

  @Get("me/emails")
  @UseGuards(JwtAuthGuard)
  listEmails(@CurrentUser() user: AuthUser): Promise<auth.ListUserEmailsResponse> {
    return this.queryBus.execute(new ListUserEmailsQuery(user.id));
  }

  @Post("me/emails")
  @UseGuards(JwtAuthGuard)
  async requestEmailChange(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(auth.requestEmailChangeSchema)) body: auth.RequestEmailChange,
  ): Promise<auth.UserEmailResponse> {
    const item: auth.UserEmail = await this.commandBus.execute(
      new RequestEmailChangeCommand(user.id, body.address, user.sessionId),
    );
    return { item };
  }

  @Delete("me/emails/:id")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  removeEmail(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(userEmailIdParamsSchema)) params: { id: string },
  ): Promise<void> {
    return this.commandBus.execute(new RemoveUserEmailCommand(user.id, params.id, user.sessionId));
  }

  /** Public, and always the same answer whether or not the RUT exists (research.md R9). */
  @Post("password/forgot")
  @UseGuards(RateLimitGuard)
  @RateLimit("authEmail")
  @HttpCode(202)
  async forgotPassword(
    @Body(new ZodValidationPipe(auth.forgotPasswordRequestSchema))
    body: auth.ForgotPasswordRequest,
  ): Promise<Record<string, never>> {
    await this.commandBus.execute(new ForgotPasswordCommand(body.identifierValue));
    return {};
  }

  @Post("password/reset")
  @UseGuards(RateLimitGuard)
  @RateLimit("authAttempt")
  @HttpCode(200)
  async resetPassword(
    @Body(new ZodValidationPipe(auth.resetPasswordRequestSchema)) body: auth.ResetPasswordRequest,
  ): Promise<Record<string, never>> {
    await this.commandBus.execute(new ResetPasswordCommand(body.token, body.newPassword));
    return {};
  }

  /** Extracts what a session's `deviceLabel`/`country` are later derived from — the only
   * point this Facade reads `req.headers`/`req.ip` for anything beyond cookies. */
  private deviceFrom(req: Request): { userAgent?: string; ip?: string } {
    return { userAgent: req.headers["user-agent"], ip: req.ip };
  }

  /** This browser's remembered-device token, if it has one (specs/040). */
  private trustedDeviceToken(req: Request): string | undefined {
    const value = (req.cookies as Record<string, string> | undefined)?.[TRUSTED_DEVICE_COOKIE];
    return typeof value === "string" && value.length > 0 ? value : undefined;
  }

  /** This browser's "signed in here before" token, if it has one (security run-3). */
  private loginDeviceToken(req: Request): string | undefined {
    const value = (req.cookies as Record<string, string> | undefined)?.[LOGIN_DEVICE_COOKIE];
    return typeof value === "string" && value.length > 0 ? value : undefined;
  }

  /** After a completed sign-in: this browser is now one the account's lockout never holds back
   * for someone else's failures (security run-3). Renewed on each sign-in. */
  private setLoginDeviceCookie(res: Response, token: string | undefined): void {
    if (!token) return;
    // Flags written out, not spread from cookieBase(): CodeQL doesn't follow the spread.
    res.cookie(LOGIN_DEVICE_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: requiresSecureCookies(this.config),
      path: LOGIN_DEVICE_COOKIE_PATH,
      maxAge: LOGIN_DEVICE_COOKIE_MAX_AGE_MS,
    });
  }

  /** Every auth cookie: never readable from JavaScript, and `Secure` everywhere except a purely
   * local `http://localhost` setup (`requiresSecureCookies`) — not tied to `NODE_ENV`, so a
   * deployment that forgets to set it still sends them over HTTPS only. */
  private cookieBase() {
    return {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: requiresSecureCookies(this.config),
      path: "/",
    };
  }

  private setAuthCookies(res: Response, tokens: TokenPair): void {
    const accessMs = parseDurationMs(this.config.get<string>("JWT_ACCESS_EXPIRES") ?? "15m");
    const refreshMs = parseDurationMs(this.config.get<string>("JWT_REFRESH_EXPIRES") ?? "7d");
    res.cookie(ACCESS_COOKIE, tokens.accessToken, {
      ...this.cookieBase(),
      maxAge: accessMs,
    });
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.cookieBase(),
      maxAge: refreshMs,
    });
  }
}
