/** A message was saved (specs/042): the team is told by email, after the commit. */
export class SupportMessageCreatedEvent {
  constructor(public readonly messageId: string) {}
}
