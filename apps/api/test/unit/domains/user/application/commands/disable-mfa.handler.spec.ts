import { hash } from "bcryptjs";
import { describe, expect, it, vi, beforeEach } from "vitest";

import { DisableMfaHandler } from "../../../../../../src/domains/user/application/commands/disable-mfa.handler";
import { DisableMfaCommand } from "../../../../../../src/domains/user/application/commands/disable-mfa.command";
import {
  InvalidCurrentPasswordError,
  StepUpRequiredError,
} from "../../../../../../src/domains/user/domain/errors";
import { User, type UserProps } from "../../../../../../src/domains/user/domain/user.aggregate";
import type { UserRepositoryPort } from "../../../../../../src/domains/user/domain/ports/user.repository.port";
import type { MfaRecoveryCodeRepositoryPort } from "../../../../../../src/domains/mfa-recovery-code/domain/ports/mfa-recovery-code.repository.port";
import type { SessionRepositoryPort } from "../../../../../../src/domains/session/domain/ports/session.repository.port";
import type { PrismaService } from "../../../../../../src/infra/prisma/prisma.service";
import { fakeSessionStepUp, fakeTrustedDevices } from "../../../../support/fake-ports";
import { resetFailureCounters } from "../../../../../../src/domains/user/application/failure-counter";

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
    mfaEnabled: true,
    mfaSecret: "JBSWY3DPEHPK3PXP",
    mfaFailedAttempts: 2,
    mfaLockedUntil: null,
    loginFailedAttempts: 0,
    loginLockedUntil: null,
    ...overrides,
  };
}

