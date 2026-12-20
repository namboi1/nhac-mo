// Bộ chỉnh âm. Khi một thẻ <audio> đã nối vào Web Audio thì không gỡ ra được,
// nên app dùng một thẻ riêng cho lúc bật. Lúc tắt, nhạc phát bằng thẻ thường như cũ.
import { EQ_BANDS, eqPreamp } from './lib.js';

const TYPES = { bass: ['lowshelf', 120], mid: ['peaking', 1000], treble: ['highshelf', 6000] };

/** Chuỗi xử lý: giảm âm lượng trước để không vỡ tiếng, rồi ba bộ lọc. */
export function buildChain(ctx) {
  const input = ctx.createGain();
  const filters = {};
  let last = input;
  for (const band of EQ_BANDS) {
    const filter = ctx.createBiquadFilter();
    [filter.type, filter.frequency.value] = TYPES[band];
    if (filter.type === 'peaking') filter.Q.value = 0.7;
    last.connect(filter);
    last = filters[band] = filter;
  }
  return {
    input, output: last,
    apply(settings) {
      // Đổi dần trong vài chục mili giây để không nghe tiếng lụp bụp.
      const set = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.02);
      for (const band of EQ_BANDS) set(filters[band].gain, settings[band]);
      set(input.gain, 10 ** (eqPreamp(settings) / 20));
    },
  };
}

export function createEqualizer(element) {
  let ctx;
  let chain;
  // Safari mới: báo đây là app nghe nhạc để không bị nút gạt im lặng tắt tiếng.
  const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* máy không hỗ trợ */ } };

  return {
    /** Gọi ngay trong thao tác bấm của người dùng, nếu không trình duyệt sẽ chặn tiếng. */
    resume(settings) {
      if (!ctx) {
        ctx = new (window.AudioContext ?? window.webkitAudioContext)();
        chain = buildChain(ctx);
        ctx.createMediaElementSource(element).connect(chain.input);
        chain.output.connect(ctx.destination);
      }
      session('playback');
      chain.apply(settings);
      return ctx.state === 'running' ? Promise.resolve() : ctx.resume();
    },
    apply(settings) { chain?.apply(settings); },
    stop() { session('auto'); return ctx?.suspend(); },
  };
}
