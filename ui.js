const SIGNATURE = "اللي بينيكك ✨『𝓐𝓱𝓶𝓮𝓭』✨";

function renderBox(title, lines, includeSignature = true) {
  const safeTitle = String(title || "BOT").trim();
  const bodyLines = Array.isArray(lines) ? lines.map((l) => String(l)) : [String(lines || "")];
  if (includeSignature) {
    bodyLines.push("");
    bodyLines.push(SIGNATURE);
  }
  const contentWidth = Math.max(
    safeTitle.length + 4,
    ...bodyLines.map((line) => line.length),
    24
  );
  const top = "╭" + "─".repeat(contentWidth + 2) + "╮";
  const header = "│ *" + safeTitle.padEnd(contentWidth + 1, " ") + "│";
  const divider = "├" + "─".repeat(contentWidth + 2) + "┤";
  const body = bodyLines.map((line) => "│ " + line.padEnd(contentWidth + 1, " ") + "│");
  const bottom = "╰" + "─".repeat(contentWidth + 2) + "╯";
  return [top, header, divider, ...body, bottom].join("\n");
}

module.exports = { renderBox, SIGNATURE };
