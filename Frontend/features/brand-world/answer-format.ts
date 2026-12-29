/** Display-only normalization for PDF bullets and Persian numbered Markdown. */
export function formatBrainAnswer(text: string): string {
  let fenced = false;
  return text.replace(/\r\n?/g, "\n").split("\n").map(line => {
    if (/^\s*```/.test(line)) { fenced = !fenced; return line; }
    if (fenced) return line;
    const trailing = line.match(/^\s*(.+?)\s+[●•▪]\s*$/);
    if (trailing) return `- ${trailing[1].trim()}`;
    return line.replace(/^\s*[●•▪]\s*/, "- ").replace(/^(\s*)([۰-۹٠-٩]+)[.)]\s*/, (_all, space: string, digits: string) => {
      const number = [...digits].map(digit => { const code = digit.charCodeAt(0); return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660); }).join("");
      return `${space}${number}. `;
    });
  }).join("\n");
}
