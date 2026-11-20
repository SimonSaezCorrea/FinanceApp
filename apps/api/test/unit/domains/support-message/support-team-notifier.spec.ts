import { describe, expect, it, vi } from "vitest";

import { SupportTeamNotifier } from "../../../../src/domains/support-message/application/support-team-notifier";
import type { UserContactPort } from "../../../../src/domains/user/domain/ports/user-contact.port";
import type { EmailConfig } from "../../../../src/infra/email/email.config";
import { InMemoryEmailSender } from "../../../../src/infra/email/senders/in-memory-email.sender";
import { fakeSupportMessageRepo } from "../../support/fake-ports";

const config: EmailConfig = {
  delivery: "disabled",
  from: "mifik <no-reply@mifik.cl>",
  replyTo: "contacto@mifik.cl",
  supportInbox: "soporte@mifik.cl",
  publicSiteUrl: "https://mifik.cl",
  resendApiKey: null,
};

async function setup(contact: { name: string | null; confirmedEmail: string | null } | null) {
  const repo = fakeSupportMessageRepo();
  const message = await repo.createWithTx(null, {
    userId: "u1",
    type: "SUPPORT",
    subject: "Ayuda",
    body: "No entiendo la facturación",
    technical: null,
  });
  const contacts: UserContactPort = { contactOf: vi.fn().mockResolvedValue(contact) };
  const sender = new InMemoryEmailSender();
  const notifier = new SupportTeamNotifier(repo, contacts, sender, config);
  return { repo, message, sender, notifier };
}

describe("SupportTeamNotifier", () => {
  it("emails the support inbox, the reply going to the person's confirmed email", async () => {
    const { notifier, message, sender, repo } = await setup({
      name: "Ana",
      confirmedEmail: "ana@example.com",
    });
    expect(await notifier.notify(message.id)).toBe("sent");
    const email = sender.last("soporte@mifik.cl", "support-message");
    expect(email?.replyTo).toBe("ana@example.com");
    expect(email?.text).toContain("No entiendo la facturación");
    expect(repo.rows.get(message.id)?.teamNotifiedAt).not.toBeNull();
  });

  it("without a confirmed email, sends with no reply address", async () => {
    const { notifier, message, sender } = await setup({ name: "Ana", confirmedEmail: null });
    await notifier.notify(message.id);
    const email = sender.last("soporte@mifik.cl", "support-message");
    expect(email?.replyTo).toBeUndefined();
    expect(email?.text).toContain("Sin correo confirmado");
  });

  it("a failed send keeps the message and counts the attempt; it never throws", async () => {
    const { notifier, message, sender, repo } = await setup({ name: "Ana", confirmedEmail: null });
    sender.failNext = true;
    expect(await notifier.notify(message.id)).toBe("failed");
    expect(repo.rows.get(message.id)?.teamNotifiedAt).toBeNull();
    expect(repo.rows.get(message.id)?.notifyAttempts).toBe(1);
  });

  it("does nothing when the sender is not available (outside production)", async () => {
    const { repo, message } = await setup({ name: "Ana", confirmedEmail: null });
    const disabled = { available: false, send: vi.fn() };
    const notifier = new SupportTeamNotifier(
      repo,
      { contactOf: vi.fn().mockResolvedValue(null) },
      disabled,
      config,
    );
    expect(await notifier.notify(message.id)).toBe("skipped");
    expect(disabled.send).not.toHaveBeenCalled();
  });

  it("an anonymous message (person gone) still reaches the team, with no reply address", async () => {
    const { repo, sender } = await setup(null);
    const anon = await repo.createWithTx(null, {
      userId: "u9",
      type: "ADVICE",
      subject: "Idea",
      body: "Modo oscuro más oscuro",
      technical: null,
    });
    repo.rows.set(anon.id, { ...anon, userId: null });
    const notifier = new SupportTeamNotifier(
      repo,
      { contactOf: vi.fn().mockResolvedValue(null) },
      sender,
      config,
    );
    expect(await notifier.notify(anon.id)).toBe("sent");
    expect(sender.last("soporte@mifik.cl", "support-message")?.replyTo).toBeUndefined();
  });
});
