// Drawn stand-ins for photos, so the demo family has pictures without using real people.
import type { Photo } from '../types';

type Hair = 'short' | 'long' | 'bun' | 'curly' | 'balding';
interface Look { skin: string; hair: string; style: Hair; top: string; back: string; glasses?: boolean; beard?: boolean }

const FAIR = '#f0c9a8', TAN = '#d9a57c', BROWN = '#a9714b';
const GREY = '#c9c8c5', WHITE = '#ecebe7', DARK = '#33261f', CHESTNUT = '#6f4527', SAND = '#b98b4e', GINGER = '#ad5a2b';

const looks: Record<string, Look> = {
  walter: { skin: FAIR, hair: WHITE, style: 'balding', top: '#5b7a63', back: '#d5e0d3', glasses: true },
  ruth: { skin: FAIR, hair: GREY, style: 'bun', top: '#8c5a7b', back: '#e6d9e2', glasses: true },
  joseph: { skin: TAN, hair: WHITE, style: 'short', top: '#3f5573', back: '#d6dfe9', beard: true },
  elena: { skin: TAN, hair: GREY, style: 'bun', top: '#c2703d', back: '#f0dfcf' },
  thomas: { skin: FAIR, hair: GREY, style: 'short', top: '#2f7f8c', back: '#d2e5e8', beard: true },
  sofia: { skin: TAN, hair: DARK, style: 'long', top: '#b34a6e', back: '#efd8e0' },
  margaret: { skin: FAIR, hair: GREY, style: 'curly', top: '#6a5fae', back: '#dedbee' },
  peter: { skin: FAIR, hair: CHESTNUT, style: 'short', top: '#7b6a5c', back: '#e5dfd8' },
  george: { skin: BROWN, hair: GREY, style: 'balding', top: '#4f8a4b', back: '#d9e6d7', beard: true },
  daniel: { skin: TAN, hair: DARK, style: 'curly', top: '#e8e6e0', back: '#e3cdbb' },
  priya: { skin: BROWN, hair: DARK, style: 'bun', top: '#a58a1f', back: '#ece4c4', glasses: true },
  claire: { skin: FAIR, hair: GINGER, style: 'long', top: '#33404a', back: '#d8dee2' },
  owen: { skin: TAN, hair: DARK, style: 'short', top: '#4a74b8', back: '#d7e0ef' },
  anna: { skin: TAN, hair: CHESTNUT, style: 'long', top: '#1f6f78', back: '#cfe4e4' },
  chris: { skin: FAIR, hair: SAND, style: 'short', top: '#a8443a', back: '#efd9d4', beard: true },
  ben: { skin: TAN, hair: CHESTNUT, style: 'curly', top: '#46608a', back: '#d8e0ea' },
  maya: { skin: BROWN, hair: DARK, style: 'long', top: '#d08a3c', back: '#f3e3cd' },
  nora: { skin: FAIR, hair: SAND, style: 'bun', top: '#e0b13c', back: '#cfe4ee' },
  theo: { skin: FAIR, hair: SAND, style: 'curly', top: '#5e9c76', back: '#e9e2cf' },
};

const svg = (w: number, h: number, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 4}" height="${h * 4}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;

function portrait({ skin, hair, style, top, back, glasses, beard }: Look) {
  const behind = {
    short: '', balding: '',
    long: `<path d="M34 52c0-20 11-31 26-31s26 11 26 31v36H34z" fill="${hair}"/>`,
    bun: `<circle cx="60" cy="17" r="11" fill="${hair}"/>`,
    curly: `<g fill="${hair}"><circle cx="38" cy="45" r="11"/><circle cx="82" cy="45" r="11"/><circle cx="45" cy="31" r="12"/><circle cx="75" cy="31" r="12"/><circle cx="60" cy="26" r="13"/></g>`,
  }[style];
  const fringe = style === 'balding'
    ? `<path d="M37 54c-2-8 0-14 4-18l1 14zM83 54c2-8 0-14-4-18l-1 14z" fill="${hair}"/>`
    : `<path d="M37 51c-2-19 9-29 23-29s25 10 23 29c-4-9-9-13-15-15-9 4-22 4-26 5-3 3-4 6-5 10z" fill="${hair}"/>`;
  return svg(120, 120, `<rect width="120" height="120" fill="${back}"/>${behind}
<path d="M14 120c2-24 20-32 46-32s44 8 46 32z" fill="${top}"/><path d="M50 74h20v16c-4 7-16 7-20 0z" fill="${skin}"/><path d="M50 80c6 5 14 5 20 0v4c-6 5-14 5-20 0z" opacity=".15"/>
<ellipse cx="60" cy="54" rx="22" ry="27" fill="${skin}"/>${beard ? `<path d="M38.500 58c0 16 9 25 21.500 25s21.500-9 21.500-25c-4 7-10 8-21.500 8s-17.500-1-21.500-8z" fill="${hair}"/>` : ''}${fringe}
<g fill="#2b2320"><circle cx="51" cy="54" r="2.200"/><circle cx="69" cy="54" r="2.200"/></g><path d="M53 68c4 4 10 4 14 0" fill="none" stroke="#7a3b30" stroke-width="2.200" stroke-linecap="round"/>
${glasses ? '<g fill="none" stroke="#3b3b3b" stroke-width="1.600"><circle cx="51" cy="54" r="7"/><circle cx="69" cy="54" r="7"/><path d="M58 54h4"/></g>' : ''}`);
}

