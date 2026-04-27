import { parse, stringify } from "smol-toml";
import { mergeManagedJson, removeManagedJson, type JsonValue } from "./json.js";

export interface TomlMergeResult {
  content: string;
  warnings: string[];
}

export function mergeManagedToml(
  source: string,
  managed: Record<string, JsonValue>,
  ownedPaths: string[][]
): TomlMergeResult {
  const base = source.trim() ? (parse(source) as Record<string, JsonValue>) : {};
  const merged = mergeManagedJson(base, managed, ownedPaths);
  return {
    content: stringify(merged as never),
    warnings: source.includes("#") ? ["TOML comments are not preserved by the parser and may be lost on write."] : []
  };
}

export function removeManagedToml(source: string, ownedPaths: string[][]): TomlMergeResult {
  const base = source.trim() ? (parse(source) as Record<string, JsonValue>) : {};
  const merged = removeManagedJson(base, ownedPaths);
  return {
    content: stringify(merged as never),
    warnings: source.includes("#") ? ["TOML comments are not preserved by the parser and may be lost on write."] : []
  };
}
