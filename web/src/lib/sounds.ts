/**
 * 完成提示音：Web Audio 现场合成的两音符短叮，不引入任何音频资产文件。
 *
 * AudioContext 惰性创建——浏览器要求用户手势之后才允许出声，而勾选完成
 * 本身就是手势事件，时序刚好；创建或播放失败一律静默，提示音是锦上添花，
 * 不能打断完成操作。
 */
import { getPrefs } from './prefs';

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    // iOS 等浏览器会把闲置的 context 挂起，播放前先恢复
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** 勾选完成时的一声短叮（E5→A5 两个正弦音，指数衰减包络）；开关关闭时不发声。 */
export function playCompletionSound(): void {
  if (!getPrefs().completionSound) return;
  const audio = audioContext();
  if (!audio) return;
  try {
    const now = audio.currentTime;
    const notes = [
      { freq: 659.25, at: 0 },
      { freq: 880, at: 0.09 },
    ];
    for (const { freq, at } of notes) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + at;
      const end = start + 0.28;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(end);
    }
  } catch {
    // 静默：提示音失败不影响完成操作
  }
}
