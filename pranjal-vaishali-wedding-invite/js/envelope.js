import {
  attachCinematicContentToHero,
  showCinematicTextStage,
} from './cinematic-text.js?v=20261003-2';

function getVideoSrc(config) {
  return config.theme?.heroVideo || config.envelope?.video || '';
}

function getTextRevealTime(config) {
  const t = Number(config.theme?.heroTextRevealAt ?? 12);
  return Number.isFinite(t) ? t : 12;
}

function buildClassicEnvelopeHtml(config) {
  const inviteText = config.envelope?.inviteText || 'You are invited';
  const sealText = config.envelope?.sealText || 'Tap to open';
  const names = config.couple?.displayName || '';
  const dateLine = config.wedding?.displayDate || '';

  return `
    <div class="site-version" id="site-version" aria-label="Website version">v1.0.3</div>
    <div class="envelope" id="envelope" role="presentation">
      <div class="envelope__card" aria-hidden="true">
        <div class="envelope__card-inner">
          <p class="envelope__card-ornament" aria-hidden="true">✦</p>
          <p class="envelope__card-names">${names}</p>
          <p class="envelope__card-date">${dateLine}</p>
        </div>
      </div>
      <div class="envelope__back">
        <div class="envelope__pattern" aria-hidden="true"></div>
        <div class="envelope__pocket" aria-hidden="true"></div>
        <div class="envelope__flap-wrap">
          <div class="envelope__flap">
            <div class="envelope__flap-edge" aria-hidden="true"></div>
          </div>
        </div>
        <p class="envelope__footer-text">${inviteText}</p>
        <button type="button" class="envelope__seal" id="envelope-open" aria-label="Open wedding invitation">
          <span>${sealText}</span>
        </button>
      </div>
      <p class="envelope__hint">Tap the seal to continue</p>
    </div>
  `;
}

function buildVideoPosterHtml() {
  const posterSrc = 'assets/images/hero/Pasted 2026-11-29 at 2.38.29 PM.png';
  return `
    <div class="site-version" id="site-version" aria-label="Website version">v1.0.3</div>
    <img
      class="envelope-screen__poster"
      id="envelope-video-poster"
      src="${posterSrc}"
      alt="Pranjal and Vaishali wedding invitation"
      fetchpriority="high"
    />
    <button type="button" class="envelope-screen__tap" id="envelope-tap" aria-label="Play wedding invitation video"></button>
  `;
}

