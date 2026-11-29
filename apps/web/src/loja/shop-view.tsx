"use client";

import type { Caixa, CaixaContents, Shop, ShopItem, ShopItemId, Wallet } from "@arandu/contracts";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { openCaixa } from "@/caminho/actions";
import { CAIXA_ART, CaixaOpening, type CaixaTier, isCaixaTier } from "@/ui/caixa";
import { MainButton } from "@/ui/main-button";
import { Patinha, patinhaWord } from "@/ui/patinha";
import { useAttempt } from "@/ui/use-attempt";
import { type BuyRefusal, buy } from "./actions";
import s from "./loja.module.css";

const NAMES: Record<ShopItemId, string> = {
  promotion: "Oferta da semana",
  // The caixas are named by the treat they are to a cat, richer at each tier; the section already says "Caixas".
  caixa_comum: "Petisco",
  caixa_media: "Sachê",
  caixa_premium: "Banquete",
  marcador: "Marcador de página",
  peixinhos: "Peixinhos",
  vida: "Vida extra",
};
const REFUSED: Record<BuyRefusal, string> = {
  not_enough_currency: "Faltam patinhas. Nada foi gasto.",
  not_enough_peixinhos: "Faltam peixinhos. Nada foi gasto.",
  promotion_bought: "Você já pegou a oferta desta semana.",
  marcadores_full: "Você já tem todos os marcadores que cabem.",
};

const range = ({ min, max }: { min: number; max: number }, one: string, many: string) =>
  max === 0
    ? null
    : min === max
      ? `${min} ${min === 1 ? one : many}`
      : min === 0
        ? `até ${max} ${max === 1 ? one : many}`
        : `${min} a ${max} ${many}`;
const chance = (percent: number, what: string) =>
  percent === 0 ? null : percent === 100 ? what : `${percent}% de chance de ${what}`;

/** What an item gives, in a few words: a caixa's ranges are what it can hold. */
function gives({ gives: g }: ShopItem): string {
  return [
    range(g.peixinhos, "peixinho", "peixinhos"),
    range(g.vidas, "vida", "vidas"),
    chance(g.marcador, "um marcador"),
    chance(g.planta, "uma planta"),
  ]
    .filter(Boolean)
    .join(" · ");
}

// A life is a cat's: Arandu's head, not a heart.
const Vida = () => <Image className={s.vida} src="/img/head.svg" alt="" width={40} height={40} />;
const Ribbon = () => <Image className={s.ribbon} src="/img/props/marcador.webp" alt="" width={23} height={64} />;
const Fish = ({ size = 26 }: { size?: number }) => (
  <Image src="/img/props/fish.webp" alt="" width={size} height={size} />
);

function Art({ item }: { item: ShopItem }) {
  if (isCaixaTier(item.id)) {
    const art = CAIXA_ART[item.id];
    return <Image className={s.caixa} src={art.src} alt="" width={art.width} height={240} />;
  }
  if (item.id === "marcador") return <Ribbon />;
  if (item.gives.vidas.max > 0) return <Vida />;
  return <Fish size={56} />;
}

/** A bought caixa shows its tier ("shop:<tier>:<uuid>"); any other (a lesson's, a season's) shows as the plainest. */
const tierOf = ({ reason }: Caixa): CaixaTier => {
  const tier = reason.startsWith("shop:") ? reason.split(":")[1] : undefined;
  return tier && isCaixaTier(tier) ? tier : "caixa_comum";
};

/**
 * L2, as Clash Royale's shop: the wallet on top, the week's promotion as the big offer, then the caixas and the items,
 * each with its price on its button. A bought caixa opens at once, on its own sheet; one earned but never opened (its
 * screen left before it was) waits on top of the caixas, opened on the same sheet.
 */
