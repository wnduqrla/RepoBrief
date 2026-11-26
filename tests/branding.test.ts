import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES, messages } from '@/lib/i18n';

const locale = (id: string) =>
  JSON.parse(readFileSync(`public/_locales/${id}/messages.json`, 'utf8')) as Record<string, { message: string }>;

describe('서비스 이름 RepoBrief', () => {
  it('설정 화면에 쓰는 이름', () => {
    for (const { id } of LOCALES) expect(messages(id).options.appName).toBe('RepoBrief');
  });

  it('웹스토어 이름은 RepoBrief로 시작하고 75자 이하, 짧은 이름은 RepoBrief', () => {
    expect(locale('ko').extName!.message).toBe('RepoBrief – GitHub 레포 세 줄 요약');
    expect(locale('en').extName!.message).toBe('RepoBrief – 3-line summaries for GitHub repos');
    for (const { id } of LOCALES) {
      expect(locale(id).extName!.message.length).toBeLessThanOrEqual(75);
      expect(locale(id).extShortName!.message).toBe('RepoBrief');
    }
  });
});