export function initEnvelope(config, onOpened, onTapToOpen) {
  const enabled = config.envelope?.enabled !== false;
  const screen = document.getElementById('envelope-screen');
  if (!enabled || !screen) {
    onOpened?.();
    return;
  }

  const src = getVideoSrc(config);
  const useVideo = Boolean(src) && config.envelope?.useVideo !== false;
  const textRevealAt = getTextRevealTime(config);

  // Show the supplied still image as the initial screen. The video is only
  // created after the visitor taps, so the still can be replaced seamlessly.
  screen.classList.remove('envelope-screen--video', 'envelope-screen--poster', 'is-dismissed');
  screen.innerHTML = useVideo ? buildVideoPosterHtml() : buildClassicEnvelopeHtml(config);
  if (useVideo) screen.classList.add('envelope-screen--poster');
  document.body.classList.add('envelope-active');
  document.body.classList.remove('envelope-active--video');

  let opened = false;
  let introStarted = false;
  let heroTextShown = false;
  let heroVisualHoldTime = 0;
  let playing = false;
  let rafId = 0;
  let intervalId = 0;
  let video = null;
  let poster = screen.querySelector('#envelope-video-poster');
  let tapTarget = screen.querySelector('#envelope-tap');

  function stopWatchers() {
    playing = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (intervalId) clearInterval(intervalId);
    intervalId = 0;
    video?.removeEventListener('timeupdate', maybeRevealHeroText);
  }

  function revealHeroTextNow() {
    if (heroTextShown) return;
    heroTextShown = true;
    heroVisualHoldTime =
      video && Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : textRevealAt;
    showCinematicTextStage();
    stopWatchers();
  }

  function maybeRevealHeroText() {
    if (heroTextShown || !playing || !video) return;
    if (video.currentTime < textRevealAt) return;
    revealHeroTextNow();
  }

  function startRevealWatchers() {
    playing = true;
    const tick = () => {
      maybeRevealHeroText();
      if (playing && !heroTextShown) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    intervalId = window.setInterval(maybeRevealHeroText, 100);
    video?.addEventListener('timeupdate', maybeRevealHeroText);

    if (typeof video?.requestVideoFrameCallback === 'function') {
      const onFrame = (_now, metadata) => {
        if (!playing || heroTextShown) return;
        if (metadata.mediaTime >= textRevealAt) {
          revealHeroTextNow();
          return;
        }
        video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
    }
  }

  function finish(videoEndTime) {
    stopWatchers();
    attachCinematicContentToHero();
    document.getElementById('main-content')?.style.setProperty('visibility', 'visible');
    screen.classList.add('is-dismissed');
    document.body.classList.remove('envelope-active', 'envelope-active--video');
    window.setTimeout(() => {
      screen.remove();
      onOpened?.(videoEndTime);
    }, useVideo ? 500 : 900);
  }

  function transferVideoToHero() {
    const heroMedia = document.querySelector('#hero .hero__media');
    if (!heroMedia || !video) return;
    heroMedia.querySelector('.hero__video')?.remove();
    video.classList.remove('envelope-screen__video');
    video.classList.add('hero__video');
    video.removeAttribute('id');
    heroMedia.insertBefore(video, heroMedia.firstChild);
  }

  function handoff() {
    if (opened) return;
    opened = true;
    if (!heroTextShown) showCinematicTextStage({ instant: true });
    document.querySelector('.hero__scroll--cinematic')?.classList.add('is-video-complete');
    const endTime = heroVisualHoldTime > 0 ? heroVisualHoldTime : video?.currentTime ?? 0;
    video?.pause();
    transferVideoToHero();
    finish(endTime);
  }

  function showClassicFallback() {
    stopWatchers();
    video?.pause();
    video?.remove();
    video = null;
    introStarted = false;
    screen.classList.remove('envelope-screen--video');
    document.body.classList.remove('envelope-active--video');
    poster?.classList.remove('is-hidden');
    tapTarget?.classList.remove('is-hidden');
    tapTarget?.removeAttribute('disabled');
  }

  function revealVideoOverPoster() {
    if (!video || opened) return;
    video.classList.add('is-visible');
    poster?.classList.add('is-hidden');
    tapTarget?.classList.add('is-hidden');
    window.setTimeout(() => {
      poster?.remove();
      poster = null;
      tapTarget?.remove();
      tapTarget = null;
    }, 260);
  }

  function startVideoFromEnvelopeTap() {
    if (opened || introStarted || !useVideo) return;
    introStarted = true;

    screen.classList.add('envelope-screen--video');
    document.body.classList.add('envelope-active--video');

    video = document.createElement('video');
    video.className = 'envelope-screen__video';
    video.src = src;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('disablePictureInPicture', '');
    screen.insertBefore(video, tapTarget || null);

    video.addEventListener('ended', handoff, { once: true });
    video.addEventListener('playing', () => {
      if (typeof video.requestVideoFrameCallback === 'function') {
        video.requestVideoFrameCallback(() => revealVideoOverPoster());
      } else {
        revealVideoOverPoster();
      }
    }, { once: true });

    if (config.theme?.heroHtmlSyncedToVideo !== false) startRevealWatchers();

    // Keep the poster visible until the first actual video frame is rendered.
    // Calling play() directly in this tap handler preserves iOS user activation.
    let playPromise;
    try {
      playPromise = video.play();
    } catch {
      showClassicFallback();
      return;
    }

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(() => {
        onTapToOpen?.();
      }).catch(() => {
        showClassicFallback();
      });
    } else {
      onTapToOpen?.();
    }
  }

  const envelope = screen.querySelector('#envelope');
  const openBtn = screen.querySelector('#envelope-open');
  if (useVideo) {
    tapTarget?.addEventListener('click', (event) => {
      event.preventDefault();
      startVideoFromEnvelopeTap();
    }, { once: true });
    return;
  }
  openBtn?.addEventListener('click', () => {
    if (opened || introStarted) return;
    openBtn.disabled = true;

    if (useVideo) {
      startVideoFromEnvelopeTap();
      return;
    }

    opened = true;
    onTapToOpen?.();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      finish();
      return;
    }
    envelope?.classList.add('is-opening');
    window.setTimeout(() => envelope?.classList.add('is-open'), 50);
    window.setTimeout(() => finish(), 1400);
  });
}
