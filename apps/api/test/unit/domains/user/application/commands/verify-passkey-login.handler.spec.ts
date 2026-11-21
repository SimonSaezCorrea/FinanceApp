import { ConfigService } from "@nestjs/config";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@simplewebauthn/server", () => ({
  verifyAuthenticationResponse: vi.fn(),
}));

import { verifyAuthenticationResponse } from "@simplewebauthn/server";

import { VerifyPasskeyLoginHandler } from "../../../../../../src/domains/user/application/commands/verify-passkey-login.handler";
import { VerifyPasskeyLoginCommand } from "../../../../../../src/domains/user/application/commands/verify-passkey-login.command";
import { SessionIssuer } from "../../../../../../src/domains/user/application/session-issuer";
import {
  InvalidCredentialsError,
  PasskeyCompromisedError,
} from "../../../../../../src/domains/user/domain/errors";
import { User, type UserProps } from "../../../../../../src/domains/user/domain/user.aggregate";
import type { UserRepositoryPort } from "../../../../../../src/domains/user/domain/ports/user.repository.port";
import type { PasskeyRepositoryPort } from "../../../../../../src/domains/passkey/domain/ports/passkey.repository.port";
import type { PrismaService } from "../../../../../../src/infra/prisma/prisma.service";
import { LoginDeviceToken } from "../../../../../../src/domains/user/application/login-device";

function baseProps(overrides: Partial<UserProps> = {}): UserProps {
  return {
    id: "u1",
    email: "a@b.com",
    name: null,
    passwordHash: "hashed",
    status: "ACTIVE",
    deletedAt: null,
    preferredCurrency: "CLP",
    locale: "es",
    theme: "dark",
    createdAt: new Date("2024-01-01T00:00:00Z"),
    countryId: null,
    countryName: null,
    addressStreet: null,
    addressCity: null,
    addressRegion: null,
    addressPostalCode: null,
    birthDate: null,
    identifierType: null,
    identifierValue: null,
    phone: null,
    hideBalances: false,
    extraCurrencies: [],
    budgetAlertThreshold: 80,
    mfaEnabled: true, // deliberately active — must be bypassed entirely (FR-007)
    mfaSecret: "JBSWY3DPEHPK3PXP",
    mfaFailedAttempts: 0,
    mfaLockedUntil: null,
    loginFailedAttempts: 0,
    loginLockedUntil: null,
    ...overrides,
  };
}

function fakeRepo(overrides: Partial<UserRepositoryPort> = {}): UserRepositoryPort {
  return {
    findByEmail: vi.fn(),
    findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps())),
    create: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    saveFields: vi.fn().mockResolvedValue(undefined),
    addHelpSeen: vi.fn().mockResolvedValue(undefined),
    findByIdForUpdateWithTx: vi.fn(),
    countryName: vi.fn(),
    findByIdentifierValue: vi.fn(),
    deleteWithTx: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

const STORED_PASSKEY = {
  id: "p1",
  userId: "u1",
  name: "Key",
  credentialId: "cred1",
  publicKey: "AQID", // base64url for [1,2,3]
  counter: 5,
  transports: [],
  createdAt: "2024-01-01T00:00:00Z",
  lastUsedAt: null,
  aaguid: null,
  authenticatorName: null,
  verifiedAt: null,
  compromisedAt: null as string | null,
  compromisedReason: null,
};

function fakePasskeys(overrides: Partial<PasskeyRepositoryPort> = {}): PasskeyRepositoryPort {
  return {
    createWithTx: vi.fn(),
    findByUserId: vi.fn(),
    findByCredentialId: vi.fn().mockResolvedValue(STORED_PASSKEY),
    findByIdOwned: vi.fn().mockResolvedValue(STORED_PASSKEY),
    updateCounterAndLastUsedWithTx: vi.fn().mockResolvedValue(undefined),
    deleteOwned: vi.fn(),
    deleteAllForUserWithTx: vi.fn().mockResolvedValue(undefined),
    countUsable: vi.fn().mockResolvedValue(0),
    markCompromisedWithTx: vi.fn().mockResolvedValue([]),
    renameOwned: vi.fn(),
    ...overrides,
  };
}

function fakeSessionIssuer(): SessionIssuer {
  return {
    establish: vi
      .fn()
      .mockResolvedValue({ accessToken: "at", refreshToken: "rt", sessionId: "s1" }),
  } as unknown as SessionIssuer;
}

function config(): ConfigService {
  return new ConfigService({ CORS_ORIGIN: "http://localhost:5173" });
}

function fakePrisma(): PrismaService {
  return {} as unknown as PrismaService;
}

