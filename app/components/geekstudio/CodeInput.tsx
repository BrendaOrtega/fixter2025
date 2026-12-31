// Código en tres placas 3D separadas por guiones. Avanza solo, se borra hacia atrás y se puede pegar completo.
// El `input` real va encima, transparente; las letras que se ven son dibujo, para que cada una gire al entrar.
// Las tres se llaman igual: el servidor las junta, así que también sirve antes de que cargue el JavaScript.
import { Fragment, useRef, useState, type CSSProperties, type ClipboardEvent, type KeyboardEvent, type PointerEvent } from "react";

const SIZES = [4, 6, 6];
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

const CSS = `
.gsc{perspective:900px;perspective-origin:50% 30%}
.gsc-row{display:flex;padding:0 5px;align-items:center;gap:8px;transform-style:preserve-3d;transform:rotateX(calc(16deg + var(--rx,0deg))) rotateY(var(--ry,0deg));transition:transform .25s ease-out}
.gsc-dash{flex:none;width:10px;height:4px;border-radius:9px;background:#3A4852;transition:background .3s}
.gsc-slab{position:relative;height:68px;flex-basis:0;min-width:0;transform-style:preserve-3d;transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
.gsc-slab:focus-within{transform:translateZ(26px)}
.gsc-layer,.gsc-face{position:absolute;inset:0;border-radius:16px;transition:background .3s,border-color .3s}
.gsc-layer{background:#2A3741}
.gsc-face{display:flex;align-items:center;justify-content:center;background:#18222A;border:2px solid #34434E;padding:0 7px}
.gsc-slab:focus-within .gsc-face{border-color:#85DDCB}
.gsc-slab:focus-within .gsc-layer{background:#3F6F69}
.gsc-cell{position:relative;flex:0 1 26px;min-width:0;height:36px;display:grid;place-items:center;perspective:220px;font:700 26px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#F2F5F4;transition:color .3s}
.gsc-dot{width:6px;height:6px;border-radius:9px;background:#3A4852}
.gsc-caret{width:3px;height:26px;border-radius:9px;background:#85DDCB;display:none}
.gsc-slab:focus-within .gsc-next .gsc-dot{display:none}
.gsc-slab:focus-within .gsc-next .gsc-caret{display:block;animation:gsc-blink 1.1s steps(1) infinite}
.gsc-letter{display:block;animation:gsc-flip .42s cubic-bezier(.34,1.56,.64,1) backwards;transform-origin:50% 60%}
.gsc-input{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;border-radius:16px;background:transparent;color:transparent;caret-color:transparent;font-size:16px;text-transform:uppercase;transform:translateZ(1px);cursor:text}
.gsc-input:focus{outline:none;box-shadow:none}
.gsc-input::selection{background:transparent}
.gsc-done .gsc-face{background:#85DDCB;border-color:#85DDCB}
.gsc-done .gsc-layer,.gsc-done .gsc-slab:focus-within .gsc-layer{background:#4C9486}
.gsc-done .gsc-cell{color:#0E1317}
.gsc-done .gsc-dash{background:#85DDCB}
.gsc-done .gsc-slab{animation:gsc-wave .6s ease-out calc(var(--i)*90ms) both}
.gsc-bad .gsc-face{border-color:#FFB4A8}
.gsc-bad .gsc-layer{background:#7A4A44}
.gsc-bad .gsc-row{animation:gsc-shake .45s ease-out}
@media (min-width:640px){.gsc-row{gap:14px}.gsc-dash{width:16px}.gsc-slab{height:78px}}
@media (max-width:639px){.gsc-cell{font-size:17px;height:28px}.gsc-dot{width:4px;height:4px}.gsc-caret{height:20px}.gsc-slab:focus-within{transform:translateZ(12px)}}
@keyframes gsc-flip{from{transform:rotateX(-100deg) translateY(-10px);opacity:0}}
@keyframes gsc-wave{0%{transform:translateZ(0)}45%{transform:translateZ(60px) rotateX(-14deg)}100%{transform:translateZ(10px)}}
@keyframes gsc-shake{20%{translate:-8px}45%{translate:7px}70%{translate:-4px}}
@keyframes gsc-blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.gsc *{animation:none!important;transition:none!important}.gsc-row{transform:rotateX(16deg)}}
`;
// Capas de atrás hacia adelante: juntas forman el canto de la placa.
const DEPTH = [-14, -12, -10, -8, -6, -4, -2];

