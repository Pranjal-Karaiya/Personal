export function initHeroSlideshow(root, intervalMs = 5500) {
  const slides = root?.querySelectorAll('.hero__slide');
  if (!slides?.length || slides.length < 2) return () => {};

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return () => {};

  let index = 0;
  const id = window.setInterval(() => {
    slides[index].classList.remove('is-active');
    index = (index + 1) % slides.length;
    slides[index].classList.add('is-active');
  }, intervalMs);

  return () => window.clearInterval(id);
}

/**
 * Keep the intro video on the hero without seeking it again.
 *
 * iOS WebKit can blank or discard the displayed frame when currentTime is
 * changed immediately after an ended event / DOM move. The intro video has
 * already played under the user's tap, so retain its decoded final frame.
 */
export function initHeroVideoPaused(root, src) {
  const video = root?.querySelector('.hero__video');
  if (!video || !src) return;

  video.removeAttribute('loop');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');

  if (!video.getAttribute('src')) {
    video.setAttribute('src', src);
  }

  const holdDecodedFrame = () => {
    if (video.readyState >= 2) {
      video.pause();
      video.removeEventListener('loadeddata', holdDecodedFrame);
    }
  };

  // The video is transferred from the intro after it ends. Do not assign
  // currentTime here: preserving the last decoded frame is more reliable
  // on iPhone Safari and Chrome than seeking again after the handoff.
  holdDecodedFrame();
  if (video.readyState < 2) {
    video.addEventListener('loadeddata', holdDecodedFrame);
  }
}