const lake = svg(160, 120, `<rect width="160" height="120" fill="#f3d9b1"/><circle cx="112" cy="42" r="13" fill="#f6b25e"/><path d="M0 62l30-26 26 20 30-30 34 28 18-12 22 20v10H0z" fill="#5c7d78"/><rect y="66" width="160" height="54" fill="#4f8b9b"/><path d="M98 72h28M92 80h40M102 88h20" stroke="#f6c98a" stroke-width="2"/><path d="M28 90c14 9 46 9 60 0-6 14-12 15-30 15s-24-1-30-15z" fill="#a4502f"/><path d="M62 92l14-28" stroke="#6b4a2f" stroke-width="2"/>`);
const shop = svg(160, 120, `<rect width="160" height="120" fill="#cfe0e6"/><rect x="22" y="26" width="116" height="80" fill="#a65a43"/><rect x="22" y="26" width="116" height="15" fill="#2f4d45"/><path d="M42 34h76" stroke="#f0e4c8" stroke-width="3" stroke-dasharray="7 3"/><path d="M28 48h104l6 14H22z" fill="#e9dcc0"/><path d="M41 48h13l-2 14H37zM67 48h13v14H66zM93 48h13l3 14H95z" fill="#4c7d6d"/><rect x="32" y="66" width="38" height="28" fill="#f7e3a6"/><rect x="92" y="66" width="36" height="28" fill="#f7e3a6"/><rect x="74" y="66" width="14" height="40" fill="#2f4d45"/><rect y="106" width="160" height="14" fill="#8d9899"/>`);
const bakery = svg(160, 120, `<rect width="160" height="120" fill="#e9cfb0"/><rect y="78" width="160" height="42" fill="#8a5a3c"/><ellipse cx="80" cy="82" rx="58" ry="15" fill="#f4f0e6"/><g fill="#d99a4a" stroke="#a96b2a" stroke-width="2"><path d="M36 80a17 15 0 0 1 34 0zM64 84a17 15 0 0 1 34 0zM92 80a17 15 0 0 1 34 0z"/></g><path d="M52 56c-5-7 5-10 0-18M80 58c-5-7 5-10 0-18M108 56c-5-7 5-10 0-18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`);
const kelp = svg(160, 120, `<rect width="160" height="120" fill="#1f6f78"/><path d="M40 0h30L46 120H4zM104 0h20l30 120h-32z" fill="#fff" opacity=".1"/><g fill="none" stroke="#a3a23c" stroke-width="6" stroke-linecap="round"><path d="M26 120c-9-26 10-44 0-74s6-30 3-40M62 120c9-24-8-40 2-64M132 120c-9-28 11-46 1-78s4-24 2-36"/></g><g fill="#f0a35a"><path d="M84 52c8-8 20-8 27 0-7 8-19 8-27 0zM84 52l-9-6v12zM72 88c6-6 15-6 20 0-5 6-14 6-20 0zM72 88l-7-5v10z"/></g><circle cx="105" cy="51" r="1.500"/><circle cx="87" cy="87" r="1.300"/>`);

const scenes: Record<string, string[]> = { walter: [shop, lake], elena: [bakery], thomas: [lake], anna: [kelp, lake] };

export function demoPhotos(id: string): Photo[] {
  const pictures = [...(looks[id] ? [portrait(looks[id])] : []), ...(scenes[id] ?? [])];
  return pictures.map((src, i) => ({ id: `demo-${id}-${i}`, src }));
}
