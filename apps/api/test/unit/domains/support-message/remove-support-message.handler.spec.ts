import { describe, expect, it, vi } from "vitest";
import type { EventBus } from "@nestjs/cqrs";

import { RemoveSupportMessageHandler } from "../../../../src/domains/support-message/application/commands/remove-support-message.handler";
import { RemoveSupportMessageCommand } from "../../../../src/domains/support-message/application/commands/support-message.commands";
import { SupportMessageNotFoundError } from "../../../../src/domains/support-message/domain/errors";
import { fakeSupportMessageRepo } from "../../support/fake-ports";

async function setup(type: "SUPPORT" | "ADVICE") {
  const repo = fakeSupportMessageRepo();
  const m = await repo.createWithTx(null, {
    userId: "u1",
    type,
    subject: "s",
    body: "b",
    technical: null,
  });
  const handler = new RemoveSupportMessageHandler(
    { publish: vi.fn() } as unknown as EventBus,
    repo,
  );
  return { repo, m, handler };
}

describe("RemoveSupportMessageHandler", () => {
  it("deletes a HELP message", async () => {
    const { repo, m, handler } = await setup("SUPPORT");
    await handler.execute(new RemoveSupportMessageCommand("u1", m.id));
    expect(repo.rows.has(m.id)).toBe(false);
  });

  it("unlinks a PRODUCT message from the person and keeps it", async () => {
    const { repo, m, handler } = await setup("ADVICE");
    await handler.execute(new RemoveSupportMessageCommand("u1", m.id));
    expect(repo.rows.get(m.id)?.userId).toBeNull();
  });

  it("someone else's, or a second attempt, is not found", async () => {
    const { m, handler } = await setup("SUPPORT");
    await expect(
      handler.execute(new RemoveSupportMessageCommand("u2", m.id)),
    ).rejects.toBeInstanceOf(SupportMessageNotFoundError);
    await handler.execute(new RemoveSupportMessageCommand("u1", m.id));
    await expect(
      handler.execute(new RemoveSupportMessageCommand("u1", m.id)),
    ).rejects.toBeInstanceOf(SupportMessageNotFoundError);
  });
});
