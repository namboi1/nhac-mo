// Bọc trình phát nhúng của YouTube thành một thứ giống thẻ <audio>, để player.js dùng chung một cách.
// Quy định của YouTube: video phải hiện trên màn hình khi phát, không được che hay tách riêng tiếng.
const NETWORK_ERROR = 2;
const DECODE_ERROR = 3;
const STATE = { ended: 0, playing: 1, paused: 2 };

let apiPromise;
function loadApi() {
  apiPromise ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) { resolve(window.YT); return; }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { apiPromise = undefined; script.remove(); reject(new Error('Không tải được YouTube')); };
    document.head.append(script);
  });
  return apiPromise;
}

export class YoutubeElement extends EventTarget {
  paused = true;
  error = null;
  #src = '';
  #host; #onBlocked;
  #player; // có sau khi trình phát nhúng sẵn sàng
  #creating;
  #loaded = ''; // src đã đưa cho trình phát nhúng
  #started = false;
  #clock; #watch;

  constructor(host, onBlocked) { super(); this.#host = host; this.#onBlocked = onBlocked; }
  #emit(name) { this.dispatchEvent(new Event(name)); }

  get src() { return this.#src; }
  set src(value) { this.#src = value; this.error = null; this.#started = false; this.#loaded = ''; }
  removeAttribute(name) { if (name === 'src') { this.src = ''; this.#stopClock(); this.#player?.stopVideo(); } }
  load() { /* đã dừng trong removeAttribute */ }

  get #live() { return this.#started && this.#loaded === this.#src; }
  get duration() { return (this.#live && this.#player.getDuration()) || NaN; }
  get currentTime() { return this.#live ? this.#player.getCurrentTime() : 0; }
  set currentTime(value) { if (this.#live) this.#player.seekTo(value, true); }
  /** Tên video và kênh, dùng khi chưa có khóa API. */
  info() { return this.#live ? this.#player.getVideoData() : null; }

  play() {
    this.paused = false;
    this.#emit('play');
    if (this.#player) this.#run();
    else this.#create().then(() => { if (!this.paused) this.#run(); }, () => this.#fail(NETWORK_ERROR));
    return Promise.resolve();
  }
  pause() {
    const was = this.paused;
    this.paused = true;
    clearTimeout(this.#watch);
    this.#player?.pauseVideo();
    if (!was) this.#emit('pause');
  }

  #run() {
    if (!this.#src) return;
    if (this.#loaded === this.#src) this.#player.playVideo();
    else { this.#loaded = this.#src; this.#player.loadVideoById(this.#src); }
    // iPhone thường chặn tự phát lần đầu: người dùng phải chạm thẳng vào video.
    clearTimeout(this.#watch);
    this.#watch = setTimeout(() => { if (!this.paused && ![1, 3].includes(this.#player.getPlayerState())) this.#blocked(); }, 4000);
  }
  #blocked() {
    clearTimeout(this.#watch);
    if (this.paused) return;
    this.paused = true;
    this.#emit('pause');
    this.#onBlocked();
  }
  #create() {
    this.#creating ??= loadApi().then((YT) => new Promise((resolve) => {
      const place = document.createElement('div');
      this.#host.replaceChildren(place);
      const player = new YT.Player(place, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => { this.#player = player; resolve(); },
          onStateChange: ({ data }) => this.#state(data),
          onError: ({ data }) => this.#fail(navigator.onLine === false ? NETWORK_ERROR : DECODE_ERROR, data),
          onAutoplayBlocked: () => this.#blocked(),
        },
      });
    }));
    this.#creating.catch(() => { this.#creating = undefined; });
    return this.#creating;
  }
  #state(state) {
    if (!this.#src || this.#loaded !== this.#src) return; // sự kiện muộn của video cũ
    if (state === STATE.playing) {
      clearTimeout(this.#watch);
      const was = this.paused;
      this.paused = false;
      if (!this.#started) { this.#started = true; this.#emit('loadedmetadata'); }
      if (was) this.#emit('play'); // người dùng bấm phát ngay trên video
      this.#emit('playing');
      this.#stopClock();
      this.#clock = setInterval(() => this.#emit('timeupdate'), 500);
    } else if (state === STATE.paused || state === STATE.ended) {
      this.#stopClock();
      this.paused = true;
      this.#emit(state === STATE.ended ? 'ended' : 'pause');
    }
  }
  #stopClock() { clearInterval(this.#clock); }
  #fail(code, reason) {
    clearTimeout(this.#watch);
    this.#stopClock();
    this.error = { code, reason };
    this.#emit('error');
  }
}
