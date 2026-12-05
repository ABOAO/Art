import { ImageResponse } from 'next/og';
import { getCountryOrDefault } from '@/lib/countries/profiles';
import { publicEnv } from '@/lib/config/env';
import printedGlyphs from './travel-print-glyphs.json';

export const runtime = 'edge';

// Statically referenced files use the Edge asset loader in development and deployment.
const plates = {
  JP: new URL('../../../../public/art/destination-JP.jpg', import.meta.url),
  KR: new URL('../../../../public/art/destination-KR.jpg', import.meta.url),
  TH: new URL('../../../../public/art/destination-TH.jpg', import.meta.url),
  VN: new URL('../../../../public/art/destination-VN.jpg', import.meta.url),
  IT: new URL('../../../../public/art/destination-IT.jpg', import.meta.url),
  CH: new URL('../../../../public/art/destination-CH.jpg', import.meta.url),
  IS: new URL('../../../../public/art/destination-IS.jpg', import.meta.url),
  NZ: new URL('../../../../public/art/destination-NZ.jpg', import.meta.url),
};
const fontUrl = new URL('./travel-print-bold.ttf', import.meta.url);
const availableGlyphs = new Set(printedGlyphs);

async function assetBytes(url: URL) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load card asset (${response.status})`);
  return response.arrayBuffer();
}

// The bundled font covers the quiz text. An invitation or custom campaign can add
// characters that do not occur in the profiles.
async function personalizedFont(text: string) {
  if (!text) return null;
  try {
    const chars = Array.from(new Set(text)).join('');
    const css = await fetch('https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700&text=' +
      encodeURIComponent(chars), { signal: AbortSignal.timeout(2500) });
    if (!css.ok) return null;
    const source = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)\s*format\(['"](?:opentype|truetype)['"]\)/.exec(await css.text());
    if (!source) return null;
    const response = await fetch(source[1], { signal: AbortSignal.timeout(2500) });
    return response.ok ? response.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const country = getCountryOrDefault(params.get('c'));
  const percent = params.get('m');
  const match = percent !== null && /^\d{1,3}$/.test(percent) ? Number(percent) : NaN;
  const referral = params.get('mode') === 'referral';
  const inviterName = Array.from(params.get('name') ?? '').slice(0, 12).join('');
  const story = params.get('size') === 'story';
  const campaign = publicEnv.campaignName;
  const optionalText = (referral ? inviterName : '') + (referral ? '' : campaign);
  const missing = Array.from(optionalText).filter(char => !availableGlyphs.has(char)).join('');
  const [art, font, extraFont] = await Promise.all([
    assetBytes(plates[country.code]), assetBytes(fontUrl), personalizedFont(missing),
  ]);
  const printable = (value: string) => extraFont || Array.from(value).every(char => availableGlyphs.has(char));
  const inviter = inviterName && printable(inviterName) ? inviterName : '你的朋友';
  const heading = referral ? `${inviter} 測出最適合的旅行國家是` : '我的旅行人格是';
  const footer = referral ? '那你呢？60 秒測出你的命定旅行國家' : printable(campaign) ? campaign : '旅行人格測驗';
  const matchLabel = Number.isFinite(match) && match <= 100 ? `旅行契合度 ${match}%` : country.hook;
  const imageWidth = story ? 1080 : 590;
  const imageHeight = story ? 920 : 630;

  return new ImageResponse(
    <div style={{
      display: 'flex', flexDirection: story ? 'column' : 'row', width: '100%', height: '100%',
      backgroundColor: '#f9f2e2', color: '#203b37', fontFamily: 'Travel Print Sans',
    }}>
      {/* Satori accepts an ArrayBuffer directly for embedded artwork. */}
      <img src={art as unknown as string} alt="" width={imageWidth} height={imageHeight}
        style={{ width: imageWidth, height: imageHeight, objectFit: 'cover', flexShrink: 0 }} />
      <div style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        flex: 1, padding: story ? '82px 82px 100px' : '44px 48px 46px',
      }}>
        <div style={{ display: 'flex', fontSize: story ? 40 : 26, lineHeight: 1.4, color: '#536c5f' }}>{heading}</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: story ? 136 : 85, lineHeight: 1.15 }}>{country.name}</div>
          <div style={{ display: 'flex', color: country.accentDeep, fontSize: story ? 62 : 42, marginTop: 12 }}>
            {country.personalityType}
          </div>
          <div style={{ display: 'flex', fontSize: story ? 38 : 28, lineHeight: 1.5, marginTop: story ? 50 : 28 }}>
            {matchLabel}
          </div>
        </div>
        <div style={{
          display: 'flex', color: '#536454', paddingTop: story ? 32 : 18, borderTop: '2px solid #b8ba9f',
          fontSize: story ? 32 : 20,
        }}>{footer}</div>
      </div>
    </div>,
    {
      width: story ? 1080 : 1200, height: story ? 1920 : 630,
      fonts: [
        { name: 'Travel Print Sans', data: font, style: 'normal', weight: 700 },
        ...(extraFont ? [{ name: 'Travel Print Sans', data: extraFont, style: 'normal' as const, weight: 700 as const }] : []),
      ],
    },
  );
}
