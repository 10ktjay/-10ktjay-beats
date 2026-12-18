import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "public", "audio");
fs.mkdirSync(outDir, { recursive: true });

const SR = 22050;

const beats = [
  { id: "night-shift", bpm: 140, root: 185, flavor: "trap" },
  { id: "gold-hour", bpm: 92, root: 207.65, flavor: "rnb" },
  { id: "cold-block", bpm: 142, root: 130.81, flavor: "drill" },
  { id: "velvet-room", bpm: 88, root: 220, flavor: "boom" },
  { id: "red-alert", bpm: 156, root: 146.83, flavor: "rage" },
  { id: "sun-circuit", bpm: 108, root: 196, flavor: "afro" },
  { id: "quiet-money", bpm: 84, root: 164.81, flavor: "lofi" },
  { id: "boardwalk", bpm: 132, root: 174.61, flavor: "club" },
  { id: "glass-heart", bpm: 120, root: 261.63, flavor: "pop" },
  { id: "after-hours", bpm: 148, root: 233.08, flavor: "plugg" },
];

const flavors = {
  trap: { kick: 0.95, snare: 0.28, hat: 0.14, bass: 0.42, bassDecay: 1.6, lead: 0.1, leadRatio: 2, stab: 0.05, swing: 0, glide: true, shape: "sine" },
  rnb: { kick: 0.55, snare: 0.16, hat: 0.07, bass: 0.28, bassDecay: 1.2, lead: 0.16, leadRatio: 2, stab: 0.18, swing: 0.08, glide: false, shape: "tri" },
  drill: { kick: 0.9, snare: 0.22, hat: 0.18, bass: 0.48, bassDecay: 1.3, lead: 0.08, leadRatio: 1, stab: 0.04, swing: 0, glide: true, shape: "sine" },
  boom: { kick: 0.7, snare: 0.32, hat: 0.1, bass: 0.22, bassDecay: 2.4, lead: 0.08, leadRatio: 1.5, stab: 0.2, swing: 0.12, glide: false, shape: "tri" },
  rage: { kick: 0.85, snare: 0.2, hat: 0.2, bass: 0.34, bassDecay: 2.2, lead: 0.22, leadRatio: 2, stab: 0.08, swing: 0, glide: false, shape: "square" },
  afro: { kick: 0.7, snare: 0.18, hat: 0.16, bass: 0.3, bassDecay: 2, lead: 0.14, leadRatio: 1.5, stab: 0.12, swing: 0.05, glide: false, shape: "tri" },
  lofi: { kick: 0.45, snare: 0.14, hat: 0.06, bass: 0.22, bassDecay: 1.5, lead: 0.12, leadRatio: 2, stab: 0.1, swing: 0.16, glide: false, shape: "sine" },
  club: { kick: 1, snare: 0.16, hat: 0.18, bass: 0.26, bassDecay: 3, lead: 0.12, leadRatio: 2, stab: 0.14, swing: 0, glide: false, shape: "square" },
  pop: { kick: 0.62, snare: 0.2, hat: 0.12, bass: 0.24, bassDecay: 2, lead: 0.18, leadRatio: 2, stab: 0.16, swing: 0, glide: false, shape: "tri" },
  plugg: { kick: 0.8, snare: 0.12, hat: 0.08, bass: 0.36, bassDecay: 1.4, lead: 0.16, leadRatio: 3, stab: 0.1, swing: 0, glide: true, shape: "sine" },
};

function writeWav(file, samples) {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE((sample * 32767) | 0, 44 + i * 2);
  }
  fs.writeFileSync(file, buffer);
}

function addOsc(samples, startTime, dur, freq, amp, decay, glide = 0, shape = "sine") {
  const start = Math.floor(startTime * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len && start + i < samples.length; i += 1) {
    const t = i / SR;
    const f = freq * (1 + glide * Math.exp(-t * 10));
    phase += (2 * Math.PI * f) / SR;
    let wave = Math.sin(phase);
    if (shape === "square") wave = Math.sign(Math.sin(phase));
    if (shape === "tri") wave = (2 / Math.PI) * Math.asin(Math.sin(phase));
    const env = Math.min(1, t / 0.012) * Math.exp(-t * decay);
    samples[start + i] += wave * env * amp;
  }
}

function addNoise(samples, startTime, dur, amp, decay) {
  const start = Math.floor(startTime * SR);
  const len = Math.floor(dur * SR);
  let seed = (12345 + start) >>> 0;
  for (let i = 0; i < len && start + i < samples.length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = seed / 4294967296 * 2 - 1;
    const env = Math.exp((-i / SR) * decay);
    samples[start + i] += white * env * amp;
  }
}

function addKick(samples, time, amp) {
  const start = Math.floor(time * SR);
  const len = Math.floor(0.22 * SR);
  let phase = 0;
  for (let i = 0; i < len && start + i < samples.length; i += 1) {
    const t = i / SR;
    const f = 48 + 130 * Math.exp(-t * 28);
    phase += (2 * Math.PI * f) / SR;
    samples[start + i] += Math.sin(phase) * Math.exp(-t * 14) * amp;
  }
}

