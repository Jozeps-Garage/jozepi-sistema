"use client";

import { Plus, type Icon } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  BOTAO,
  FOLGA_DO_TOQUE,
  OPCAO,
  POSICAO_COOKIE,
  POSICAO_COOKIE_MAX_AGE,
  POSICAO_INICIAL,
  escreverPosicao,
  lugarDasOpcoes,
  moverBotao,
  type Area,
  type LugarDaOpcao,
  type Posicao,
} from "@/lib/utils/botao-mais";

export interface AcaoRapida<Chave extends string> {
  key: Chave;
  label: string;
  icon: Icon;
  cor: string;
}

interface BotaoMaisProps<Chave extends string> {
  acoes: AcaoRapida<Chave>[];
  /** Onde ele foi deixado da última vez; `null` se nunca saiu do canto. */
  posicaoGuardada: Posicao | null;
  /** Há um formulário aberto: o botão sai da frente dos campos. */
  escondido: boolean;
  onAbrir: () => void;
  onEscolher: (chave: Chave) => void;
}

interface Gesto {
  id: number;
  x: number;
  y: number;
  inicio: Posicao;
  atual: Posicao;
  area: Area;
  moveu: boolean;
}

function guardarPosicao(posicao: Posicao) {
  // Cookie, como o do menu lateral: o servidor já manda o botão no lugar certo,
  // em vez de ele nascer no canto e pular.
  document.cookie = `${POSICAO_COOKIE}=${escreverPosicao(
    posicao
  )}; path=/; max-age=${POSICAO_COOKIE_MAX_AGE}; samesite=lax`;
}

/**
 * O botão "+", presente em todas as páginas. Toque abre as opções em volta
 * dele; segurar e arrastar muda ele de lugar.
 */
