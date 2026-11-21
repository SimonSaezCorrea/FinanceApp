import { Module } from "@nestjs/common";
import { CqrsModule } from "@nestjs/cqrs";
import { JwtModule } from "@nestjs/jwt";

import { JwtAuthGuard } from "../../infra/auth/jwt-auth.guard";
import { AccountDeletionLogDataModule } from "../account-deletion-log/account-deletion-log.data.module";
import { BankAccountDataModule } from "../bank-account/bank-account.data.module";
import { AccountCreditLimitDataModule } from "../account-credit-limit/account-credit-limit.data.module";
import { CardLimitDataModule } from "../card-limit/card-limit.data.module";
import { ConsentRecordDataModule } from "../consent-record/consent-record.data.module";
import { SupportMessageDataModule } from "../support-message/support-message.data.module";
import { CountryDataModule } from "../country/country.data.module";
import { DebtDataModule } from "../debt/debt.data.module";
import { InstallmentPlanDataModule } from "../installment-plan/installment-plan.data.module";
import { IpGeolocationCacheDataModule } from "../ip-geolocation-cache/ip-geolocation-cache.data.module";
import { MfaRecoveryCodeDataModule } from "../mfa-recovery-code/mfa-recovery-code.data.module";
import { PasskeyDataModule } from "../passkey/passkey.data.module";
import { RecurringExpenseDataModule } from "../recurring-expense/recurring-expense.data.module";
import { SavingsEntryDataModule } from "../savings-entry/savings-entry.data.module";
import { SavingsGoalDataModule } from "../savings-goal/savings-goal.data.module";
import { SessionDataModule } from "../session/session.data.module";
import { TrustedDeviceDataModule } from "../trusted-device/trusted-device.data.module";
import { TransactionDataModule } from "../transaction/transaction.data.module";
import { EmailTokenDataModule } from "../email-token/email-token.data.module";
import { UserEmailDataModule } from "../user-email/user-email.data.module";
import { AccountEmailService } from "./application/account-emails";
import { MfaCodeService } from "./application/mfa-code-service";
import { EmailMfaCodeSender, MFA_CODE_SENDER } from "./application/mfa-code-sender";
import { ResendMfaLoginCodeHandler } from "./application/commands/resend-mfa-login-code.handler";
import { SendStepUpEmailCodeHandler } from "./application/commands/send-step-up-email-code.handler";
import { PurgeStaleMfaCodesHandler } from "./application/commands/purge-stale-mfa-codes.handler";
import { MfaCodeDataModule } from "../mfa-code/mfa-code.data.module";
import { AuthenticatorModelDataModule } from "../authenticator-model/authenticator-model.data.module";
import { AuthenticatorCatalog } from "./application/authenticator-catalog";
import { PasskeyAttestation } from "./application/passkey-attestation";
import { RefreshAuthenticatorCatalogHandler } from "./application/commands/refresh-authenticator-catalog.handler";
import { ReviewCompromisedPasskeysHandler } from "./application/commands/review-compromised-passkeys.handler";
import { ForgotPasswordHandler } from "./application/commands/forgot-password.handler";
import { RemoveUserEmailHandler } from "./application/commands/remove-user-email.handler";
import { RequestEmailChangeHandler } from "./application/commands/request-email-change.handler";
import { ResendVerificationHandler } from "./application/commands/resend-verification.handler";
import { PurgeStaleEmailTokensHandler } from "./application/commands/purge-stale-email-tokens.handler";
import { PurgeExpiredTrustedDevicesHandler } from "./application/commands/purge-expired-trusted-devices.handler";
import { ResetPasswordHandler } from "./application/commands/reset-password.handler";
import { VerifyEmailHandler } from "./application/commands/verify-email.handler";
import { SendSecurityNoticeListener } from "./application/listeners/send-security-notice.listener";
import { ListUserEmailsQueryHandler } from "./application/queries/list-user-emails.handler";
import { CloseOnboardingHandler } from "./application/commands/close-onboarding.handler";
import { MarkReleaseNotesSeenHandler } from "./application/commands/mark-release-notes-seen.handler";
import { MarkHelpSeenHandler } from "./application/commands/mark-help-seen.handler";
import { ChangePasswordHandler } from "./application/commands/change-password.handler";
import { CloseExpiredSessionsHandler } from "./application/commands/close-expired-sessions.handler";
import { CloseSessionHandler } from "./application/commands/close-session.handler";
import { ConfirmMfaEnrollmentHandler } from "./application/commands/confirm-mfa-enrollment.handler";
import { ConfirmPasskeyRegistrationHandler } from "./application/commands/confirm-passkey-registration.handler";
import { DeleteAccountHandler } from "./application/commands/delete-account.handler";
import { DisableMfaHandler } from "./application/commands/disable-mfa.handler";
import { LoginHandler } from "./application/commands/login.handler";
import { LogoutHandler } from "./application/commands/logout.handler";
import { RefreshTokenHandler } from "./application/commands/refresh-token.handler";
import { RegisterHandler } from "./application/commands/register.handler";
import { RegenerateRecoveryCodesHandler } from "./application/commands/regenerate-recovery-codes.handler";
import { RemoveTrustedDeviceHandler } from "./application/commands/remove-trusted-device.handler";
import { ListTrustedDevicesQueryHandler } from "./application/queries/list-trusted-devices.handler";
import { SuggestPasskeyNameHandler } from "./application/queries/suggest-passkey-name.handler";
import { PurgeClosedSessionsHandler } from "./application/commands/purge-closed-sessions.handler";
import { RemovePasskeyHandler } from "./application/commands/remove-passkey.handler";
import { RenamePasskeyHandler } from "./application/commands/rename-passkey.handler";
import { RevokeOtherSessionsHandler } from "./application/commands/revoke-other-sessions.handler";
import { StartMfaEnrollmentHandler } from "./application/commands/start-mfa-enrollment.handler";
import { StartPasskeyLoginHandler } from "./application/commands/start-passkey-login.handler";
import { StartPasskeyRegistrationHandler } from "./application/commands/start-passkey-registration.handler";
import { StartStepUpPasskeyHandler } from "./application/commands/start-step-up-passkey.handler";
import { UpdatePreferencesHandler } from "./application/commands/update-preferences.handler";
import { UpdateProfileHandler } from "./application/commands/update-profile.handler";
import { VerifyMfaLoginHandler } from "./application/commands/verify-mfa-login.handler";
import { VerifyPasskeyLoginHandler } from "./application/commands/verify-passkey-login.handler";
import { VerifyStepUpPasskeyHandler } from "./application/commands/verify-step-up-passkey.handler";
import { VerifyStepUpHandler } from "./application/commands/verify-step-up.handler";
import { GetMeQueryHandler } from "./application/queries/get-me.handler";
import { GetSessionStatusQueryHandler } from "./application/queries/get-session-status.handler";
import { ListConsentsQueryHandler } from "./application/queries/list-consents.handler";
import { ListPasskeysQueryHandler } from "./application/queries/list-passkeys.handler";
import { ListSessionsQueryHandler } from "./application/queries/list-sessions.handler";
import { GeoIpLookup } from "./application/geoip-lookup";
import { PasskeyChallengeToken } from "./application/passkey-challenge-token";
import { LoginDeviceToken } from "./application/login-device";
import { SessionIssuer } from "./application/session-issuer";
import { TokenIssuer } from "./application/token-issuer";
import { USER_REPOSITORY } from "./domain/ports/user.repository.port";
import { PrismaUserRepository } from "./infrastructure/prisma-user.repository";
import { AuthController } from "./presentation/auth.controller";