export function ShopView({ shop, wallet: initial, unopened }: { shop: Shop; wallet: Wallet; unopened: Caixa[] }) {
  const router = useRouter();
  const { busy, failed, attempt } = useAttempt();
  const [wallet, setWallet] = useState(initial);
  // A refresh (a caixa opened, the day's gift) brings the server's wallet: it wins over the one a purchase set.
  const [given, setGiven] = useState(initial);
  if (given !== initial) {
    setGiven(initial);
    setWallet(initial);
  }
  /** The item last tapped, and why the API refused it, if it did: said on that item. */
  const [tapped, setTapped] = useState<{ item: ShopItemId; refused: BuyRefusal | null } | null>(null);
  /** The caixa just bought: its tier, its id, then what it held, and whether its opening has shown it. */
  const [caixa, setCaixa] = useState<{
    tier: CaixaTier;
    id: number;
    contents: CaixaContents | null;
    shown: boolean;
  } | null>(null);
  const opening = useAttempt();
  const open = () =>
    caixa &&
    !caixa.contents &&
    !opening.busy &&
    opening.attempt(async () => {
      const contents = await openCaixa(caixa.id);
      setCaixa({ ...caixa, contents });
      router.refresh();
    });

  const has = (item: ShopItem) => (item.pays === "currency" ? wallet.currency : wallet.peixinhos) >= item.price;
  const purchase = (item: ShopItem) =>
    attempt(async () => {
      setTapped({ item: item.id, refused: null });
      const bought = await buy(item.id);
      if ("refused" in bought) return setTapped({ item: item.id, refused: bought.refused });
      setWallet(bought.wallet);
      if (bought.caixaId !== null && isCaixaTier(item.id))
        setCaixa({ tier: item.id, id: bought.caixaId, contents: null, shown: false });
      router.refresh();
    });

  /** Under an item's price: why its purchase was refused or failed, else what is missing to afford it. */
  const why = (item: ShopItem, sold: boolean) => {
    if (tapped?.item === item.id && (tapped.refused || failed))
      return (
        <small className={s.why} role="alert">
          {tapped.refused ? REFUSED[tapped.refused] : "Não consegui comprar agora. Tenta de novo?"}
        </small>
      );
    const short = item.price - (item.pays === "currency" ? wallet.currency : wallet.peixinhos);
    if (sold || short <= 0) return null;
    const word = item.pays === "currency" ? patinhaWord(short) : short === 1 ? "peixinho" : "peixinhos";
    return <small className={s.short}>{`${short === 1 ? "Falta" : "Faltam"} ${short} ${word}`}</small>;
  };

  const price = (item: ShopItem, sold = false) => (
    <div className={s.buy}>
      <button type="button" className={s.price} disabled={busy || sold || !has(item)} onClick={() => purchase(item)}>
        {sold ? (
          "Comprado"
        ) : (
          <>
            {item.pays === "currency" ? <Patinha className={s.coin} /> : <Fish size={20} />}
            {item.price}
            <span className="sr-only"> {item.pays === "currency" ? patinhaWord(item.price) : "peixinhos"}</span>
          </>
        )}
      </button>
      {why(item, sold)}
    </div>
  );

  const card = (item: ShopItem) => (
    <li key={item.id} className={s.card}>
      <div className={s.art}>
        <Art item={item} />
      </div>
      <h3>{NAMES[item.id]}</h3>
      {/* What a caixa holds is a surprise: only what it is called. */}
      <p>{item.caixa ? "" : gives(item)}</p>
      {price(item)}
    </li>
  );

  const { promotion } = shop;

  return (
    <div className={s.loja}>
      <header className={s.wallet}>
        <p aria-label={`${wallet.currency} ${patinhaWord(wallet.currency)}`}>
          <Patinha />
          {wallet.currency}
        </p>
        <p aria-label={`${wallet.peixinhos} peixinhos`}>
          <Fish size={24} />
          {wallet.peixinhos}
        </p>
        <p aria-label={`${wallet.vidas} ${wallet.vidas === 1 ? "vida extra" : "vidas extras"}`}>
          <Vida />
          {wallet.vidas}
        </p>
        <p aria-label={`${wallet.marcadores} ${wallet.marcadores === 1 ? "marcador" : "marcadores"}`}>
          <Ribbon />
          {wallet.marcadores}
        </p>
      </header>

      <section className={s.offer} aria-labelledby="offer">
        <div className={s.art}>
          <Art item={promotion} />
        </div>
        <div className={s.offerText}>
          {/* The week is São Paulo's, Monday first: the promotion always lasts until Sunday night (endsAt). */}
          <p className={s.cap}>Até domingo</p>
          <h2 id="offer">{NAMES.promotion}</h2>
          <p>{gives(promotion)}</p>
        </div>
        {price(promotion, promotion.bought)}
      </section>

      {unopened.length > 0 && (
        <section aria-labelledby="para-abrir">
          <h2 id="para-abrir" className={s.title}>
            Para abrir
          </h2>
          <ul className={s.grid}>
            {unopened.map((c) => {
              const tier = tierOf(c);
              const art = CAIXA_ART[tier];
              return (
                <li key={c.id} className={s.card}>
                  <div className={s.art}>
                    <Image className={s.caixa} src={art.src} alt="" width={art.width} height={240} />
                  </div>
                  <h3>{NAMES[tier]}</h3>
                  <p />
                  <div className={s.buy}>
                    <button
                      type="button"
                      className={s.price}
                      disabled={caixa !== null}
                      onClick={() => setCaixa({ tier, id: c.id, contents: null, shown: false })}
                    >
                      Abrir
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="caixas">
        <h2 id="caixas" className={s.title}>
          Caixas
        </h2>
        <ul className={s.grid}>{shop.items.filter((i) => i.caixa).map(card)}</ul>
      </section>

      <section aria-labelledby="itens">
        <h2 id="itens" className={s.title}>
          Itens
        </h2>
        <ul className={s.grid}>{shop.items.filter((i) => !i.caixa).map(card)}</ul>
      </section>

      {caixa &&
        // Over the whole screen, not the Loja's sheet: the sheet's panel would hold a fixed layer inside it. Once its
        // prizes are out, a second tap anywhere takes them and closes it; the small button is its keyboard way.
        createPortal(
          <div
            className={s.sheet}
            role="dialog"
            aria-modal="true"
            aria-label={NAMES[caixa.tier]}
            onClick={() => caixa.contents && caixa.shown && setCaixa(null)}
          >
            <CaixaOpening
              tier={caixa.tier}
              contents={caixa.contents}
              onShown={() => setCaixa((now) => now && { ...now, shown: true })}
              onTap={open}
              label={caixa.contents ? `${NAMES[caixa.tier]}, aberta` : NAMES[caixa.tier]}
              className={s.opening}
            />
            {caixa.contents && caixa.shown ? (
              <>
                <h2>{NAMES[caixa.tier]}</h2>
                <ul className={s.won}>
                  {caixa.contents.peixinhos > 0 && (
                    <li>
                      <Fish size={28} />+{caixa.contents.peixinhos} peixinhos
                    </li>
                  )}
                  {caixa.contents.currency > 0 && (
                    <li>
                      <Patinha className={s.coin} />+{caixa.contents.currency} {patinhaWord(caixa.contents.currency)}
                    </li>
                  )}
                  {caixa.contents.sabedoria > 0 && <li>+{caixa.contents.sabedoria} de sabedoria</li>}
                  {caixa.contents.vidas > 0 && (
                    <li>
                      <Vida />+{caixa.contents.vidas} {caixa.contents.vidas === 1 ? "vida" : "vidas"}
                    </li>
                  )}
                  {caixa.contents.marcador && (
                    <li>
                      <Ribbon />
                      Um marcador de página
                    </li>
                  )}
                  {caixa.contents.roomItem && <li>Para o seu quarto: {caixa.contents.roomItem}</li>}
                </ul>
                <button type="button" className={s.take} autoFocus onClick={() => setCaixa(null)}>
                  Toca pra pegar
                </button>
              </>
            ) : caixa.contents ? null : (
              <>
                <h2>{NAMES[caixa.tier]}</h2>
                {opening.failed && (
                  <p className={s.error} role="alert">
                    Não consegui abrir a caixa agora. Tenta de novo?
                  </p>
                )}
                <MainButton autoFocus disabled={opening.busy} onClick={open}>
                  {opening.busy ? "Abrindo…" : "Abrir a caixa"}
                </MainButton>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
