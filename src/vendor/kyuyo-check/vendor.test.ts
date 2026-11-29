import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// core/*.js は kyuyo-check からのコピー。直接書き換えられていないことを SOURCE.md の SHA-256 で確かめる。
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

describe('vendor: kyuyo-check core', () => {
  const source = readFileSync(here('./SOURCE.md'), 'utf8');
  const listed = [...source.matchAll(/^([0-9a-f]{64})\s+(core\/\S+\.js)$/gm)];

  it('SOURCE.md に 4 ファイルのハッシュがある', () => {
    expect(listed.map((m) => m[2]).sort()).toEqual([
      'core/checks.js',
      'core/data.js',
      'core/index.js',
      'core/util.js',
    ]);
  });

  it.each(listed.map((m) => [m[2], m[1]]))('%s は取り込み時のまま', (file, hash) => {
    const actual = createHash('sha256').update(readFileSync(here('./' + file))).digest('hex');
    expect(actual).toBe(hash);
  });
});
