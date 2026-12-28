import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { warmAudio } from '../piano/audioPrime';
import { PC_KEYS, PC_KEY_OFFSET } from '../piano/pcKeys';
import { writePlayed } from '../useSound';
import type { Arranger } from '../piano/arranger';

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const label = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1} key`;
// three octaves and the closing C; narrower screens show fewer (see .kb-slot in the styles)
const WHITES = [48, 60, 72].flatMap((c) => [0, 2, 4, 5, 7, 9, 11].map((step) => c + step)).concat(84);
// the computer-key letter shown on a white key once the keyboard has focus (middle C is Z)
const hint = (midi: number) => {
  const found = PC_KEYS.filter(([, offset]) => offset >= 0 && offset === midi - 60);
  return found[midi < 72 ? 0 : found.length - 1]?.[2];
};

// The sound engine is the full piano's own, fetched when the keys come near the screen.
let sound: typeof import('../piano/arranger') | undefined;
const load = () => import('../piano/arranger').then((loaded) => (sound = loaded));

/* A playable keyboard on the page itself. Every press sounds and is written on the stave above. */
export default function Keyboard() {
  const engine = useRef<Arranger | null>(null);
  const held = useRef(new Map<number, number>()); // midi -> pointers and keys holding it
  const root = useRef<HTMLDivElement>(null);
  const [down, setDown] = useState<ReadonlySet<number>>(new Set());
  const [tab, setTab] = useState(60);

  const start = ({ Arranger }: NonNullable<typeof sound>) => {
    if (!engine.current) {
      engine.current = new Arranger();
      engine.current.unlockAudio();
      void engine.current.load('salamander');
    }
    return engine.current;
  };
  const warm = () => void load().then((loaded) => loaded.prefetchGrand(8));
  // A mouse or keyboard arriving on the keys: start the audio hardware too, which can take a quarter of a second.
  const reach = () => {
    if (!engine.current) warmAudio();
    warm();
  };

  // The engine and the middle notes are downloaded as the visitor scrolls towards the keys, so the first press is
  // already the piano. A visitor who never gets here downloads neither.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
        warm();
      },
      { rootMargin: '600px' },
    );
    near.observe(root.current!);
    return () => near.disconnect();
  }, []);

  const sing = (piano: import('../piano/arranger').Arranger, midi: number) => {
    const play = () => {
      piano.noteOn(midi);
      if (!held.current.has(midi)) window.setTimeout(() => piano.noteOff(midi), 350); // let go before it sounded
    };
    if (piano.canSample('salamander', midi)) play();
    else void piano.whenSampled('salamander', midi).then(() => engine.current === piano && play());
  };

  const on = (midi: number) => {
    held.current.set(midi, (held.current.get(midi) ?? 0) + 1);
    setDown(new Set(held.current.keys()));
    const key = root.current?.querySelector(`[data-midi="${midi}"]`);
    const layer = root.current?.closest('section')?.querySelector<SVGGElement>('.played');
    if (key && layer) {
      const box = key.getBoundingClientRect();
      writePlayed(layer, midi, box.left + box.width / 2 - layer.ownerSVGElement!.getBoundingClientRect().left);
    }
    // Made here, inside the press, whenever the engine is already downloaded: browsers only start audio from a gesture.
    if (engine.current) {
      engine.current.unlockAudio();
      sing(engine.current, midi);
    } else if (sound) sing(start(sound), midi);
    else void load().then((loaded) => sing(start(loaded), midi));
  };
  const off = (midi: number) => {
    const count = held.current.get(midi);
    if (!count) return;
    if (count > 1) return void held.current.set(midi, count - 1);
    held.current.delete(midi);
    setDown(new Set(held.current.keys()));
    engine.current?.noteOff(midi);
  };

  // which key each pointer is on, so a finger or mouse can slide along the keys
  const pointers = useRef(new Map<number, number>());
  const release = (id: number) => {
    const midi = pointers.current.get(id);
    if (midi === undefined) return;
    pointers.current.delete(id);
    off(midi);
  };
  const press = (id: number, midi: number) => {
    release(id);
    pointers.current.set(id, midi);
    on(midi);
  };

  const typed = useRef(new Map<string, number>());
  const keydown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const focused = Number((event.target as HTMLElement).dataset.midi);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      // only the keys this screen width shows
      const keys = [...root.current!.querySelectorAll<HTMLElement>('[data-midi]')].filter((key) => getComputedStyle(key.parentElement!).display !== 'none');
      const next = keys[keys.findIndex((key) => Number(key.dataset.midi) === focused) + (event.key === 'ArrowLeft' ? -1 : 1)];
      next?.focus();
      return;
    }
    const offset = PC_KEY_OFFSET[event.code];
    const midi = event.key === ' ' || event.key === 'Enter' ? focused : offset === undefined ? undefined : 60 + offset;
    if (!midi || midi > 84) return;
    event.preventDefault();
    if (event.repeat || typed.current.has(event.code)) return;
    typed.current.set(event.code, midi);
    on(midi);
  };
  const keyup = (event: KeyboardEvent) => {
    const midi = typed.current.get(event.code);
    if (midi === undefined) return;
    typed.current.delete(event.code);
    off(midi);
  };
  const letGo = () => {
    typed.current.clear();
    pointers.current.clear();
    held.current.clear();
    setDown(new Set());
    engine.current?.releaseAll();
  };

  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );

  const key = (midi: number, kind: 'white' | 'black') => (
    <button
      type="button"
      className={`kb-${kind}${down.has(midi) ? ' is-down' : ''}`}
      data-midi={midi}
      aria-label={label(midi)}
      tabIndex={midi === tab ? 0 : -1}
      onFocus={() => (setTab(midi), reach())}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        press(event.pointerId, midi);
      }}
      onPointerEnter={(event) => (pointers.current.has(event.pointerId) ? press(event.pointerId, midi) : reach())}
      onPointerUp={(event) => (engine.current?.unlockAudio(), release(event.pointerId))}
      onPointerCancel={(event) => release(event.pointerId)}
      // a screen reader "activates" a key with a click that has no pointer behind it
      onClick={(event) => event.detail === 0 && !typed.current.size && (on(midi), window.setTimeout(() => off(midi), 400))}
    >
      {kind === 'white' && hint(midi) && <span aria-hidden="true">{hint(midi)}</span>}
    </button>
  );

  return (
    <div
      ref={root}
      className="kb"
      role="group"
      aria-label="Playable keyboard"
      onKeyDown={keydown}
      onKeyUp={keyup}
      onPointerLeave={(event) => release(event.pointerId)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && letGo()}
    >
      {WHITES.map((midi) => (
        <div key={midi} className="kb-slot">
          {key(midi, 'white')}
          {midi < 84 && [0, 2, 5, 7, 9].includes(midi % 12) && key(midi + 1, 'black')}
        </div>
      ))}
    </div>
  );
}
