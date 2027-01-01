import { describe, it, expect } from 'vitest';
import { buildBackupPayload, parseBackupJson, escapeCsvCell, buildRecordsCsv, sanitizeImportedSettings, BackupValidationError } from './backup';
import type { AppSettings, HotpotRecord } from '../domain/types';

const rec: HotpotRecord = {
  id: 'r1', schemaVersion: 1, date: '2027-02-14', scene: 'home', shopName: '家里, "厨房"', broths: ['tomato'],
  spicyLevel: 1, ingredients: ['fat_beef'], amountCents: 12345, peopleCount: 2, rating: 5, note: '=SUM(A1:A2)', createdAt: 1, updatedAt: 2,
};
const settings: AppSettings = { selectedYear: 2027, theme: 'light', seasonMode: false, ai: { provider: 'qwen', apiKey: 'sk-secret-key', model: 'qwen3.6-plus', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', useProxy: false, autoRecognize: true } };

describe('backup.ts 备份恢复与安全', () => {
  it('导出备份剔除 API Key 与示例数据', () => {
    const payload = buildBackupPayload({ records: [rec, { ...rec, id: 's', isSample: true }], goals: [], sauces: [], settings, photos: [] });
    expect(payload.settings.ai.apiKey).toBe('');
    expect(payload.records.length).toBe(1);
  });
  it('合法备份 round-trip 还原记录', () => {
    const text = JSON.stringify(buildBackupPayload({ records: [rec], goals: [{ year: 2027, targetCount: 60 }], sauces: [], settings, photos: [] }));
    const parsed = parseBackupJson(text);
    expect(parsed.records.length).toBe(1);
    expect(parsed.records[0].amountCents).toBe(12345);
    expect(parsed.goals[0].targetCount).toBe(60);
  });
  it('拒绝非 JSON、非本应用文件、不支持的版本号', () => {
    expect(() => parseBackupJson('not json')).toThrow(BackupValidationError);
    expect(() => parseBackupJson('{"app":"other","schemaVersion":1,"records":[]}')).toThrow(BackupValidationError);
    expect(() => parseBackupJson('{"app":"hotpot-log","schemaVersion":99,"records":[]}')).toThrow(BackupValidationError);
  });
  it('跳过非法日期或无锅底记录，重复 id 重新分配防止覆盖', () => {
    const payload = buildBackupPayload({ records: [rec], goals: [], sauces: [], settings, photos: [] });
    payload.records.push({ ...rec, id: 'r1', date: '2027-02-29' } as any, { ...rec, id: 'r1', broths: [] });
    payload.records.push({ ...rec, id: 'r1', date: '2027-03-01' });
    const parsed = parseBackupJson(JSON.stringify(payload));
    expect(parsed.records.length).toBe(2);
    expect(new Set(parsed.records.map(r => r.id)).size).toBe(2);
  });
  it('CSV 防公式注入与引号逗号转义并带 UTF-8 BOM', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('\t=CMD()')).toBe("'\t=CMD()");
    expect(escapeCsvCell('\r+1')).toBe('"\'\r+1"');
    expect(escapeCsvCell('  @SUM(A1)')).toBe("'  @SUM(A1)");
    expect(escapeCsvCell('a,b"c')).toBe('"a,b""c"');
    const csv = buildRecordsCsv([rec], k => k, k => k, s => s);
    expect(csv.charCodeAt(0)).toBe(0xFEFF);
    expect(csv).toContain("'=SUM(A1:A2)");
  });
  it('sanitizeImportedSettings 只保留合法界面设置，丢弃 AI 配置等任意字段', () => {
    const cleaned = sanitizeImportedSettings({ selectedYear: 2026, theme: 'dark', seasonMode: true, ai: { apiKey: 'sk-evil', useProxy: false }, evil: 'x' });
    expect(cleaned).toEqual({ selectedYear: 2026, theme: 'dark', seasonMode: true });
    expect(sanitizeImportedSettings({ selectedYear: 1999, theme: 'neon', seasonMode: 'yes' })).toEqual({});
  });
  it('拒绝超过 20000 条记录或超大文本备份', () => {
    const huge = { app: 'hotpot-log', schemaVersion: 1, records: Array.from({ length: 20001 }, (_, i) => ({ ...rec, id: 'id' + i })) };
    expect(() => parseBackupJson(JSON.stringify(huge))).toThrow(/20000/);
    expect(() => parseBackupJson('x'.repeat(80_000_001))).toThrow(BackupValidationError);
  });
});

