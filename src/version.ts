/**
 * This engine build's version, the same as package.json's (test/version.test.ts
 * keeps them equal). The run prompt states it beside the brain's configured
 * pin, so an agent can tell which engine ran it. Workers-safe: no imports.
 */
export const ENGINE_VERSION = "3.2.4";