const commandHandlers = [
  RegisterHandler,
  RegenerateRecoveryCodesHandler,
  RemoveTrustedDeviceHandler,
  LoginHandler,
  LogoutHandler,
  RefreshTokenHandler,
  UpdateProfileHandler,
  ChangePasswordHandler,
  UpdatePreferencesHandler,
  DeleteAccountHandler,
  StartMfaEnrollmentHandler,
  ConfirmMfaEnrollmentHandler,
  DisableMfaHandler,
  VerifyMfaLoginHandler,
  VerifyStepUpHandler,
  StartStepUpPasskeyHandler,
  VerifyStepUpPasskeyHandler,
  StartPasskeyRegistrationHandler,
  ConfirmPasskeyRegistrationHandler,
  RemovePasskeyHandler,
  RenamePasskeyHandler,
  StartPasskeyLoginHandler,
  VerifyPasskeyLoginHandler,
  CloseSessionHandler,
  RevokeOtherSessionsHandler,
  CloseExpiredSessionsHandler,
  PurgeClosedSessionsHandler,
  VerifyEmailHandler,
  ResendVerificationHandler,
  RequestEmailChangeHandler,
  RemoveUserEmailHandler,
  ForgotPasswordHandler,
  ResetPasswordHandler,
  PurgeStaleEmailTokensHandler,
  PurgeExpiredTrustedDevicesHandler,
  PurgeStaleMfaCodesHandler,
  RefreshAuthenticatorCatalogHandler,
  ReviewCompromisedPasskeysHandler,
  ResendMfaLoginCodeHandler,
  SendStepUpEmailCodeHandler,
  CloseOnboardingHandler,
  MarkReleaseNotesSeenHandler,
  MarkHelpSeenHandler,
];

const queryHandlers = [
  ListTrustedDevicesQueryHandler,
  SuggestPasskeyNameHandler,
  GetMeQueryHandler,
  GetSessionStatusQueryHandler,
  ListPasskeysQueryHandler,
  ListSessionsQueryHandler,
  ListConsentsQueryHandler,
  ListUserEmailsQueryHandler,
];

@Module({
  // Registration creates the user's cash account, so it needs that table's port; the other 7
  // leaves are only for UpdatePreferencesHandler's currency-in-use check (specs/020).
  imports: [
    CqrsModule,
    JwtModule.register({}),
    CountryDataModule,
    SupportMessageDataModule,
    TrustedDeviceDataModule,
    MfaCodeDataModule,
    AuthenticatorModelDataModule,
    BankAccountDataModule,
    TransactionDataModule,
    InstallmentPlanDataModule,
    DebtDataModule,
    SavingsGoalDataModule,
    SavingsEntryDataModule,
    RecurringExpenseDataModule,
    CardLimitDataModule,
    AccountCreditLimitDataModule,
    MfaRecoveryCodeDataModule,
    PasskeyDataModule,
    SessionDataModule,
    IpGeolocationCacheDataModule,
    ConsentRecordDataModule,
    AccountDeletionLogDataModule,
    UserEmailDataModule,
    EmailTokenDataModule,
  ],
  controllers: [AuthController],
  providers: [
    ...commandHandlers,
    ...queryHandlers,
    TokenIssuer,
    PasskeyChallengeToken,
    LoginDeviceToken,
    GeoIpLookup,
    SessionIssuer,
    AccountEmailService,
    MfaCodeService,
    AuthenticatorCatalog,
    PasskeyAttestation,
    { provide: MFA_CODE_SENDER, useClass: EmailMfaCodeSender },
    SendSecurityNoticeListener,
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    JwtAuthGuard,
  ],
})
export class UserModule {}
