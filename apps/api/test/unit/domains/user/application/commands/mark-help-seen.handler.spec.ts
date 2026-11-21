import { EventBus } from "@nestjs/cqrs";
import { describe, expect, it, vi } from "vitest";

import { MarkHelpSeenCommand } from "../../../../../../src/domains/user/application/commands/mark-help-seen.command";
import { MarkHelpSeenHandler } from "../../../../../../src/domains/user/application/commands/mark-help-seen.handler";
import type { UserRepositoryPort } from "../../../../../../src/domains/user/domain/ports/user.repository.port";

/** Spec 043: marking a guide as seen is ONE conditional append on the user's own row — it never
 * loads and saves the whole aggregate (which could put back stale security state). */
describe("MarkHelpSeenHandler", () => {
  it("appends the section for the command's user and saves nothing else", async () => {
    const repo = {
      addHelpSeen: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn(),
      save: vi.fn(),
      saveFields: vi.fn(),
    } as unknown as UserRepositoryPort;
    const handler = new MarkHelpSeenHandler(
      new EventBus({} as never, {} as never, {} as never),
      repo,
    );

    await handler.execute(new MarkHelpSeenCommand("user-1", "installments"));

    expect(repo.addHelpSeen).toHaveBeenCalledWith("user-1", "installments");
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.saveFields).not.toHaveBeenCalled();
  });
});
