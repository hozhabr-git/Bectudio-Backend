const INTERNAL_CITATION_MARKER =
  /\uE200(?:file)?cite(?:\uE202[^\uE201]*)+\uE201/giu;

const INCOMPLETE_INTERNAL_CITATION_MARKER = /^\uE200(?:file)?cite/iu;

/**
 * Removes provider-internal citation tokens such as
 * `\uE200filecite\uE202turn0file3\uE201` before they reach users or persistence.
 */
export function sanitizeAgentOutputText(text: string): string {
  return text.replace(INTERNAL_CITATION_MARKER, "");
}

/** Recursively sanitizes text fields in structured agent output. */
export function sanitizeAgentOutputValue<T>(value: T): T {
  if (typeof value === "string") {
    return sanitizeAgentOutputText(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAgentOutputValue(item)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        sanitizeAgentOutputValue(item),
      ]),
    ) as T;
  }
  return value;
}

/**
 * Keeps a citation marker private until its closing delimiter arrives, so a
 * marker split across multiple Responses API deltas is never flashed in UI.
 */
export function createAgentOutputStreamSanitizer() {
  let pending = "";

  return {
    push(chunk: string) {
      pending += chunk;
      let visible = "";

      while (pending) {
        const markerStart = pending.indexOf("\uE200");
        if (markerStart === -1) {
          visible += pending;
          pending = "";
          break;
        }

        visible += pending.slice(0, markerStart);
        pending = pending.slice(markerStart);

        const markerEnd = pending.indexOf("\uE201");
        if (markerEnd === -1) break;

        const candidate = pending.slice(0, markerEnd + 1);
        visible += sanitizeAgentOutputText(candidate);
        pending = pending.slice(markerEnd + 1);
      }

      return visible;
    },
    flush() {
      const visible = INCOMPLETE_INTERNAL_CITATION_MARKER.test(pending)
        ? ""
        : sanitizeAgentOutputText(pending);
      pending = "";
      return visible;
    },
  };
}