describe("VerifyPasskeyLoginHandler", () => {
  beforeEach(() => {
    vi.mocked(verifyAuthenticationResponse).mockReset();
  });

  it("issues a full session on a verified response, bypassing MFA entirely", async () => {
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 6 },
    } as never);
    const repo = fakeRepo();
    const passkeys = fakePasskeys();
    const sessionIssuer = fakeSessionIssuer();
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      repo,
      passkeys,
      sessionIssuer,
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    const result = await handler.execute(
      new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false),
    );

    expect(result.tokens.accessToken).toBe("at");
    expect(passkeys.updateCounterAndLastUsedWithTx).toHaveBeenCalledWith(
      expect.anything(),
      "p1",
      6,
      expect.any(Date),
    );
  });

  it("accepts the ceremony from any allowed origin, under the shared rpId (specs/031)", async () => {
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 6 },
    } as never);
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      fakePasskeys(),
      fakeSessionIssuer(),
      new ConfigService({
        CORS_ORIGIN: "https://mifik.cl,https://app.mifik.cl",
        PASSKEY_RP_ID: "mifik.cl",
      }),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    await handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false));

    expect(verifyAuthenticationResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedOrigin: ["https://mifik.cl", "https://app.mifik.cl"],
        expectedRPID: "mifik.cl",
      }),
    );
  });

  it("rejects with INVALID_CREDENTIALS when userId is null (email had no passkeys)", async () => {
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      fakePasskeys(),
      fakeSessionIssuer(),
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    await expect(
      handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", null, false)),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(verifyAuthenticationResponse).not.toHaveBeenCalled();
  });

  it("discoverable login (no pre-resolved userId) resolves the account from the credential itself", async () => {
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 6 },
    } as never);
    const repo = fakeRepo();
    const passkeys = fakePasskeys();
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      repo,
      passkeys,
      fakeSessionIssuer(),
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    const result = await handler.execute(
      new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", null, true),
    );

    expect(result.tokens.accessToken).toBe("at");
    expect(repo.findById).toHaveBeenCalledWith(STORED_PASSKEY.userId);
  });

  it("discoverable login still rejects generically when the credential doesn't exist", async () => {
    const passkeys = fakePasskeys({ findByCredentialId: vi.fn().mockResolvedValue(null) });
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      passkeys,
      fakeSessionIssuer(),
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    await expect(
      handler.execute(new VerifyPasskeyLoginCommand({ id: "unknown" }, "challenge", null, true)),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(verifyAuthenticationResponse).not.toHaveBeenCalled();
  });

  it("rejects with INVALID_CREDENTIALS when the credential belongs to a different user", async () => {
    const passkeys = fakePasskeys({
      findByCredentialId: vi.fn().mockResolvedValue({ ...STORED_PASSKEY, userId: "someone-else" }),
    });
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      passkeys,
      fakeSessionIssuer(),
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    await expect(
      handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false)),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it("rejects with INVALID_CREDENTIALS when verification fails (never a distinct code)", async () => {
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({ verified: false } as never);
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      fakePasskeys(),
      fakeSessionIssuer(),
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    await expect(
      handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false)),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(fakePasskeys().updateCounterAndLastUsedWithTx).not.toHaveBeenCalled();
  });

  it("rejects with INVALID_CREDENTIALS when the library throws (e.g. counter regression)", async () => {
    vi.mocked(verifyAuthenticationResponse).mockRejectedValue(new Error("counter went backward"));
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      fakePasskeys(),
      fakeSessionIssuer(),
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );

    await expect(
      handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false)),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it("records the passkey on the new session (specs/041)", async () => {
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 6 },
    } as never);
    const sessionIssuer = fakeSessionIssuer();
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      fakePasskeys(),
      sessionIssuer,
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );
    await handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false));
    expect(sessionIssuer.establish).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ passkeyId: "p1" }),
    );
  });

  it("refuses a passkey whose model was declared compromised, with its own code (specs/041)", async () => {
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 6 },
    } as never);
    const sessionIssuer = fakeSessionIssuer();
    const handler = new VerifyPasskeyLoginHandler(
      { publish: vi.fn() } as never,
      fakeRepo(),
      fakePasskeys({
        findByCredentialId: vi
          .fn()
          .mockResolvedValue({ ...STORED_PASSKEY, compromisedAt: "2026-11-05T00:00:00Z" }),
      }),
      sessionIssuer,
      config(),
      fakePrisma(),
      new LoginDeviceToken({ getOrThrow: () => "test-refresh-secret" } as never),
    );
    await expect(
      handler.execute(new VerifyPasskeyLoginCommand({ id: "cred1" }, "challenge", "u1", false)),
    ).rejects.toThrow(PasskeyCompromisedError);
    expect(sessionIssuer.establish).not.toHaveBeenCalled();
  });
});
