/**
 * Extension targets. Chrome, Edge, Brave and Opera are all Chromium-based and share
 * one package. Firefox (Gecko) and Safari (WebKit) need their own manifest keys.
 */
export const extensionTargets = ["chromium", "firefox", "safari"] as const;
export type ExtensionTarget = (typeof extensionTargets)[number];
