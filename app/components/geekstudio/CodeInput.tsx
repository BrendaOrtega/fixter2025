// Código en tres casillas separadas por guiones. Avanza solo, se borra hacia atrás y se puede pegar completo.
// Las tres se llaman igual: el servidor las junta, así que también sirve antes de que cargue el JavaScript.
import { Fragment, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";

const SIZES = [4, 6, 6];
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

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
    const box = e.currentTarget;
    const atStart = box.selectionStart === 0 && box.selectionEnd === 0;
    const atEnd = box.selectionStart === box.value.length;
    const go = (to: number) => {
      e.preventDefault();
      boxes.current[to]?.focus();
    };
    if (e.key === "Backspace" && i > 0 && !parts[i]) {
      setParts(parts.map((p, n) => (n === i - 1 ? p.slice(0, -1) : p)));
      go(i - 1);
    } else if (e.key === "ArrowLeft" && atStart && i > 0) go(i - 1);
    else if (e.key === "ArrowRight" && atEnd && i < SIZES.length - 1) go(i + 1);
    else if (e.key === "-" || e.key === " ") parts[i] && i < SIZES.length - 1 ? go(i + 1) : e.preventDefault();
  };

  return (
    <fieldset aria-describedby={errorId}>
      <legend className="mb-3 text-sm font-semibold text-[#F2F5F4]">Tu código</legend>
      <div className="flex items-center gap-2 sm:gap-3">
        {SIZES.map((n, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden className="h-[3px] w-2.5 shrink-0 rounded-full bg-[#3A4852] sm:w-4" />}
            <input
              ref={(el) => {
                boxes.current[i] = el;
              }}
              name="code"
              value={parts[i]}
              onChange={(e) => fill(i, e.target.value)}
              onPaste={onPaste(i)}
              onKeyDown={onKeyDown(i)}
              required
              autoFocus={i === 0}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-label={`Parte ${i + 1} de ${SIZES.length}, ${n} letras`}
              aria-invalid={!!errorId}
              placeholder={"•".repeat(n)}
              style={{ flexGrow: n + 1 }}
              className={`h-16 w-0 min-w-0 basis-0 rounded-2xl border-2 bg-[#141B20] px-0 text-center font-mono text-lg font-bold uppercase tracking-[0.08em] text-[#F2F5F4] caret-brand-500 transition-colors duration-150 placeholder:tracking-[0.12em] placeholder:text-[#3A4852] focus:border-brand-500 focus:bg-[#18222A] focus:ring-0 sm:text-2xl sm:tracking-[0.14em] ${
                errorId ? "border-[#FFB4A8]" : parts[i].length === n ? "border-brand-500/50" : "border-[#2C3944]"
              }`}
            />
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}
