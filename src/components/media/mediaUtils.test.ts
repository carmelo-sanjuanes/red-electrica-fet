import { describe, expect, it } from 'vitest';
import { cleanFileName, describeMedia, formatSize, embedUrl, parseMediaAnswer, parseVideoLink } from './mediaUtils';

describe('parseVideoLink', () => {
  it('reconoce enlaces de YouTube', () => {
    expect(parseVideoLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      kind: 'youtube',
      id: 'dQw4w9WgXcQ',
    });
    expect(parseVideoLink('https://youtu.be/dQw4w9WgXcQ?t=10')).toEqual({ kind: 'youtube', id: 'dQw4w9WgXcQ' });
    expect(parseVideoLink('https://youtube.com/shorts/abcDEF12345')).toEqual({ kind: 'youtube', id: 'abcDEF12345' });
  });

  it('reconoce enlaces de Vimeo', () => {
    expect(parseVideoLink('https://vimeo.com/76979871')).toEqual({ kind: 'vimeo', id: '76979871' });
  });

  it('rechaza otros sitios y textos', () => {
    expect(parseVideoLink('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseVideoLink('hola')).toBeNull();
    expect(parseVideoLink('https://www.youtube.com/watch?v=<script>')).toBeNull();
  });
});

describe('embedUrl', () => {
  it('usa el dominio sin cookies de YouTube', () => {
    expect(embedUrl({ kind: 'youtube', id: 'dQw4w9WgXcQ' })).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(embedUrl({ kind: 'vimeo', id: '76979871' })).toBe('https://player.vimeo.com/video/76979871');
  });
});

describe('describeMedia y parseMediaAnswer', () => {
  it('resume documentos', () => {
    expect(
      describeMedia([
        { kind: 'image', src: 'data:image/png;base64,AA' },
        { kind: 'youtube', id: 'dQw4w9WgXcQ' },
        { kind: 'file', src: 'data:application/pdf;base64,AA', name: 'a.pdf' },
      ]),
    ).toBe('1 foto, 1 video y 1 documento');
    expect(cleanFileName('C:/x/plano<1>.pdf')).toBe('C__x_plano_1_.pdf');
    expect(formatSize(2_500_000)).toBe('2,4 MB');
  });

  it('resume fotos y videos', () => {
    expect(describeMedia([])).toBe('Sin fotos, videos ni documentos');
    expect(
      describeMedia([
        { kind: 'image', src: 'data:image/jpeg;base64,AA==' },
        { kind: 'image', src: 'data:image/jpeg;base64,AA==' },
        { kind: 'youtube', id: 'dQw4w9WgXcQ' },
      ]),
    ).toBe('2 fotos y 1 video');
  });

  it('tolera respuestas vacías o dañadas', () => {
    expect(parseMediaAnswer('')).toEqual([]);
    expect(parseMediaAnswer('{no')).toEqual([]);
    expect(parseMediaAnswer('[{"kind":"youtube","id":"dQw4w9WgXcQ"}]')).toHaveLength(1);
  });
});
