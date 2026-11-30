import { describe, expect, it } from 'vitest';
import { describeMedia, embedUrl, parseMediaAnswer, parseVideoLink } from './mediaUtils';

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
  it('resume fotos y videos', () => {
    expect(describeMedia([])).toBe('Sin fotos ni videos');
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
