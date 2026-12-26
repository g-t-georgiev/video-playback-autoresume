/**
 * Background script: the toolbar button's badge and click. A service worker in
 * Chromium, an event page in Firefox and Safari (see `createManifest`).
 */
import { startBackground, type BackgroundApi } from "../background";
import { ExtensionStore } from "../storage";

const { browser, chrome } = globalThis as { browser?: BackgroundApi; chrome?: BackgroundApi };
const api = browser?.action ? browser : chrome;
const store = ExtensionStore.probe();

if (api?.action && store) startBackground(api, store);
