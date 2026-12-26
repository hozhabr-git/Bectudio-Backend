export function liveThoughts({
  label,
  prompt = "",
  skillLines = [],
}: {
  label: string;
  prompt?: string;
  skillLines?: readonly string[];
}): string[] {
  if (label === "Opening") return ["Opening the picture."];
  if (label === "Generating") {
    return [
      "Using the confirmed scene.",
      "Reading the skill lines for this picture.",
      "Preparing the products and the panel.",
      "Generating the image.",
    ];
  }

  const lines = ["Reading the request."];
  if (/کپی\s*رایت|copy\s*writer/i.test(prompt)) {
    lines.push("Opening the copywriter skill.");
  }
  if (/سناریو|scenario/i.test(prompt)) {
    lines.push("This request asks for a new scenario.");
  }
  if (skillLines.length > 0) {
    for (const line of skillLines) {
      lines.push(`Reading skill line: ${line}`);
    }
  } else {
    lines.push("Reading the first skill line.");
    lines.push("Reading the next skill line.");
    lines.push("Checking that line against the request.");
  }
  if (/سناریو|scenario/i.test(prompt)) {
    lines.push("Writing a new scenario from the skill.");
  } else if (/کپی\s*رایت|copy\s*writer/i.test(prompt)) {
    lines.push("Writing the copy from the skill.");
  } else {
    lines.push("Writing the answer from the skill.");
  }
  return lines;
}
