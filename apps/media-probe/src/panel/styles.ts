/** The panel's styles, scoped to its shadow root so YouTube's CSS and its own don't mix. */
export const PANEL_CSS = `
:host {
  all: initial;
  position: fixed;
  left: 16px;
  bottom: 16px;
  z-index: 2147483647;
  color-scheme: light dark;
  --bg: light-dark(#ffffff, #1f1f1f);
  --fg: light-dark(#0f0f0f, #f1f1f1);
  --muted: light-dark(#606060, #aaaaaa);
  --line: light-dark(#e5e5e5, #3a3a3a);
  --chip: light-dark(#f2f2f2, #2c2c2c);
  --accent: #3ea6ff;
  --warn-bg: light-dark(#fff4e0, #3a2c12);
  --live: #e5484d;
  --off: light-dark(#9e9e9e, #757575);
  font: 13px/1.4 system-ui, sans-serif;
  color: var(--fg);
}

* { box-sizing: border-box; }
[hidden] { display: none !important; }

button, input, select { font: inherit; color: inherit; }
select {
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--chip);
  padding: 2px 4px;
  font-size: 12px;
}

button {
  cursor: pointer;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--chip);
  padding: 3px 10px;
}
button:hover { border-color: var(--muted); }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

.launcher {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: var(--bg);
  box-shadow: 0 2px 10px rgb(0 0 0 / 25%);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--off);
}
.dot[data-recording="true"] { background: var(--live); }

.panel {
  display: flex;
  flex-direction: column;
  width: min(460px, calc(100vw - 32px));
  max-height: min(640px, calc(100vh - 32px));
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 4px 24px rgb(0 0 0 / 30%);
  overflow: hidden;
}

header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
}
h1 { margin: 0; font-size: 14px; font-weight: 600; }
.count { color: var(--muted); margin-right: auto; }
.icon { border: none; background: none; padding: 2px 6px; font-size: 16px; line-height: 1; }

.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  overflow: auto;
}

.status {
  margin: 0;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--warn-bg);
}

h2 {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
}

dl.now {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 12px;
  margin: 0;
}
dl.now dt { color: var(--muted); }
dl.now dd { margin: 0; }

form { display: flex; gap: 6px; }
form input {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
}

.recording { display: flex; align-items: center; gap: 8px; }
.recording-state { color: var(--muted); margin-right: auto; }
.recording-state[data-recording="true"] { color: var(--live); font-weight: 600; }
.record:disabled { cursor: not-allowed; opacity: 0.5; }

.chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
.chips button { font-size: 12px; padding: 2px 8px; }
.chips button[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
/* The tags the recording started with: selected, but locked until it stops. */
.chips button[aria-disabled="true"] {
  cursor: not-allowed;
  border-color: var(--line);
  color: var(--muted);
  opacity: 0.6;
}

.note { margin: 4px 0 0; font-size: 12px; color: var(--muted); }

[role="tablist"] { display: flex; gap: 4px; margin-bottom: 6px; }
[role="tab"][aria-selected="true"] { border-color: var(--accent); color: var(--accent); }

.table { max-height: 220px; overflow: auto; border: 1px solid var(--line); border-radius: 6px; }
.table .muted { margin: 6px 8px; color: var(--muted); }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th, td {
  padding: 3px 6px;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px solid var(--line);
}
th { position: sticky; top: 0; background: var(--bg); font-weight: 600; }

footer {
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  border-top: 1px solid var(--line);
}
footer .danger { margin-left: auto; }
`;
