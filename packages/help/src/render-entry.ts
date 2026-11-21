/**
 * `@finance/help/render` — parsing, rendering and screenshots (spec 043), shared by both apps. The
 * pages themselves come from `@finance/help/lazy` (the app: one chunk per page) or
 * `@finance/help/site` (the public site: all at build time). The app imports these only from code
 * loaded with `React.lazy`, so `marked` and the screenshot URLs never reach its first load.
 */
export * from "./sections";
export {
  HelpContentError,
  PAGE_SECTIONS,
  parseHelpPage,
  type HelpAnchor,
  type HelpPage,
} from "./parse";
export {
  PHONE_MEDIA,
  renderHelpBody,
  shotFigure,
  type RenderOptions,
  type ShotSources,
} from "./render";
export { buildHelpCatalog, SHOT_VARIANTS, type ShotIndex } from "./catalog";
export { shotSources } from "./shots";
