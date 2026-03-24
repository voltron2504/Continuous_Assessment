export const cleanUndefined = (obj: unknown): unknown => {
  if (obj === null || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj;

  if (Array.isArray(obj)) {
    return obj.map(cleanUndefined);
  }

  const clean: Record<string, unknown> = {};
  Object.keys(obj as Record<string, unknown>).forEach((key) => {
    const value = (obj as Record<string, unknown>)[key];
    if (value !== undefined) {
      clean[key] = cleanUndefined(value);
    }
  });

  return clean;
};