function sectionAt(time) {
  if (time < 3.5) return "intro";
  if (time < 8) return "hook";
  return "verse";
}

function renderBeat({ bpm, root, flavor, duration }) {
  const voice = flavors[flavor];
  const samples = new Float32Array(Math.floor(SR * duration));
  const beat = 60 / bpm;
  const step = beat / 2;
  for (let index = 0; index < duration / step; index += 1) {
    const swung = index * step + (index % 2 === 1 ? step * voice.swing : 0);
    if (swung >= duration) break;
    const section = sectionAt(swung);
    const down = index % 2 === 0;
    const barBeat = Math.floor(swung / beat) % 4;
    const intro = section === "intro";
    const hook = section === "hook";
    const clubKick = flavor === "club" && barBeat !== 2;

    if ((down && (!intro || barBeat === 0)) || clubKick) {
      addKick(samples, swung, intro ? voice.kick * 0.4 : voice.kick);
    }
    if (!intro && down && (barBeat === 1 || barBeat === 3)) {
      addNoise(samples, swung, 0.16, voice.snare, 22);
      addOsc(samples, swung, 0.12, 196, voice.snare * 0.35, 18);
    }
    addNoise(samples, swung, hook && !down ? 0.09 : 0.035, voice.hat * (down ? 0.7 : 1), hook && !down ? 16 : 48);
    if (down) {
      const glide = voice.glide && barBeat === 0 ? 0.5 : 0;
      addOsc(samples, swung, beat * 0.95, root / 2, intro ? voice.bass * 0.45 : voice.bass, voice.bassDecay, glide);
    }
    if (hook && down) {
      addOsc(samples, swung, beat * 0.8, root * voice.leadRatio, voice.lead, 3.2, 0, voice.shape);
      addOsc(samples, swung, beat * 0.45, root * 1.5, voice.stab, 6, 0, "tri");
    }
    if (section === "verse" && down && barBeat % 2 === 0) {
      addOsc(samples, swung, beat * 0.7, root, voice.lead * 0.55, 4, 0, voice.shape);
    }
  }
  return samples;
}

function renderMix(duration) {
  const samples = new Float32Array(Math.floor(SR * duration));
  const beat = 60 / 96;
  const melody = [440, 494, 523, 587, 523, 494, 440, 392];
  for (let index = 0; index < duration / beat; index += 1) {
    const time = index * beat;
    addKick(samples, time, 0.82);
    if (index % 4 === 2) {
      addNoise(samples, time, 0.18, 0.26, 18);
      addOsc(samples, time, 0.12, 196, 0.08, 16);
    }
    addNoise(samples, time + beat / 2, 0.04, 0.11, 42);
    const chord = [1, 1.25, 1.5][index % 3];
    addOsc(samples, time, beat * 0.92, 220 * chord, 0.14, 2.2, 0, "tri");
    addOsc(samples, time, beat * 0.92, 220 * chord * 1.5, 0.07, 2.2, 0, "tri");
    addOsc(samples, time, beat * 0.62, melody[index % melody.length], 0.13, 3.1);
    addOsc(samples, time, beat * 0.9, index % 8 < 4 ? 110 : 98, 0.32, 1.7);
  }
  return samples;
}

function process(samples, mode) {
  const out = new Float32Array(samples.length);
  let low = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / SR;
    const sample = samples[i];
    if (mode === "raw") {
      low += (sample - low) * 0.08;
      const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.3 * t);
      const hiss = ((i * 17) % 100) / 100 - 0.5;
      out[i] = low * 0.42 * lfo + hiss * 0.012;
    } else {
      low += (sample - low) * 0.62;
      const high = sample - low;
      out[i] = Math.tanh((low * 1.15 + high * 1.45) * 1.7) * 0.86;
    }
  }
  let peak = 0;
  for (let i = 0; i < out.length; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.98) {
    const gain = 0.98 / peak;
    for (let i = 0; i < out.length; i += 1) out[i] *= gain;
  }
  return { audio: out, peak };
}

for (const beat of beats) {
  const dry = renderBeat({ ...beat, duration: 12 });
  const mastered = process(dry, "master");
  writeWav(path.join(outDir, `${beat.id}.wav`), mastered.audio);
  console.log(`${beat.id} peak ${mastered.peak.toFixed(3)}`);
}

const mix = renderMix(18);
const raw = process(mix, "raw");
const master = process(mix, "master");
writeWav(path.join(outDir, "raw-mix.wav"), raw.audio);
writeWav(path.join(outDir, "mastered-mix.wav"), master.audio);
console.log(`raw-mix peak ${raw.peak.toFixed(3)}`);
console.log(`mastered-mix peak ${master.peak.toFixed(3)}`);
