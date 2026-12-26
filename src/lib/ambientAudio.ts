/**
 * Zero-asset procedural Web Audio ambient soundscape mixer.
 * Generates Midnight Rain, Warm Tanpura Drone, Fireside Crackle, and Distant Wind
 * directly in the browser with zero external audio downloads or bandwidth cost.
 */

export type SoundscapeId = "rain" | "tanpura" | "hearth" | "wind";

interface ChannelNode {
  gain: GainNode;
  stop: () => void;
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private channels = new Map<SoundscapeId, ChannelNode>();

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink/brown noise blend for organic warmth
      data[i] = (last + 0.04 * white) / 1.04;
      last = data[i];
      data[i] *= 2.4;
    }
    return buffer;
  }

  private buildChannel(id: SoundscapeId): ChannelNode {
    const ctx = this.ensureContext();
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.connect(this.master!);

    const cleanups: Array<() => void> = [];

    if (id === "rain") {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1150;
      bp.Q.value = 0.45;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 260;
      src.connect(bp);
      bp.connect(hp);
      hp.connect(out);
      src.start();
      cleanups.push(() => src.stop());
    } else if (id === "wind") {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 5);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 420;
      lp.Q.value = 3.5;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      src.connect(lp);
      lp.connect(out);
      src.start();
      lfo.start();
      cleanups.push(() => {
        src.stop();
        lfo.stop();
      });
    } else if (id === "hearth") {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 3);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 320;
      src.connect(lp);
      lp.connect(out);
      src.start();
      cleanups.push(() => src.stop());

      // Occasional warm crackle pops
      const interval = window.setInterval(() => {
        if (!this.ctx || out.gain.value < 0.01) return;
        const pop = ctx.createOscillator();
        const pg = ctx.createGain();
        pop.frequency.value = 800 + Math.random() * 1400;
        pop.type = "triangle";
        pg.gain.setValueAtTime(0.06 * Math.random(), ctx.currentTime);
        pg.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.035);
        pop.connect(pg);
        pg.connect(out);
        pop.start();
        pop.stop(ctx.currentTime + 0.04);
      }, 420);
      cleanups.push(() => window.clearInterval(interval));
    } else if (id === "tanpura") {
      // Soft meditative Indian classical fifth drone (Sa - Pa - Sa)
      const freqs = [130.81, 196.0, 261.63];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 2 ? "sine" : "triangle";
        osc.frequency.value = f;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 520;
        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.14 : 0.08;
        // Gentle breathing tremolo
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = 0.18 + idx * 0.07;
        lg.gain.value = 0.03;
        lfo.connect(lg);
        lg.connect(g.gain);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start();
        lfo.start();
        cleanups.push(() => {
          osc.stop();
          lfo.stop();
        });
      });
    }

    return {
      gain: out,
      stop: () => {
        cleanups.forEach((fn) => {
          try {
            fn();
          } catch {
            // Ignore already stopped nodes
          }
        });
        out.disconnect();
      },
    };
  }

  setVolume(id: SoundscapeId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    if (clamped <= 0.005) {
      const ch = this.channels.get(id);
      if (ch && this.ctx) {
        ch.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
        window.setTimeout(() => {
          ch.stop();
          this.channels.delete(id);
        }, 400);
      }
      return;
    }

    const ctx = this.ensureContext();
    let ch = this.channels.get(id);
    if (!ch) {
      ch = this.buildChannel(id);
      this.channels.set(id, ch);
    }
    ch.gain.gain.setTargetAtTime(clamped * 0.48, ctx.currentTime, 0.18);
  }

  stopAll(): void {
    for (const [id] of this.channels) {
      this.setVolume(id, 0);
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
