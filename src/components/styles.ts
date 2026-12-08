/**
 * Stylesheets, each scoped to one shadow root so YouTube's CSS can't restyle
 * the widget and its class names can't clash with the page.
 *
 * Colors follow YouTube's dark UI (#0f0f0f surface, #f1f1f1/#aaa text, #3ea6ff
 * focus) with the brand's resume-loop green as the "on" accent.
 */
const tokens = `
  --accent: #22c55e;
  --surface: rgb(15 15 15 / 0.85);
  --border: rgb(255 255 255 / 0.12);
  --hover: rgb(255 255 255 / 0.1);
  --text: #f1f1f1;
  --muted: #aaaaaa;
  --off: #717171;
  --focus: #3ea6ff;
  --font: Roboto, "YouTube Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
`;

/** Brand icon colors: green loop when on, grey when off (`.is-off` on an ancestor). */
const iconRules = (icon: string) => `
${icon} .loop { stroke: var(--accent); transition: stroke 0.2s; }
${icon} .arrow { fill: var(--accent); stroke: var(--accent); transition: fill 0.2s, stroke 0.2s; }
${icon} .play { fill: var(--text); }
.is-off ${icon} .loop, .is-off ${icon} .arrow { stroke: var(--off); }
.is-off ${icon} .arrow { fill: var(--off); }
`;

const reducedMotion = `
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;

export const paneStyles = `
:host { all: initial; }

.status-pane {
  ${tokens}
  position: fixed;
  right: 20px;
  bottom: 16px;
  z-index: 9999;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 6px 0 4px;
  color: var(--text);
  font: 500 12px/1.25 var(--font);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 999px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
  -webkit-backdrop-filter: blur(12px) saturate(1.4);
  backdrop-filter: blur(12px) saturate(1.4);
  user-select: none;
  -webkit-user-select: none;
  transition: box-shadow 0.2s;
}

.status-pane.is-dragging { box-shadow: 0 8px 28px rgb(0 0 0 / 0.5); }

.status-pane.is-collapsed {
  width: 40px;
  padding: 0;
  justify-content: center;
}

.is-collapsed .status-drag,
.is-collapsed .status-info,
.is-collapsed .status-switch,
.is-collapsed .status-menu { display: none; }

button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
}

button:focus-visible,
.status-switch:has(input:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}

.status-drag {
  flex: none;
  width: 14px;
  height: 28px;
  border-radius: 999px;
  cursor: grab;
  touch-action: none;
  background-image: radial-gradient(circle, rgb(255 255 255 / 0.5) 1.1px, transparent 1.6px);
  background-size: 6px 6px;
  background-position: center;
  transition: background-color 0.15s;
}

.status-drag:hover { background-color: var(--hover); }
.is-dragging .status-drag, .is-dragging .status-icon-button { cursor: grabbing; }

.status-icon-button {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  touch-action: none;
  transition: background-color 0.15s;
}

.status-icon-button:hover { background-color: var(--hover); }
.status-icon { width: 22px; height: 22px; }
.status-icon.is-spinning { animation: spin 0.6s ease-in-out; }
${iconRules(".status-icon")}

@keyframes spin { to { transform: rotate(360deg); } }

.status-info {
  display: flex;
  flex-direction: column;
  min-width: 72px;
  margin-right: 2px;
}

.status-title { font-weight: 600; white-space: nowrap; }

.status-text {
  color: var(--muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.status-switch {
  position: relative;
  flex: none;
  width: 32px;
  height: 18px;
  margin-left: auto;
  border-radius: 999px;
  background: #3f3f3f;
  cursor: pointer;
  transition: background-color 0.2s;
}

.status-switch.is-on { background: var(--accent); }

.status-switch input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.status-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.4);
  pointer-events: none;
  transition: transform 0.2s;
}

.status-switch.is-on .status-switch-thumb { transform: translateX(14px); }

.status-menu { position: relative; display: flex; }

.status-menu-button {
  display: grid;
  place-items: center;
  width: 24px;
  height: 28px;
  border-radius: 999px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}

.status-menu-button:hover,
.status-menu-button[aria-expanded="true"] { color: var(--text); background-color: var(--hover); }

.status-menu-icon { width: 18px; height: 18px; stroke-width: 3; }

.status-menu-panel {
  position: absolute;
  right: -6px;
  bottom: calc(100% + 12px);
  display: flex;
  flex-direction: column;
  min-width: 190px;
  padding: 6px;
  background: #212121;
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
}

.status-menu-panel.is-below { top: calc(100% + 12px); bottom: auto; }
.status-menu-panel[hidden] { display: none; }

.status-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 400;
  white-space: nowrap;
  cursor: pointer;
}

.status-menu-item:hover { background-color: var(--hover); }
.status-menu-item input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.status-menu-item:has(input:focus-visible) { outline: 2px solid var(--focus); outline-offset: -2px; }

${reducedMotion}
`;

export const toastStyles = `
:host { all: initial; }

.toast {
  ${tokens}
  position: fixed;
  left: 50%;
  bottom: 88px;
  z-index: 9999;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(480px, calc(100vw - 32px));
  padding: 10px 8px 10px 14px;
  color: #0f0f0f;
  font: 400 14px/1.3 var(--font);
  background: #f1f1f1;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
  transform: translateX(-50%);
  animation: rise 0.2s ease-out;
}

.toast[hidden] { display: none; }

@keyframes rise {
  from { opacity: 0; transform: translate(-50%, 8px); }
}

.toast-icon { flex: none; width: 20px; height: 20px; }
.toast-icon .loop { stroke: #15803d; }
.toast-icon .arrow { fill: #15803d; stroke: #15803d; }
.toast-icon .play { fill: #0f0f0f; }

.toast-text { display: flex; flex-direction: column; min-width: 0; }
.toast-title { font-weight: 500; }
.toast-detail { color: #606060; font-size: 12px; font-variant-numeric: tabular-nums; }
.toast-detail[hidden] { display: none; }

button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  border-radius: 999px;
}

button:focus-visible { outline: 2px solid #065fd4; outline-offset: 2px; }
button[hidden] { display: none; }

.toast-action {
  margin-left: auto;
  padding: 6px 12px;
  color: #065fd4;
  font-weight: 500;
  white-space: nowrap;
}

.toast-action:hover, .toast-close:hover { background: rgb(0 0 0 / 0.06); }

.toast-close {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  color: #606060;
}

.toast-close-icon { width: 16px; height: 16px; }

${reducedMotion}
`;

export const playerButtonStyles = `
:host { all: initial; display: inline-block; height: 100%; }

.player-button {
  ${tokens}
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 100%;
  min-height: 36px;
  cursor: pointer;
  opacity: 0.9;
  transition: opacity 0.1s;
}

.player-button:hover { opacity: 1; }
.player-button:focus-visible { outline: 2px solid var(--focus); outline-offset: -4px; border-radius: 8px; }
.player-button-icon { width: 24px; height: 24px; }
${iconRules(".player-button-icon")}
.player-button.is-off .player-button-icon { opacity: 0.7; }

${reducedMotion}
`;
