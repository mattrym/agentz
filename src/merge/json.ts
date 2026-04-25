export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function setAtPath(target: Record<string, JsonValue>, path: string[], value: JsonValue): void {
  let current: Record<string, JsonValue> = target;
  for (let index = 0; index < path.length - 1; index += 1) {
    const segment = path[index]!;
    const next = current[segment];
    if (typeof next !== "object" || next === null || Array.isArray(next)) {
      current[segment] = {};
    }
    current = current[segment] as Record<string, JsonValue>;
  }
  current[path[path.length - 1]!] = clone(value);
}

function deleteAtPath(target: Record<string, JsonValue>, path: string[]): void {
  let current: Record<string, JsonValue> = target;
  for (let index = 0; index < path.length - 1; index += 1) {
    const segment = path[index]!;
    const next = current[segment];
    if (typeof next !== "object" || next === null || Array.isArray(next)) {
      return;
    }
    current = next as Record<string, JsonValue>;
  }
  delete current[path[path.length - 1]!];
}

function getAtPath(target: Record<string, JsonValue>, path: string[]): JsonValue | undefined {
  let current: JsonValue = target;
  for (const segment of path) {
    if (typeof current !== "object" || current === null || Array.isArray(current)) {
      return undefined;
    }
    current = (current as Record<string, JsonValue>)[segment];
  }
  return current;
}

export function mergeManagedJson(
  base: Record<string, JsonValue>,
  managed: Record<string, JsonValue>,
  ownedPaths: string[][]
): Record<string, JsonValue> {
  const result = clone(base);
  for (const ownedPath of ownedPaths) {
    const value = getAtPath(managed, ownedPath);
    if (value !== undefined) {
      setAtPath(result, ownedPath, value);
    }
  }
  return result;
}

export function removeManagedJson(
  base: Record<string, JsonValue>,
  ownedPaths: string[][]
): Record<string, JsonValue> {
  const result = clone(base);
  for (const ownedPath of ownedPaths) {
    deleteAtPath(result, ownedPath);
  }
  return result;
}