function fakeRepo(overrides: Partial<UserRepositoryPort> = {}): UserRepositoryPort {
  const repo: UserRepositoryPort = {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    save: vi.fn().mockResolvedValue(undefined),
    saveWithTx: vi.fn().mockResolvedValue(undefined),
    saveFields: vi.fn().mockResolvedValue(undefined),
    addHelpSeen: vi.fn().mockResolvedValue(undefined),
    findByIdForUpdateWithTx: vi.fn(),
    countryName: vi.fn(),
    findByIdentifierValue: vi.fn(),
    deleteWithTx: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  // The locked read returns what `findById` returns unless a test says otherwise.
  if (!overrides.findByIdForUpdateWithTx) {
    repo.findByIdForUpdateWithTx = vi.fn((_tx: unknown, id: string) => repo.findById(id));
  }
  return repo;
}

function fakeRecoveryCodeRepo(
  overrides: Partial<MfaRecoveryCodeRepositoryPort> = {},
): MfaRecoveryCodeRepositoryPort {
  return {
    createManyWithTx: vi.fn(),
    countUnused: vi.fn(),
    findUnusedByUser: vi.fn(),
    markUsedWithTx: vi.fn(),
    deleteAllForUserWithTx: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function fakeSessions(overrides: Partial<SessionRepositoryPort> = {}): SessionRepositoryPort {
  return {
    create: vi.fn(),
    listByUser: vi.fn(),
    rotateRefresh: vi.fn(),
    closeOwned: vi.fn(),
    existsForUser: vi.fn(),
    closeAllExceptForUser: vi.fn(),
    closeAllExceptForUserWithTx: vi.fn().mockResolvedValue(1),
    closeAllForUserWithTx: vi.fn().mockResolvedValue(0),
    closeByPasskeysWithTx: vi.fn().mockResolvedValue(0),
    closeOnCompromisedPasskeysWithTx: vi.fn().mockResolvedValue(0),
    closeById: vi.fn(),
    markExpiredAsClosed: vi.fn(),
    purgeClosedBefore: vi.fn(),
    deleteAllForUserWithTx: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function fakePrisma(): PrismaService {
  return {
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => fn({})),
  } as unknown as PrismaService;
}

describe("DisableMfaHandler", () => {
  beforeEach(() => resetFailureCounters());

  it("disables MFA and discards recovery codes when the password is correct", async () => {
    const passwordHash = await hash("correct-pw", 1);
    const repo = fakeRepo({
      findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps({ passwordHash }))),
    });
    const recoveryCodes = fakeRecoveryCodeRepo();
    const sessions = fakeSessions();
    const handler = new DisableMfaHandler(
      { publish: vi.fn() } as never,
      repo,
      recoveryCodes,
      sessions,
      fakePrisma(),
      fakeTrustedDevices(),
      fakeSessionStepUp(),
    );

    await handler.execute(new DisableMfaCommand("u1", { password: "correct-pw" }, "session-a"));

    const saved = (repo.saveWithTx as ReturnType<typeof vi.fn>).mock.calls[0]![1] as User;
    expect(saved.mfaEnabled).toBe(false);
    expect(saved.mfaSecret).toBeNull();
    expect(saved.mfaFailedAttempts).toBe(0);
    expect(recoveryCodes.deleteAllForUserWithTx).toHaveBeenCalledWith(expect.anything(), "u1");
  });

  it("closes every other session (never its own) inside the same transaction as disabling MFA", async () => {
    const passwordHash = await hash("correct-pw", 1);
    const repo = fakeRepo({
      findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps({ passwordHash }))),
    });
    const recoveryCodes = fakeRecoveryCodeRepo();
    const sessions = fakeSessions();
    const handler = new DisableMfaHandler(
      { publish: vi.fn() } as never,
      repo,
      recoveryCodes,
      sessions,
      fakePrisma(),
      fakeTrustedDevices(),
      fakeSessionStepUp(),
    );

    await handler.execute(new DisableMfaCommand("u1", { password: "correct-pw" }, "session-a"));

    expect(sessions.closeAllExceptForUserWithTx).toHaveBeenCalledWith(
      expect.anything(),
      "u1",
      "session-a",
    );
  });

  it("rejects an incorrect password and changes nothing", async () => {
    const passwordHash = await hash("correct-pw", 1);
    const repo = fakeRepo({
      findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps({ passwordHash }))),
    });
    const recoveryCodes = fakeRecoveryCodeRepo();
    const sessions = fakeSessions();
    const handler = new DisableMfaHandler(
      { publish: vi.fn() } as never,
      repo,
      recoveryCodes,
      sessions,
      fakePrisma(),
      fakeTrustedDevices(),
      fakeSessionStepUp(),
    );

    await expect(
      handler.execute(new DisableMfaCommand("u1", { password: "wrong" }, "session-a")),
    ).rejects.toThrow(InvalidCurrentPasswordError);
    // Counted in memory (security run-3), never on the account row: nothing is written.
    expect(repo.saveWithTx).not.toHaveBeenCalled();
    expect(recoveryCodes.deleteAllForUserWithTx).not.toHaveBeenCalled();
    expect(sessions.closeAllExceptForUserWithTx).not.toHaveBeenCalled();
  });

  it("rolls back the whole change when closing the other sessions fails", async () => {
    const passwordHash = await hash("correct-pw", 1);
    const repo = fakeRepo({
      findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps({ passwordHash }))),
    });
    const recoveryCodes = fakeRecoveryCodeRepo();
    const sessions = fakeSessions({
      closeAllExceptForUserWithTx: vi.fn().mockRejectedValue(new Error("db down")),
      closeAllForUserWithTx: vi.fn().mockResolvedValue(0),
    });
    const prisma = {
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => fn({})),
    } as unknown as PrismaService;
    const handler = new DisableMfaHandler(
      { publish: vi.fn() } as never,
      repo,
      recoveryCodes,
      sessions,
      prisma,
      fakeTrustedDevices(),
      fakeSessionStepUp(),
    );

    await expect(
      handler.execute(new DisableMfaCommand("u1", { password: "correct-pw" }, "session-a")),
    ).rejects.toThrow("db down");
    // All three writes happen inside the SAME $transaction callback — a real Postgres
    // transaction would roll back `saveWithTx`/`deleteAllForUserWithTx` too (FR-007).
    // The password check runs no transaction of its own (counted in memory, security run-3).
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("asks for a step-up when the session has none (the password alone is not enough)", async () => {
    const passwordHash = await hash("correct-pw", 1);
    const repo = fakeRepo({
      findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps({ passwordHash }))),
    });
    const handler = new DisableMfaHandler(
      { publish: vi.fn() } as never,
      repo,
      fakeRecoveryCodeRepo(),
      fakeSessions(),
      fakePrisma(),
      fakeTrustedDevices(),
      fakeSessionStepUp(null),
    );

    await expect(
      handler.execute(new DisableMfaCommand("u1", { password: "correct-pw" }, "session-a")),
    ).rejects.toThrow(StepUpRequiredError);
    expect(repo.saveWithTx).not.toHaveBeenCalled();
  });

  it("asks again when the step-up was already spent by a concurrent request", async () => {
    const passwordHash = await hash("correct-pw", 1);
    const repo = fakeRepo({
      findById: vi.fn().mockResolvedValue(User.fromPersistence(baseProps({ passwordHash }))),
    });
    const stepUp = fakeSessionStepUp();
    (stepUp.consumeWithTx as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    const handler = new DisableMfaHandler(
      { publish: vi.fn() } as never,
      repo,
      fakeRecoveryCodeRepo(),
      fakeSessions(),
      fakePrisma(),
      fakeTrustedDevices(),
      stepUp,
    );

    await expect(
      handler.execute(new DisableMfaCommand("u1", { password: "correct-pw" }, "session-a")),
    ).rejects.toThrow(StepUpRequiredError);
    expect(repo.saveWithTx).not.toHaveBeenCalled();
  });
});
