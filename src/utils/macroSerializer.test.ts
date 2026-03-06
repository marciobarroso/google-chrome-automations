import { describe, it, expect } from 'vitest';
import { serialize, deserialize, prettyPrint, MacroParseError } from './macroSerializer';
import { ActionType, Macro } from '../models/types';

function createTestMacro(): Macro {
  return {
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'Test Macro',
    targetUrl: 'https://example.com/page',
    siteDomain: 'example.com',
    siteIcon: 'globe',
    actions: [
      { id: 'a1', type: ActionType.LEFT_CLICK, position: 0, x: 100, y: 200 },
      { id: 'a2', type: ActionType.WAIT, position: 1, mode: 'fixed' as const, fixedTimeMs: 1000 },
    ],
    loopConfig: { mode: 'once' },
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };
}

describe('MacroSerializer', () => {
  describe('serialize', () => {
    it('should produce a valid JSON string', () => {
      const macro = createTestMacro();
      const json = serialize(macro);
      expect(() => JSON.parse(json)).not.toThrow();
    });

    it('should contain all macro fields', () => {
      const macro = createTestMacro();
      const json = serialize(macro);
      const parsed = JSON.parse(json);
      expect(parsed.id).toBe(macro.id);
      expect(parsed.name).toBe(macro.name);
      expect(parsed.actions).toHaveLength(2);
    });
  });

  describe('deserialize', () => {
    it('should round-trip a valid macro', () => {
      const macro = createTestMacro();
      const result = deserialize(serialize(macro));
      expect(result).toEqual(macro);
    });

    it('should throw MacroParseError on invalid JSON', () => {
      expect(() => deserialize('not json')).toThrow(MacroParseError);
    });

    it('should throw MacroParseError on non-object JSON', () => {
      expect(() => deserialize('"hello"')).toThrow(MacroParseError);
      expect(() => deserialize('42')).toThrow(MacroParseError);
      expect(() => deserialize('[]')).toThrow(MacroParseError);
      expect(() => deserialize('null')).toThrow(MacroParseError);
    });

    it('should throw MacroParseError when required fields are missing', () => {
      const incomplete = JSON.stringify({ id: '123', name: 'test' });
      expect(() => deserialize(incomplete)).toThrow(MacroParseError);
      expect(() => deserialize(incomplete)).toThrow(/Missing required field/);
    });

    it('should throw MacroParseError when actions is not an array', () => {
      const macro = createTestMacro();
      const obj = { ...macro, actions: 'not-an-array' };
      expect(() => deserialize(JSON.stringify(obj))).toThrow(MacroParseError);
      expect(() => deserialize(JSON.stringify(obj))).toThrow(/actions/);
    });

    it('should throw MacroParseError when loopConfig is not an object', () => {
      const macro = createTestMacro();
      const obj = { ...macro, loopConfig: 'invalid' };
      expect(() => deserialize(JSON.stringify(obj))).toThrow(MacroParseError);
      expect(() => deserialize(JSON.stringify(obj))).toThrow(/loopConfig/);
    });
  });

  describe('prettyPrint', () => {
    it('should produce valid JSON', () => {
      const macro = createTestMacro();
      const pretty = prettyPrint(macro);
      expect(() => JSON.parse(pretty)).not.toThrow();
    });

    it('should produce indented output', () => {
      const macro = createTestMacro();
      const pretty = prettyPrint(macro);
      expect(pretty).toContain('\n');
      expect(pretty).toContain('  ');
    });

    it('should preserve all fields when parsed back', () => {
      const macro = createTestMacro();
      const pretty = prettyPrint(macro);
      const parsed = JSON.parse(pretty);
      expect(parsed).toEqual(macro);
    });
  });
});
