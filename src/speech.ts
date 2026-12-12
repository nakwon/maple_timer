import type { Config } from './config';
import voices from './voices.json';

// 한국어 목소리를 앞으로
export const sortedVoices = () =>
  speechSynthesis.getVoices().slice().sort((a, b) => Number(b.lang.startsWith('ko')) - Number(a.lang.startsWith('ko')));

function speakBrowser(text: string, cfg: Config) {
  const u = new SpeechSynthesisUtterance(text);
  const v = speechSynthesis.getVoices().find(v => v.name === cfg.voice);
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'ko-KR';
  u.rate = cfg.rate || 1; u.volume = cfg.volume ?? 1;
  speechSynthesis.speak(u);
}

// ---------- 미리 만든 Supertonic 음성 (npm run gen-voices → public/voices/) ----------
const FILES: Record<string, string> = voices.files;
export const SUPERTONIC_STYLE = voices.style;

let audio: AudioContext | null = null;
const ctx = () => (audio ??= new AudioContext());
// 브라우저는 사용자가 한 번 클릭해야 소리를 낼 수 있게 해 줌
addEventListener('pointerdown', () => { void ctx().resume(); });

const clips = new Map<string, Promise<AudioBuffer>>();
function clip(file: string) {
  let c = clips.get(file);
  if (!c) {
    c = fetch(`${import.meta.env.BASE_URL}voices/${file}`)
      .then(r => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.arrayBuffer(); })
      .then(b => ctx().decodeAudioData(b));
    c.catch(() => clips.delete(file));
    clips.set(file, c);
  }
  return c;
}

function play(buf: AudioBuffer, volume: number) {
  const c = ctx(), src = c.createBufferSource(), gain = c.createGain();
  gain.gain.value = volume; src.buffer = buf; src.connect(gain).connect(c.destination);
  return new Promise<void>(res => { src.onended = () => res(); src.start(); });
}

// 알림이 겹치면 순서대로 하나씩 읽음
let queue: Promise<void> = Promise.resolve();

// 미리 만든 문장이면 그 파일을, 아니면 (직접 바꾼 룬 문구, 60초 넘는 알림 등) 브라우저 음성으로 읽음
export function speak(text: string, cfg: Config) {
  const file = cfg.engine === 'supertonic' ? FILES[text] : undefined;
  if (!file) { speakBrowser(text, cfg); return; }
  const buf = clip(file);
  queue = queue.then(async () => {
    try {
      // 아직 클릭이 없어 소리를 못 내면 재생이 끝나지 않으므로 브라우저 음성으로 대신
      if (ctx().state !== 'running') await ctx().resume().catch(() => {});
      if (ctx().state !== 'running') throw new Error('오디오가 꺼져 있음');
      await play(await buf, cfg.volume ?? 1);
    } catch { speakBrowser(text, cfg); }
  });
}
