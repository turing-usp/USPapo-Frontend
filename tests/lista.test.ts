import { describe, expect, test } from 'bun:test';
import { item } from '../nucleo/lista';

describe('item', () => {
  test('reads inside the list and nothing past either end', () => {
    expect(item(['a', 'b', 'c'], 0)).toBe('a');
    expect(item(['a', 'b', 'c'], 2)).toBe('c');
    expect(item(['a', 'b', 'c'], 3)).toBeUndefined();
    expect(item([], 0)).toBeUndefined();
  });

  test('a negative index is undefined, never an element counted from the end', () => {
    expect(item(['a', 'b', 'c'], -1)).toBeUndefined();
    expect(item(['a', 'b', 'c'], -2)).toBeUndefined();
  });
});
