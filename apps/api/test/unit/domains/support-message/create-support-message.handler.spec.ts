import { describe, expect, it, vi } from "vitest";
import type { EventBus } from "@nestjs/cqrs";

import type { support } from "@finance/contracts";

import { CreateSupportMessageHandler } from "../../../../src/domains/support-message/application/commands/create-support-message.handler";
import { CreateSupportMessageCommand } from "../../../../src/domains/support-message/application/commands/support-message.commands";
import { SupportMessageLimitError } from "../../../../src/domains/support-message/domain/errors";
import { SupportMessageCreatedEvent } from "../../../../src/domains/support-message/domain/events/support-message-created.event";
import type { SessionDevicePort } from "../../../../src/domains/session/domain/ports/session-device.port";
import type { PrismaService } from "../../../../src/infra/prisma/prisma.service";
import {
  fakeIdempotencyRecordRepo,
  fakePrismaTransaction,
  fakeSupportMessageRepo,
} from "../../support/fake-ports";

const BODY: support.CreateSupportMessageRequest = {
  type: "BUG_REPORT",
  subject: "No carga",
  body: "Cuentas no carga",
  technical: { section: "/accounts/:id", appVersion: "v1.5", error: { kind: "SERVER", code: "X" } },
};

function setup() {
  const repo = fakeSupportMessageRepo();
  const records = fakeIdempotencyRecordRepo();
  const sessions: SessionDevicePort = {
    deviceLabelOf: vi.fn().mockResolvedValue("Chrome · Windows"),
  };
  const eventBus = { publish: vi.fn() } as unknown as EventBus;
  const handler = new CreateSupportMessageHandler(
    eventBus,
    records,
    repo,
    sessions,
    fakePrismaTransaction() as unknown as PrismaService,
  );
  return { handler, repo, records, sessions, eventBus };
}

const cmd = (key: string, body: support.CreateSupportMessageRequest = BODY) =>
  new CreateSupportMessageCommand("u1", "s1", key, body);

describe("CreateSupportMessageHandler", () => {
  it("saves the message with the session's browser and tells the team after", async () => {
    const { handler, repo, eventBus } = setup();
    const result = await handler.execute(cmd("key-000000000000000001"));
    expect(result.status).toBe("RECEIVED");
    expect(result.class).toBe("PRODUCT");
    expect(result.technical).toEqual({
      section: "/accounts/:id",
      appVersion: "v1.5",
      browser: "Chrome · Windows",
      errorKind: "SERVER",
      errorCode: "X",
    });
    expect(repo.rows.size).toBe(1);
    expect(eventBus.publish).toHaveBeenCalledWith(new SupportMessageCreatedEvent(result.id));
  });

  it("stores no technical data, browser included, when the person left it out", async () => {
    const { handler } = setup();
    const result = await handler.execute(
      cmd("key-000000000000000002", { ...BODY, technical: null }),
    );
    expect(result.technical).toBeNull();
  });

  it("replays the same key without a second message", async () => {
    const { handler, repo } = setup();
    const first = await handler.execute(cmd("key-000000000000000003"));
    const again = await handler.execute(cmd("key-000000000000000003"));
    expect(again.id).toBe(first.id);
    expect(repo.rows.size).toBe(1);
  });

  it("refuses the sixth message in 24 hours with when to try again, and saves nothing", async () => {
    const { handler, repo } = setup();
    for (let i = 0; i < 5; i++) await handler.execute(cmd(`key-00000000000000001${i}`));
    const error = await handler.execute(cmd("key-000000000000000019")).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SupportMessageLimitError);
    const retryAt = new Date((error as SupportMessageLimitError).details.retryAt);
    expect(retryAt.getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);
    expect(repo.rows.size).toBe(5);
  });

  it("a refused attempt releases its reservation, so it uses up no quota", async () => {
    const { handler, records } = setup();
    for (let i = 0; i < 5; i++) await handler.execute(cmd(`key-00000000000000002${i}`));
    await handler.execute(cmd("key-000000000000000029")).catch(() => undefined);
    expect(records.release).toHaveBeenCalled();
  });
});
