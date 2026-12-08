import type { Row } from "../report";

/** A `<table>` of `rows`, with the union of their keys as columns. */
export function renderTable(rows: readonly Row[], empty = "Nothing recorded yet."): HTMLElement {
  if (rows.length === 0) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = empty;
    return p;
  }

  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  for (const column of columns) {
    const th = document.createElement("th");
    th.textContent = column;
    head.append(th);
  }

  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const column of columns) {
      const value = row[column];
      tr.insertCell().textContent = value === null || value === undefined ? "" : String(value);
    }
  }
  return table;
}
