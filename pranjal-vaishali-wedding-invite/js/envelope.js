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

function buildVideoEnvelopeHtml(config) {
  const src = getVideoSrc(config);

  return `
    <div class="site-version" id="site-version" aria-label="Website version">v1.0.3</div>
    <video
      class="envelope-screen__video"
      id="envelope-video"
      src="${src}"
      playsinline
      webkit-playsinline
      muted
      preload="auto"
      disablePictureInPicture
    ></video>
    <div class="envelope-screen__shade" aria-hidden="true"></div>
    <button type="button" class="envelope-screen__tap" id="envelope-tap" aria-label="Tap to play invitation video"></button>
    <pre id="video-diagnostic" role="status" aria-live="polite" style="position:fixed;left:8px;right:8px;bottom:8px;z-index:10;margin:0;padding:8px 10px;border-radius:8px;background:rgba(20,12,16,.82);color:#fff;font:10px/1.4 monospace;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none">Video diagnostic: waiting for tap</pre>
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

  screen.classList.toggle('envelope-screen--video', useVideo);
  screen.innerHTML = useVideo ? buildVideoEnvelopeHtml(config) : buildClassicEnvelopeHtml(config);

  document.body.classList.add('envelope-active');
  if (useVideo) {
    document.body.classList.add('envelope-active--video');
  }

  let opened = false;
  let introStarted = false;
  let heroTextShown = false;
  let heroVisualHoldTime = 0;
  let playing = false;
  let rafId = 0;
  let intervalId = 0;

  function stopWatchers() {
    playing = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (intervalId) clearInterval(intervalId);
    intervalId = 0;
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
    intervalId = window.setInterval(maybeRevealHeroText, 16);
    video?.addEventListener('timeupdate', maybeRevealHeroText);

    if (typeof video.requestVideoFrameCallback === 'function') {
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
    video?.removeEventListener('timeupdate', maybeRevealHeroText);
    attachCinematicContentToHero();
    document.getElementById('main-content')?.style.setProperty('visibility', 'visible');
    screen.classList.add('is-dismissed');
    document.body.classList.remove('envelope-active', 'envelope-active--video');
    window.setTimeout(() => {
      screen.remove();
      onOpened?.(videoEndTime);
    }, useVideo ? 500 : 900);
  }

  if (!useVideo) {
    const envelope = screen.querySelector('#envelope');
    const openBtn = screen.querySelector('#envelope-open');

    function openClassic() {
      if (opened) return;
      opened = true;
      openBtn.disabled = true;
      onTapToOpen?.();

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        finish();
        return;
      }

      envelope.classList.add('is-opening');
      window.setTimeout(() => envelope.classList.add('is-open'), 50);
      window.setTimeout(() => finish(), 1400);
    }

    openBtn.addEventListener('click', openClassic);
    return;
  }

  const video = screen.querySelector('#envelope-video');
  const tapTarget = screen.querySelector('#envelope-tap');
  const diagnosticElement = screen.querySelector('#video-diagnostic');

  function updateVideoDiagnostic(eventName, extra = '') {
    if (!diagnosticElement || !video) return;
    const mediaError = video.error;
    diagnosticElement.textContent = [
      `Event: ${eventName}`,
      `readyState: ${video.readyState} | networkState: ${video.networkState}`,
      `paused: ${video.paused} | time: ${Number(video.currentTime || 0).toFixed(2)}s`,
      `size: ${video.videoWidth || 0}x${video.videoHeight || 0}`,
      `error: ${mediaError ? `${mediaError.code} ${mediaError.message || ''}` : 'none'}`,
      extra
    ].filter(Boolean).join('\\n');
  }

  ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'playing', 'waiting', 'stalled', 'suspend', 'error', 'timeupdate'].forEach((eventName) => {
    video?.addEventListener(eventName, () => updateVideoDiagnostic(eventName));
  });
  updateVideoDiagnostic('initialized');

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

    // SCROLL is intentionally hidden while the video is playing.
    // Reveal it only after the video has completed, with a soft fade/slide.
    const scrollControl = document.querySelector('.hero__scroll--cinematic');
    scrollControl?.classList.add('is-video-complete');
    const endTime =
      heroVisualHoldTime > 0
        ? heroVisualHoldTime
        : video?.currentTime ?? 0;
    video?.pause();
    transferVideoToHero();
    finish(endTime);
  }

  function showClassicFallback(playError) {
    stopWatchers();
    const mediaError = video?.error;
    const diagnostic = [
      playError?.name || 'PlaybackError',
      playError?.message || 'The browser could not start the intro video.',
      `readyState=${video?.readyState ?? 'n/a'}`,
      `networkState=${video?.networkState ?? 'n/a'}`,
      `mediaError=${mediaError ? `${mediaError.code}: ${mediaError.message || 'no message'}` : 'none'}`
    ].join(' | ');
    console.error('[Wedding intro video]', diagnostic, playError || mediaError || '');
    screen.classList.remove('envelope-screen--video');
    screen.innerHTML = buildClassicEnvelopeHtml(config) + `
      <p role="status" style="position:fixed;left:12px;right:12px;bottom:8px;z-index:20;padding:8px 10px;border-radius:8px;background:rgba(35,15,20,.88);color:#fff;font:11px/1.45 monospace;overflow-wrap:anywhere;text-align:left">
        Video diagnostic: ${diagnostic.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}
      </p>
    `;
    const fallbackEnvelope = screen.querySelector('#envelope');
    const fallbackButton = screen.querySelector('#envelope-open');
    fallbackButton?.addEventListener('click', () => {
      if (opened) return;
      opened = true;
      fallbackButton.disabled = true;
      onTapToOpen?.();
      fallbackEnvelope?.classList.add('is-opening');
      window.setTimeout(() => fallbackEnvelope?.classList.add('is-open'), 50);
      window.setTimeout(() => finish(), 1400);
    });
  }

  function playIntro() {
    if (opened || introStarted || !video) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      introStarted = true;
      onTapToOpen?.();
      showCinematicTextStage({ instant: true });
      handoff();
      return;
    }

    introStarted = true;
    tapTarget?.classList.add('is-playing');
    video.muted = true;
    video.playsInline = true;

    video.addEventListener(
      'ended',
      () => {
        handoff();
      },
      { once: true }
    );

    const syncHtmlToVideo = config.theme?.heroHtmlSyncedToVideo !== false;
    if (syncHtmlToVideo) startRevealWatchers();

    // IMPORTANT for iOS Safari and iOS Chrome (both use WebKit):
    // call video.play() directly in the tap handler. Do not seek first and
    // do not start background audio before this call; either can consume the
    // short-lived user activation and make WebKit reject video playback.
    updateVideoDiagnostic('tap received; calling play()');
    let playPromise;
    try {
      playPromise = video.play();
    } catch (error) {
      introStarted = false;
      tapTarget?.classList.remove('is-playing');
      showClassicFallback(error);
      return;
    }

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          updateVideoDiagnostic('play() resolved; waiting for playing event');
          // Start optional music only after WebKit has accepted the video.
          onTapToOpen?.();
        })
        .catch((error) => {
          updateVideoDiagnostic('play() rejected', `${error?.name || 'Error'}: ${error?.message || ''}`);
          introStarted = false;
          tapTarget?.classList.remove('is-playing');
          showClassicFallback(error);
        });
    } else {
      onTapToOpen?.();
    }
  }


  tapTarget?.addEventListener('click', (e) => {
    e.stopPropagation();
    playIntro();
  });
  screen.addEventListener('click', () => playIntro());
}
