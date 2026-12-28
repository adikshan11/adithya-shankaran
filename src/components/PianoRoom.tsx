import { Suspense, lazy, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { primeAudio, warmAudio } from '../piano/audioPrime';
import type { CSSProperties } from 'react';

// Each curtain half is drawn as velvet strips: they slide different distances and bunch at the side like real
// fabric being drawn, using transform only (squashing one big layer with scaleX re-rasterised it every frame).
// One pleated drape per side (it was four strips each): two moving layers instead of ten keep the curtain smooth on
// big screens, where every full-screen layer costs the graphics chip.
const STRIPS = 1;
import { pianoStore } from '../piano/store';
import SectionHeading from './SectionHeading';
import Stave from './Stave';

// The instrument is its own download, fetched only once someone reaches for the Play button (pointer or focus), so a
// visitor who never plays it never pays for it. The curtain's loader covers any wait on the first open.
const loadInstrument = () => import('./PianoInstrument');
const warmInstrument = () => void loadInstrument().then((module) => module.prefetchGrand());
const PianoInstrument = lazy(loadInstrument);

let openedAt = 0; // when the curtain was last opened, so the loader shows for a minimum time

export default function PianoRoom() {
  const open = useSyncExternalStore(pianoStore.subscribe, pianoStore.get, () => false);

  // The stage pops out over the page: the page behind stops scrolling, focus moves into the stage, Escape closes it,
  // and focus returns to the button that opened it.
  const trigger = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    // Lock the page on both html and body: iOS Safari still scrolls and bounces the page when only body is locked.
    const overflow = document.body.style.overflow;
    const rootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    // Tint the browser's bars to the stage while it is open, and put the page's colour back after.
    const tint = document.querySelector('meta[name="theme-color"]');
    const pageTint = tint?.getAttribute('content');
    tint?.setAttribute('content', '#26282d');
    closer.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') pianoStore.set(false);
    };
    window.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = overflow;
      document.documentElement.style.overflow = rootOverflow;
      if (pageTint) tint?.setAttribute('content', pageTint);
      window.removeEventListener('keydown', escape);
      (before ?? trigger.current)?.focus({ preventScroll: true });
    };
  }, [open]);

  // Part the curtain once the page is idle again, so the motion never shares a frame with heavy work. Stable, so the
  // instrument does not redraw when the curtain opens.
  const partCurtain = useCallback(() => {
    const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
    const go = () => {
      document.querySelectorAll('.pa-tear, #piano-stage .pa-keys').forEach((element) => element.classList.add('pa-go'));
      window.dispatchEvent(new Event('pa-curtain-go')); // the instrument holds back sample decoding until the curtain is open
    };
    // Start only after the main thread has been quiet for three frames in a row (audio start-up can block it for over
    // a second on Windows), so the curtain never stalls mid-motion. Give up waiting after 2.5 s.
    const started = performance.now();
    let calm = 0;
    let last = started;
    const watch = (now: number) => {
      calm = now - last < 25 ? calm + 1 : 0;
      last = now;
      if (calm >= 3 || now - started > 2500) {
        // A beat more for the graphics chip to finish drawing the stage behind the curtain (on a big monitor its first
        // full draw took one 400 ms frame when the curtain started straight away).
        // The loader also stays until its hairline has filled once (about 1.7 s), so on a fast load it reads as a
        // short tuning moment, not a flash.
        setTimeout(() => (idle ? idle(go, { timeout: 200 }) : go()), Math.max(250, openedAt + 1700 - performance.now()));
      } else requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }, []);

  return (
    <section id="piano" aria-labelledby="piano-heading" className="py-8">
      <SectionHeading id="piano-heading" mark="keys" title="Off the clock" />
      <Stave />
      <div className="music">
        <p className="music-title">Rock and western classical musician</p>
        <p className="music-sub">Keyboard Grade 8 · Trinity College London</p>
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls="piano-stage"
          onPointerEnter={() => {
            warmAudio();
            warmInstrument();
          }}
          onFocus={() => {
            warmAudio();
            warmInstrument();
          }}
          onClick={() => {
            if (!open) {
              primeAudio(); // start phone audio inside this tap, so the piano can sound at once
              openedAt = performance.now();
            }
            pianoStore.set(!open);
          }}
          className="keys-button"
          aria-label={open ? 'Close the piano' : 'Play the piano'}
          title={open ? 'Close the piano' : 'Play the piano'}
        >
          {/* one octave: tap it and the whole instrument opens */}
          <svg viewBox="0 0 140 56" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => <rect key={i} className="key-white" x={i * 20 + 1} y="1" width="18" height="54" rx="5" style={{ '--i': i } as CSSProperties} />)}
            {[1, 2, 4, 5, 6].map((i) => <rect key={i} className="key-black" x={i * 20 - 6} y="0" width="12" height="33" rx="3" />)}
          </svg>
        </button>
      </div>

      {open &&
        createPortal(
          <div className="pa-overlay" role="dialog" aria-modal="true" aria-label="Piano stage" onClick={(event) => event.target === event.currentTarget && pianoStore.set(false)}>
            <div className="pa-overlay-frame">
              <div className="pa-tear" aria-hidden="true">
                {(['left', 'right'] as const).map((side) => (
                  <span key={side} className={`pa-drape pa-drape-${side}`}>
                    {Array.from({ length: STRIPS }, (_, index) => (
                      <span key={index} className={`pa-strip ${index === STRIPS - 1 ? 'pa-strip-edge' : ''}`} style={{ '--i': index } as CSSProperties} />
                    ))}
                  </span>
                ))}
                <span className="pa-tear-valance" />
                {/* While the piano loads: a thin gold tuning fork humming, two soft rings of sound spreading from it, the words
                    in a small spaced serif and a hairline filling beneath. Vintage in its type and gold, modern and clean in
                    its lines; it moves only by transform and opacity on plain elements, so it never competes with the
                    curtain for the main thread. */}
                <span className="pa-tuning">
                  <span className="pa-fork" aria-hidden="true">
                    <span className="pa-fork-ring" />
                    <span className="pa-fork-ring pa-fork-ring-late" />
                    <svg viewBox="0 0 24 60"><path d="M7 2 V24 Q7 33 12 33 Q17 33 17 24 V2 M12 33 V57" /></svg>
                  </span>
                  <span className="pa-tuning-word">Tuning the piano</span>
                  <span className="pa-tuning-line" aria-hidden="true" />
                </span>
              </div>
              <button ref={closer} type="button" className="pa-overlay-close" aria-label="Close the curtain" onClick={() => pianoStore.set(false)}>
                {/* A drawn cross: the ✕ character renders thin and off-centre in some phone fonts. */}
                <svg className="pa-close-icon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 4 L12 12 M12 4 L4 12" />
                </svg>
                <span className="pa-close-label">Close</span> <kbd>Esc</kbd>
              </button>
              <div id="piano-stage" className="pa-stage">
                <Suspense fallback={<div className="pa-stage-wait" />}>
                  <PianoInstrument onReady={partCurtain} />
                </Suspense>

              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
