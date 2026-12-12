// 알림 음성을 Supertonic 3 (목소리 F1)으로 미리 만들어 public/voices/에 WAV로 저장
//   npm run gen-voices
// 모델(~400MB)은 처음 한 번 scripts/.cache/에 받아 둠. 페이지는 만들어 둔 파일만 재생하므로 모델이 필요 없음
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-node';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'scripts', '.cache');
const OUT = join(ROOT, 'public', 'voices');
const REPO = 'https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/aafc6e32416a594460b32413efc49d7fe4ce6d46';
const STYLE = 'F1', SPEED = 1.1, TOTAL_STEP = 16, OUT_RATE = 22050;

// 만들 문장: 파일 이름 → 문장. 알림 시점은 1~60초까지
const PHRASES = { rune: '룬이 생성되었습니다' };
for (let n = 1; n <= 60; n++) {
  PHRASES[`buff-${n}`] = `버프 종료 ${n}초 전`;
  PHRASES[`booster-${n}`] = `부스터 종료 ${n}초 전`;
}

async function get(path) {
  const file = join(CACHE, path);
  if (!existsSync(file)) {
    console.log('다운로드', path);
    const res = await fetch(`${REPO}/${path}`);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}
const json = async path => JSON.parse(readFileSync(await get(path), 'utf8'));
const session = async name => ort.InferenceSession.create(await get(`onnx/${name}.onnx`));

const cfgs = await json('onnx/tts.json'), indexer = await json('onnx/unicode_indexer.json');
const [dp, textEnc, vectorEst, vocoder] = await Promise.all(['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder'].map(session));
const st = await json(`voice_styles/${STYLE}.json`);
const styleTtl = new ort.Tensor('float32', Float32Array.from(st.style_ttl.data.flat(Infinity)), st.style_ttl.dims);
const styleDp = new ort.Tensor('float32', Float32Array.from(st.style_dp.data.flat(Infinity)), st.style_dp.dims);

// 공식 예제(helper.js)의 추론 과정을 배치 1로 옮긴 것
async function synth(text) {
  const t = `<ko>${text.normalize('NFKD')}.</ko>`, ids = [];
  for (let j = 0; j < t.length; j++) { const cp = t.codePointAt(j); ids.push(BigInt(cp < indexer.length ? indexer[cp] : -1)); }
  const len = ids.length;
  const textIds = new ort.Tensor('int64', BigInt64Array.from(ids), [1, len]);
  const textMask = new ort.Tensor('float32', new Float32Array(len).fill(1), [1, 1, len]);
  const { duration } = await dp.run({ text_ids: textIds, style_dp: styleDp, text_mask: textMask });
  const dur = duration.data[0] / SPEED;
  const { text_emb } = await textEnc.run({ text_ids: textIds, style_ttl: styleTtl, text_mask: textMask });
  const { ae, ttl } = cfgs, chunk = ae.base_chunk_size * ttl.chunk_compress_factor, dim = ttl.latent_dim * ttl.chunk_compress_factor;
  const latentLen = Math.ceil(Math.floor(dur * ae.sample_rate) / chunk);
  let xt = new Float32Array(dim * latentLen);
  for (let i = 0; i < xt.length; i++) xt[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
  const latentMask = new ort.Tensor('float32', new Float32Array(latentLen).fill(1), [1, 1, latentLen]);
  const totalStep = new ort.Tensor('float32', new Float32Array([TOTAL_STEP]), [1]);
  for (let step = 0; step < TOTAL_STEP; step++) {
    const out = await vectorEst.run({
      noisy_latent: new ort.Tensor('float32', xt, [1, dim, latentLen]), text_emb, style_ttl: styleTtl,
      latent_mask: latentMask, text_mask: textMask, current_step: new ort.Tensor('float32', new Float32Array([step]), [1]), total_step: totalStep,
    });
    xt = new Float32Array(out.denoised_latent.data);
  }
  const { wav_tts } = await vocoder.run({ latent: new ort.Tensor('float32', xt, [1, dim, latentLen]) });
  return { wav: wav_tts.data.slice(0, Math.floor(dur * ae.sample_rate)), rate: ae.sample_rate };
}

// 44.1kHz → 22.05kHz (두 샘플 평균), 16비트 모노 WAV
function toWav(wav, rate) {
  const step = rate / OUT_RATE, n = Math.floor(wav.length / step), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0; const a = Math.floor(i * step), b = Math.floor((i + 1) * step);
    for (let k = a; k < b; k++) s += wav[k];
    pcm[i] = Math.round(Math.max(-1, Math.min(1, s / (b - a))) * 32767);
  }
  const buf = Buffer.alloc(44 + pcm.byteLength);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + pcm.byteLength, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(OUT_RATE, 24); buf.writeUInt32LE(OUT_RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(pcm.byteLength, 40);
  Buffer.from(pcm.buffer).copy(buf, 44);
  return buf;
}

mkdirSync(OUT, { recursive: true });
const manifest = {};
for (const [name, text] of Object.entries(PHRASES)) {
  const { wav, rate } = await synth(text);
  writeFileSync(join(OUT, `${name}.wav`), toWav(wav, rate));
  manifest[text] = `${name}.wav`;
  process.stdout.write(`\r${Object.keys(manifest).length}/${Object.keys(PHRASES).length} ${text}        `);
}
// 페이지는 이 목록에 있는 문장만 파일로 재생하고, 없는 문장은 브라우저 음성으로 읽음
writeFileSync(join(ROOT, 'src', 'voices.json'), JSON.stringify({ style: STYLE, files: manifest }, null, 1) + '\n');
console.log(`\n완료: public/voices/ (${Object.keys(manifest).length}개)`);
