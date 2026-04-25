const BEGIN_MARKER = "<!-- BEGIN MANAGED BY agentz -->";
const END_MARKER = "<!-- END MANAGED BY agentz -->";

function findBlockIndices(source: string): { start: number; end: number } | null {
  const start = source.indexOf(BEGIN_MARKER);
  if (start === -1) {
    return null;
  }
  const end = source.indexOf(END_MARKER, start);
  if (end === -1) {
    throw new Error("Managed block start marker found without end marker");
  }
  if (source.indexOf(BEGIN_MARKER, start + BEGIN_MARKER.length) !== -1) {
    throw new Error("Duplicate managed block markers detected");
  }
  return { start, end: end + END_MARKER.length };
}

export function renderManagedBlock(content: string): string {
  return `${BEGIN_MARKER}\n${content}\n${END_MARKER}`;
}

export function upsertManagedBlock(source: string, content: string): string {
  const rendered = renderManagedBlock(content);
  const block = findBlockIndices(source);

  if (!block) {
    return source.trim() ? `${source.replace(/\s*$/, "\n\n")}${rendered}\n` : `${rendered}\n`;
  }

  return `${source.slice(0, block.start)}${rendered}${source.slice(block.end)}`;
}

export function removeManagedBlock(source: string): string {
  const block = findBlockIndices(source);
  if (!block) {
    return source;
  }

  const next = `${source.slice(0, block.start)}${source.slice(block.end)}`;
  return next.replace(/\n{3,}/g, "\n\n").trimEnd() + (next.trim() ? "\n" : "");
}

export { BEGIN_MARKER, END_MARKER };
