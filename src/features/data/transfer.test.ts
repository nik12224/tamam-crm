import { describe, expect, it } from 'vitest';
import { buildExport, exportFileName, parseImport } from './transfer';

describe('exportFileName', () => {
  it('использует местную дату', () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 59))).toBe('tamam-crm-2026-01-05.json');
  });
});

describe('buildExport', () => {
  it('даёт формат старой CRM', () => {
    const f = buildExport([{ id: 'a', data: { name: 'Х' } }], [], new Date('2026-12-15T10:00:00Z'));
    expect(f).toEqual({
      v: 1,
      exported: '2026-12-15T10:00:00.000Z',
      leads: [{ id: 'a', data: { name: 'Х' } }],
      sites: [],
    });
  });
});

describe('parseImport', () => {
  it('читает свой же экспорт', () => {
    const text = JSON.stringify(
      buildExport([{ id: 'a', data: { name: 'Х' } }], [{ id: 's', data: {} }]),
    );
    const r = parseImport(text);
    expect(r.ok && r.file.leads).toHaveLength(1);
    expect(r.ok && r.file.sites).toHaveLength(1);
    expect(r.ok && r.skipped).toBe(0);
  });
  it('не JSON даёт понятную ошибку', () => {
    expect(parseImport('привет')).toEqual({
      ok: false,
      error: 'Это не похоже на экспорт. Нужен файл или текст целиком.',
    });
  });
  it('без лидов и сайтов даёт ошибку', () => {
    expect(parseImport('{"v":1}').ok).toBe(false);
    expect(parseImport('[]').ok).toBe(false);
    expect(parseImport('null').ok).toBe(false);
  });
  it('пропускает битые записи и считает их', () => {
    const r = parseImport(
      JSON.stringify({
        leads: [{ id: 'a', data: {} }, { id: '', data: {} }, { id: 'b' }, 5, { id: 'c', data: [] }],
        sites: [{ id: 's', data: { title: 'x' } }],
      }),
    );
    expect(r.ok && r.file.leads.map((l) => l.id)).toEqual(['a']);
    expect(r.ok && r.skipped).toBe(4);
  });
});