export function BotaoMais<Chave extends string>({
  acoes,
  posicaoGuardada,
  escondido,
  onAbrir,
  onEscolher,
}: BotaoMaisProps<Chave>) {
  const pathname = usePathname();
  const areaRef = useRef<HTMLDivElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const acabouDeArrastar = useRef(false);
  const esperaDoSegurar = useRef<number | undefined>(undefined);

  const [posicao, setPosicao] = useState(posicaoGuardada ?? POSICAO_INICIAL);
  const [segurando, setSegurando] = useState(false);
  const [lugares, setLugares] = useState<LugarDaOpcao[]>([]);
  // Guarda em qual página abriu: voltar pelo gesto do celular troca a página
  // por baixo, e as opções não podem ficar abertas por cima da outra.
  const [abertoEm, setAbertoEm] = useState<string | null>(null);
  const aberto = abertoEm === pathname && !escondido;

  const fechar = useCallback(() => setAbertoEm(null), []);

  useEffect(() => {
    // O Safari apaga em 7 dias o cookie gravado pela página; regravar a cada
    // visita é o que impede o botão de voltar sozinho para o canto.
    if (posicaoGuardada) guardarPosicao(posicaoGuardada);
  }, [posicaoGuardada]);

  useEffect(() => () => window.clearTimeout(esperaDoSegurar.current), []);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      fechar();
      botaoRef.current?.focus();
    };
    document.addEventListener("keydown", aoTeclar);
    // O lugar das opções é medido ao abrir; girou o celular, não vale mais.
    window.addEventListener("resize", fechar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("resize", fechar);
    };
  }, [aberto, fechar]);

  function medirArea(): Area {
    return {
      largura: areaRef.current?.clientWidth ?? 0,
      altura: areaRef.current?.clientHeight ?? 0,
    };
  }

  function aoApertar(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    acabouDeArrastar.current = false;
    // Preso ao botão, o arrasto continua mesmo que o dedo corra na frente dele.
    event.currentTarget.setPointerCapture(event.pointerId);
    gesto.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      inicio: posicao,
      atual: posicao,
      area: medirArea(),
      moveu: false,
    };
    // Cresce um pouco para mostrar que pegou e já pode ser levado.
    esperaDoSegurar.current = window.setTimeout(() => setSegurando(true), 200);
  }

  function aoMover(event: PointerEvent<HTMLButtonElement>) {
    const atual = gesto.current;
    if (!atual || atual.id !== event.pointerId) return;
    const dx = event.clientX - atual.x;
    const dy = event.clientY - atual.y;
    if (!atual.moveu) {
      if (Math.hypot(dx, dy) < FOLGA_DO_TOQUE) return;
      atual.moveu = true;
      setSegurando(true);
      fechar();
    }
    atual.atual = moverBotao(atual.inicio, dx, dy, atual.area);
    setPosicao(atual.atual);
  }

  function aoSoltar(event: PointerEvent<HTMLButtonElement>) {
    const atual = gesto.current;
    if (!atual || atual.id !== event.pointerId) return;
    gesto.current = null;
    window.clearTimeout(esperaDoSegurar.current);
    setSegurando(false);
    if (!atual.moveu) return;
    acabouDeArrastar.current = true;
    guardarPosicao(atual.atual);
  }

  function aoClicar(event: MouseEvent<HTMLButtonElement>) {
    // Soltar o botão também conta como clique para o navegador. `detail` zero é
    // o teclado, que nunca vem de um arrasto.
    if (acabouDeArrastar.current && event.detail !== 0) {
      acabouDeArrastar.current = false;
      return;
    }
    if (aberto) {
      fechar();
      return;
    }
    setLugares(lugarDasOpcoes(posicao, medirArea(), acoes.length));
    setAbertoEm(pathname);
    onAbrir();
  }

  return (
    <>
      <div
        onClick={fechar}
        aria-hidden
        className={`fixed inset-0 z-50 touch-none bg-foreground/30 transition-[opacity,visibility] duration-200 ${
          aberto ? "visible opacity-100" : "invisible opacity-0"
        }`}
      />

      {/* A área por onde ele pode andar: fora da barra de baixo no celular e do
          menu lateral no computador. Ela mesma não recebe toque. */}
      <div
        ref={areaRef}
        className={`pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] left-[calc(env(safe-area-inset-left)+0.75rem)] right-[calc(env(safe-area-inset-right)+0.75rem)] top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 md:bottom-6 md:left-[calc(var(--menu-lateral)+1.5rem)] md:right-6 md:top-6 ${
          escondido ? "invisible" : ""
        }`}
      >
        <button
          ref={botaoRef}
          type="button"
          onPointerDown={aoApertar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          onClick={aoClicar}
          aria-label={aberto ? "Fechar" : "Adicionar"}
          aria-expanded={aberto}
          style={{
            width: BOTAO,
            height: BOTAO,
            left: `calc(${posicao.x} * (100% - ${BOTAO}px))`,
            top: `calc(${posicao.y} * (100% - ${BOTAO}px))`,
          }}
          className={`fab-pop pointer-events-auto absolute flex touch-none select-none items-center justify-center rounded-full bg-primary text-white ring-4 ring-background transition-[scale,box-shadow] duration-200 ease-out [-webkit-touch-callout:none] motion-reduce:transition-none ${
            segurando
              ? "scale-115 cursor-grabbing shadow-2xl"
              : "shadow-card-hover active:scale-95"
          }`}
        >
          {aberto && (
            <span className="fab-ring pointer-events-none absolute inset-0 rounded-full bg-white/25" />
          )}
          <Plus
            size={30}
            weight="bold"
            aria-hidden
            className={`relative transition-transform duration-300 ease-out ${
              aberto ? "rotate-45" : "rotate-0"
            }`}
          />
        </button>

        {/* Sempre na página, encolhidas dentro do botão: assim elas saem dele ao
            abrir e voltam para ele ao fechar. */}
        {acoes.map((acao, indice) => {
          const Icone = acao.icon;
          const lugar = lugares[indice];
          return (
            <button
              key={acao.key}
              type="button"
              onClick={() => {
                fechar();
                onEscolher(acao.key);
              }}
              style={
                lugar && {
                  left: lugar.left,
                  top: lugar.top,
                  width: OPCAO,
                  height: OPCAO,
                  transformOrigin: `${lugar.origemX}px ${lugar.origemY}px`,
                  transitionDelay: aberto ? `${indice * 35}ms` : "0ms",
                }
              }
              className={`absolute flex flex-col items-center justify-center gap-0.5 rounded-full border border-border bg-card shadow-card-hover transition-[scale,opacity,visibility] duration-300 ease-[cubic-bezier(0.34,1.3,0.64,1)] hover:border-primary/40 active:bg-background motion-reduce:transition-none ${
                aberto
                  ? "pointer-events-auto visible scale-100 opacity-100"
                  : "invisible scale-20 opacity-0"
              }`}
            >
              <Icone size={26} weight="light" aria-hidden className={acao.cor} />
              <span className="text-[12px] font-semibold leading-tight text-foreground">
                {acao.label}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
