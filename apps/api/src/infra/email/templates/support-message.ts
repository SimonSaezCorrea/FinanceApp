import { renderLayout, type RenderedEmail } from "./layout";
import { formatNoticeDate } from "./security-notice";

type SupportType = "SUPPORT" | "ADVICE" | "CHANGE_REQUEST" | "BUG_REPORT" | "OTHER";
type SupportErrorKind = "CRASH" | "SERVER" | "NOT_FOUND";

export interface SupportMessageEmailInput {
  siteUrl: string;
  contact: string;
  messageId: string;
  type: SupportType;
  subject: string;
  body: string;
  createdAt: Date;
  /** Who wrote it: the name, and the email only when it is confirmed (the reply goes there). */
  sender: { name: string | null; email: string | null };
  technical: {
    section: string | null;
    appVersion: string | null;
    browser: string | null;
    errorKind: SupportErrorKind | null;
    errorCode: string | null;
  } | null;
}

// For the team, always in Spanish: the person never receives this email.
const TYPE_LABEL: Record<SupportType, string> = {
  SUPPORT: "Soporte",
  ADVICE: "Consejo o idea",
  CHANGE_REQUEST: "Pedido de cambio o mejora",
  BUG_REPORT: "Reporte de error",
  OTHER: "Otro",
};
const PRODUCT: ReadonlySet<SupportType> = new Set(["BUG_REPORT", "CHANGE_REQUEST", "ADVICE"]);
const ERROR_LABEL: Record<SupportErrorKind, string> = {
  CRASH: "la app se cerró por un error",
  SERVER: "error del servidor",
  NOT_FOUND: "no encontrado",
};

/**
 * The team's notice of a support message (specs/042): type and class, the message as written,
 * the technical data the person chose to include, and who to reply to. Every value is escaped
 * by the layout; nothing financial is in it unless the person wrote it.
 */
export function renderSupportMessage(input: SupportMessageEmailInput): RenderedEmail {
  const type = TYPE_LABEL[input.type];
  const klass = PRODUCT.has(input.type) ? "Producto" : "Ayuda";
  const tech = input.technical;
  const technical = tech
    ? [
        `Sección: ${tech.section ?? "—"}`,
        `Versión: ${tech.appVersion ?? "—"}`,
        `Navegador: ${tech.browser ?? "—"}`,
        ...(tech.errorKind
          ? [`Fallo: ${ERROR_LABEL[tech.errorKind]}${tech.errorCode ? ` (${tech.errorCode})` : ""}`]
          : []),
      ]
    : ["Sin datos técnicos."];
  const who = [
    `De: ${input.sender.name ?? "(sin nombre)"}`,
    input.sender.email
      ? `Responder a: ${input.sender.email}`
      : "Sin correo confirmado: no se le puede responder por correo.",
  ];

  return renderLayout({
    locale: "es",
    siteUrl: input.siteUrl,
    contact: input.contact,
    subject: `[mifik · ${type}] ${input.subject}`,
    preheader: `${type} · ${klass}`,
    title: input.subject,
    paragraphs: [
      `${type} · ${klass} · ${formatNoticeDate(input.createdAt, "es")}`,
      ...input.body.split(/\r?\n/).filter((line) => line.trim() !== ""),
      technical.join(" · "),
      who.join(" · "),
    ],
    notes: [`Mensaje ${input.messageId}`],
  });
}