/** Reparte lo escrito desde la casilla `from`; lo que sobra pasa a las siguientes. */
export function spread(parts: string[], from: number, text: string): { parts: string[]; at: number } {
  const next = [...parts];
  let rest = clean(text);
  let at = from;
  for (let i = from; i < SIZES.length; i++) {
    next[i] = rest.slice(0, SIZES[i]);
    rest = rest.slice(SIZES[i]);
    at = i;
    if (!rest) break;
  }
  // Casilla llena: el cursor ya espera en la siguiente.
  if (next[at].length === SIZES[at] && at < SIZES.length - 1) at++;
  return { parts: next, at };
}

export function CodeInput({ initial = [], errorId }: { initial?: string[]; errorId?: string }) {
  const [parts, setParts] = useState(() => SIZES.map((n, i) => clean(initial[i] ?? "").slice(0, n)));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const fill = (from: number, text: string) => {
    const r = spread(parts, from, text);
    setParts(r.parts);
    if (r.at !== from) boxes.current[r.at]?.focus();
  };
  const onPaste = (i: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = clean(e.clipboardData.getData("text"));
    if (text.length <= SIZES[i]) return; // un pedazo corto se pega normal
    e.preventDefault();
    fill(0, text);
  };
  const onKeyDown = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    const go = (to: number) => {
      e.preventDefault();
      boxes.current[to]?.focus();
    };
    if (e.key === "Backspace" && i > 0 && !parts[i]) {
      setParts(parts.map((p, n) => (n === i - 1 ? p.slice(0, -1) : p)));
      go(i - 1);
    } else if (e.key === "ArrowLeft" && i > 0) go(i - 1);
    else if (e.key === "ArrowRight" && i < SIZES.length - 1) go(i + 1);
    else if (e.key === "-" || e.key === " ") parts[i] && i < SIZES.length - 1 ? go(i + 1) : e.preventDefault();
  };

  // La fila se inclina hacia el mouse. Va directo al estilo para no volver a dibujar en cada movimiento.
  const row = useRef<HTMLDivElement>(null);
  const tilt = (x: number, y: number) => {
    row.current?.style.setProperty("--ry", `${x * 16}deg`);
    row.current?.style.setProperty("--rx", `${-y * 14}deg`);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    tilt((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  };
  const done = parts.every((p, i) => p.length === SIZES[i]);
  const touched = parts.some((p, i) => p !== clean(initial[i] ?? ""));
  const bad = !!errorId && !touched;

  return (
    <fieldset aria-describedby={errorId}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <legend className="text-sm font-semibold text-[#F2F5F4]">Tu código</legend>
      <div className={`gsc py-5 ${bad ? "gsc-bad" : done ? "gsc-done" : ""}`} onPointerMove={onPointerMove} onPointerLeave={() => tilt(0, 0)}>
        <div ref={row} className="gsc-row">
          {SIZES.map((n, i) => (
            <Fragment key={i}>
              {i > 0 && <span aria-hidden className="gsc-dash" />}
              <div className="gsc-slab" style={{ flexGrow: n + 1, "--i": i } as CSSProperties}>
                {DEPTH.map((z) => (
                  <span key={z} aria-hidden className="gsc-layer" style={{ transform: `translateZ(${z}px)` }} />
                ))}
                <span aria-hidden className="gsc-face">
                  {Array.from({ length: n }, (_, c) => (
                    <span key={c} className={`gsc-cell ${c === parts[i].length ? "gsc-next" : ""}`}>
                      {parts[i][c] ? (
                        <span key={parts[i][c]} className="gsc-letter">
                          {parts[i][c]}
                        </span>
                      ) : (
                        <>
                          <span className="gsc-dot" />
                          <span className="gsc-caret" />
                        </>
                      )}
                    </span>
                  ))}
                </span>
                <input
                  ref={(el) => {
                    boxes.current[i] = el;
                  }}
                  name="code"
                  value={parts[i]}
                  onChange={(e) => fill(i, e.target.value)}
                  onPaste={onPaste(i)}
                  onKeyDown={onKeyDown(i)}
                  onSelect={(e) => {
                    const box = e.currentTarget, end = box.value.length;
                    if (box.selectionStart === box.selectionEnd && box.selectionEnd !== end) box.setSelectionRange(end, end);
                  }}
                  required
                  autoFocus={i === 0}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-label={`Parte ${i + 1} de ${SIZES.length}, ${n} letras`}
                  aria-invalid={bad}
                  className="gsc-input focus:ring-0"
                />
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
