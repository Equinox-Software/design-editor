export default {
  outdir: "./src/paraglide",
  emitTsDeclarations: true,
  outputStructure: "locale-modules",
  strategy: ["localStorage", "preferredLanguage", "baseLocale"],
  isServer: "typeof window === 'undefined'",
  isDevelopment: "false",
  emitGitIgnore: false,
  emitPrettierIgnore: false,
  emitReadme: false,
};
