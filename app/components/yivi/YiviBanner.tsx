// La franja del blog que presenta a Yivi (antes anunciaba la guía de integraciones). Lleva a `/yivi`.
import { Link } from "react-router";
import corrido from "~/assets/yivi/corrido.webp";
import idea from "~/assets/yivi/idea.webp";
import tula from "~/assets/yivi/tula.webp";
import { Yivi } from "./Yivi";

const fan = [
  { src: idea, turn: "-rotate-6 group-hover:-rotate-12 group-hover:-translate-x-2" },
  { src: tula, turn: "z-10 -translate-y-2 group-hover:-translate-y-4" },
  { src: corrido, turn: "rotate-6 group-hover:rotate-12 group-hover:translate-x-2" },
];

export function YiviBanner() {
  return (
    <Link
      to="/yivi"
      className="group flex flex-col items-center gap-6 overflow-hidden rounded-3xl bg-[#191A20] px-6 pt-8 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 md:flex-row md:gap-8 md:px-10 md:pt-0 md:text-left"
    >
      <Yivi mood="idle" className="-my-4 w-32 shrink-0 md:w-40" />
      <div className="flex-1 md:py-10">
        <h3 className="text-2xl font-bold leading-tight tracking-tight text-white [text-wrap:balance] md:text-3xl">
          Conoce a Yivi, nuestra agente más avanzada
        </h3>
        <p className="mt-2 max-w-[46ch] text-colorParagraph">Le cuentas tu idea y te entrega el video con historia, dibujo, voz y música.</p>
        <span className="mt-4 inline-block font-semibold text-brand-500 underline underline-offset-4">Ver los videos que hace</span>
      </div>
      <div aria-hidden="true" className="flex shrink-0 self-center md:self-end">
        {fan.map((p) => (
          <img
            key={p.src}
            src={p.src}
            alt=""
            width={540}
            height={960}
            loading="lazy"
            className={`relative -mx-2 -mb-10 aspect-[9/16] w-24 rounded-xl object-cover transition-transform duration-500 ease-out motion-reduce:transition-none md:w-28 ${p.turn}`}
          />
        ))}
      </div>
    </Link>
  );
}
