/**
 * Widget stylesheet, scoped to the pane's shadow root so YouTube's CSS can't
 * restyle it and its class names can't clash with the page.
 *
 * Colors follow YouTube's dark UI (#0f0f0f surface, #f1f1f1/#aaa text, #3ea6ff
 * focus) with the brand's resume-loop green as the "on" accent.
 */
export const paneStyles = `
:host {
  all: initial;
}

.status-pane {
  --accent: #22c55e;
  --surface: rgb(15 15 15 / 0.85);
  --border: rgb(255 255 255 / 0.12);
  --text: #f1f1f1;
  --muted: #aaaaaa;
  --off: #717171;
  --focus: #3ea6ff;

  position: fixed;
  right: 20px;
  bottom: 16px;
  z-index: 9999;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 10px 0 4px;
  color: var(--text);
  font: 500 12px/1.25 Roboto, "YouTube Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 999px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
  -webkit-backdrop-filter: blur(12px) saturate(1.4);
  backdrop-filter: blur(12px) saturate(1.4);
  user-select: none;
  -webkit-user-select: none;
  transition: opacity 0.2s, box-shadow 0.2s;
}

.status-pane.is-dragging {
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.5);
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

.status-drag:hover {
  background-color: rgb(255 255 255 / 0.08);
}

.is-dragging .status-drag {
  cursor: grabbing;
}

.status-icon {
  flex: none;
  width: 22px;
  height: 22px;
}

.status-icon .loop {
  stroke: var(--accent);
  fill: none;
  transition: stroke 0.2s;
}

.status-icon .arrow {
  fill: var(--accent);
  stroke: var(--accent);
  transition: fill 0.2s, stroke 0.2s;
}

.status-icon .play {
  fill: var(--text);
}

.is-off .status-icon .loop,
.is-off .status-icon .arrow {
  stroke: var(--off);
}

.is-off .status-icon .arrow {
  fill: var(--off);
}

.status-icon.is-spinning {
  animation: spin 0.6s ease-in-out;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.status-info {
  display: flex;
  flex-direction: column;
  min-width: 78px;
}

.status-title {
  font-weight: 600;
  white-space: nowrap;
}

.status-detail {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.status-text {
  font-variant-numeric: tabular-nums;
}

.status-count {
  padding: 0 5px;
  border-radius: 999px;
  color: #0f0f0f;
  background: var(--accent);
  font-size: 10px;
  font-weight: 700;
  line-height: 14px;
}

.status-count[hidden] {
  display: none;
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

.status-switch.is-on {
  background: var(--accent);
}

.status-switch:has(input:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}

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

.status-switch.is-on .status-switch-thumb {
  transform: translateX(14px);
}

@media (prefers-reduced-motion: reduce) {
  .status-pane,
  .status-pane * {
    transition: none !important;
    animation: none !important;
  }
}
`;
