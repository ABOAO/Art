import { ImageResponse } from 'next/og';
import { getCountryOrDefault } from '@/lib/countries/profiles';
import { publicEnv } from '@/lib/config/env';

export const runtime = 'edge';

/**
 * Google Fonts 的 CSS2 API 支援 text= 參數，只回傳包含指定字元的子集字型，
 * 因此中文字型也能在 Edge 上快速載入（完整 CJK 字型會太大）。
 * 不帶 User-Agent 時 Google 會回 truetype，正好是 satori 支援的格式。
 */
async function loadFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const unique = Array.from(new Set(text.split(''))).join('');
    const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700&text=${encodeURIComponent(unique)}`;
    const css = await fetch(cssUrl).then((response) => response.text());
    const match = /src: url\((.+?)\) format\('(opentype|truetype)'\)/.exec(css);
    if (!match) return null;
    return await fetch(match[1]).then((response) => response.arrayBuffer());
  } catch (error) {
    console.error('[og] font load failed', error);
    return null;
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const country = getCountryOrDefault(params.get('c'));
  const match = Number.parseInt(params.get('m') ?? '', 10);
  const mode = params.get('mode') === 'referral' ? 'referral' : 'result';
  const inviterName = (params.get('name') ?? '').slice(0, 12);
  const story = params.get('size') === 'story';

  const width = story ? 1080 : 1200;
  const height = story ? 1920 : 630;

  const heading =
    mode === 'referral'
      ? `${inviterName || '你的朋友'} 測出最適合的旅行國家是`
      : '我的旅行人格是';
  const footer = mode === 'referral' ? '那你呢？60 秒測出你的命定旅行國家' : publicEnv.campaignName;
  const matchLabel = Number.isFinite(match) ? `旅行契合度 ${match}%` : country.hook;

  const fontText = `${heading}${country.name}${country.personalityType}${matchLabel}${footer}0123456789%｜`;
  const font = await loadFont(fontText);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: story ? '120px 90px' : '80px 90px',
          background: `linear-gradient(150deg, ${country.accentSoft} 0%, #FBF9F5 55%, ${country.accentSoft} 100%)`,
          color: '#14181F',
          fontFamily: font ? 'Noto Sans TC' : 'sans-serif',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: story ? -220 : -180,
            right: story ? -160 : -120,
            width: story ? 760 : 620,
            height: story ? 760 : 620,
            borderRadius: 9999,
            background: country.accent,
            opacity: 0.14,
          }}
        />

        <div style={{ display: 'flex', fontSize: story ? 40 : 34, color: country.accentDeep, opacity: 0.9 }}>
          {heading}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 28, marginTop: story ? 40 : 24 }}>
          <div style={{ display: 'flex', fontSize: story ? 150 : 120 }}>{country.flag}</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: story ? 130 : 104, lineHeight: 1.05, fontWeight: 700 }}>
              {country.name}
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: story ? 52 : 44,
                marginTop: 12,
                color: country.accent,
                fontWeight: 700,
              }}
            >
              {country.personalityType}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            marginTop: story ? 56 : 36,
            padding: story ? '20px 36px' : '16px 30px',
            borderRadius: 9999,
            background: '#FFFFFF',
            border: `2px solid ${country.accent}`,
            color: country.accentDeep,
            fontSize: story ? 42 : 34,
            fontWeight: 700,
            alignSelf: 'flex-start',
          }}
        >
          {matchLabel}
        </div>

        <div
          style={{
            display: 'flex',
            marginTop: story ? 80 : 46,
            fontSize: story ? 40 : 30,
            color: '#6F7A87',
          }}
        >
          {footer}
        </div>
      </div>
    ),
    {
      width,
      height,
      emoji: 'twemoji',
      fonts: font
        ? [{ name: 'Noto Sans TC', data: font, style: 'normal' as const, weight: 700 as const }]
        : [],
    },
  );
}
