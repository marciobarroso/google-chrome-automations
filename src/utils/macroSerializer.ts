import { Macro } from '../models/types';

export class MacroParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MacroParseError';
  }
}

const REQUIRED_MACRO_FIELDS: (keyof Macro)[] = [
  'id',
  'name',
  'targetUrl',
  'siteDomain',
  'siteIcon',
  'actions',
  'loopConfig',
  'createdAt',
  'updatedAt',
];

export function serialize(macro: Macro): string {
  return JSON.stringify(macro);
}

export function deserialize(json: string): Macro {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new MacroParseError('Invalid JSON string');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new MacroParseError('Macro must be a JSON object');
  }

  const obj = parsed as Record<string, unknown>;

  for (const field of REQUIRED_MACRO_FIELDS) {
    if (!(field in obj)) {
      throw new MacroParseError(`Missing required field: ${field}`);
    }
  }

  if (!Array.isArray(obj.actions)) {
    throw new MacroParseError('Field "actions" must be an array');
  }

  if (typeof obj.loopConfig !== 'object' || obj.loopConfig === null) {
    throw new MacroParseError('Field "loopConfig" must be an object');
  }

  return parsed as Macro;
}

export function prettyPrint(macro: Macro): string {
  return JSON.stringify(macro, null, 2);
}
