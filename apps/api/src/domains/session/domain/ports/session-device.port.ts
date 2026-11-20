export const SESSION_DEVICE = Symbol("SESSION_DEVICE");

/**
 * Narrow port: the readable device label of one of the user's sessions ("Chrome · Windows",
 * derived once from the User-Agent when the session opened). Read by support messages
 * (specs/042) as their "browser" technical datum, so it matches what Perfil → Sesiones shows.
 * Implemented by the same `PrismaSessionRepository`, bound to a fourth token.
 */
export interface SessionDevicePort {
  /** `null` when the session is not the user's, or has no label. */
  deviceLabelOf(userId: string, sessionId: string): Promise<string | null>;
}
