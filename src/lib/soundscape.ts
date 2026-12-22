export type SoundscapeId = 'off' | 'rain' | 'brown' | 'wind';

export const SOUNDSCAPES: { id: SoundscapeId; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'rain', label: 'Rain' },
  { id: 'brown', label: 'Brown' },
  { id: 'wind', label: 'Wind' },
];

let ctx: AudioContext | null = null;
let stopCurrent: (() => void) | null = null;

function createNoiseBuffer(ac: AudioContext, type: 'pink' | 'brown', seconds = 4): AudioBuffer {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);

  if (type === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
  } else {
    // Paul Kellet's refined pink noise approximation
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buf;
}

export function playSoundscape(id: SoundscapeId): void {
  if (stopCurrent) {
    stopCurrent();
    stopCurrent = null;
  }
  if (id === 'off') return;

  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const ac = ctx;

    const src = ac.createBufferSource();
    src.buffer = createNoiseBuffer(ac, id === 'brown' ? 'brown' : 'pink');
    src.loop = true;

    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.001, ac.currentTime);

    let lfo: OscillatorNode | null = null;
    if (id === 'rain') {
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      gain.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + 0.6);
    } else if (id === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      gain.gain.exponentialRampToValueAtTime(0.28, ac.currentTime + 0.6);
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 1.4;
      lfo = ac.createOscillator();
      lfo.frequency.value = 0.12;
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain).connect(filter.frequency);
      lfo.start();
      gain.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + 0.6);
    }

    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();

    stopCurrent = () => {
      try {
        gain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.08);
        setTimeout(() => {
          try {
            src.stop();
            lfo?.stop();
            src.disconnect();
            filter.disconnect();
            gain.disconnect();
          } catch {
            /* already stopped */
          }
        }, 250);
      } catch {
        /* ignore */
      }
    };
  } catch {
    /* Web Audio unavailable */
  }
}
