// Helpers for the website content editors.

// A new item with the same fields as an existing one, and nothing filled in.
export function blankLike<T>(template: T): T {
  if (Array.isArray(template)) return template.slice(0, 1).map(blankLike) as T;
  if (template && typeof template === "object") {
    return Object.fromEntries(Object.entries(template).map(([key, value]) => [key, blankLike(value)])) as T;
  }
  if (typeof template === "string") return "" as T;
  return template;
}

export function missingAddresses(links: { url?: string | null }[] = []): number {
  return links.filter((link) => !link.url?.trim()).length;
}

export function isSiteDate(value: string): boolean {
  return /^\d{2}-\d{2}-\d{4}$/.test(value.trim());
}
