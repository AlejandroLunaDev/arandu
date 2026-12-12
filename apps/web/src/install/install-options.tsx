"use client";

import Image from "next/image";
import Link from "next/link";
import qrcode from "qrcode-generator";
import { useRouter } from "next/navigation";
import { chooseBrowser, useInstall } from "./use-install";

// How to get the app, by device. On a phone, install it or use it in the browser; on a desktop a QR takes it to the
// phone, and "Testar no navegador" opens it here, in a phone-sized column.

/** The QR for this deploy's own app: dev's opens dev, production's opens production. */
function qrFor(url: string) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return qr.createDataURL(4, 2);
}
export function InstallOptions() {
  const { where, install } = useInstall();
  const router = useRouter();

  // A phone that would rather not install (or can't) opens the app here, in its browser.
  const inBrowser = (
    <button
      type="button"
      className="ar-btn ar-btn--secondary ar-btn--sm"
      onClick={() => {
        chooseBrowser();
        router.push("/app");
      }}
    >
      Usar no navegador
    </button>
  );

  if (where === "iphone")
    return (
      <div className="flex flex-col items-center gap-3">
        <p className="type-body text-text-muted">
          No Safari, toque em <strong className="text-text">Compartilhar</strong> e depois em{" "}
          <strong className="text-text">Adicionar à Tela de Início</strong>.
        </p>
        {inBrowser}
      </div>
    );

  if (where === "phone")
    return install ? (
      <div className="flex flex-col items-center gap-3">
        <button type="button" className="ar-btn ar-btn--primary" onClick={install}>
          Instalar o app
        </button>
        {inBrowser}
      </div>
    ) : (
      // No install prompt: Chrome names its menu item either way, and some browsers offer none.
      <div className="flex flex-col items-center gap-3">
        <p className="type-body text-text-muted">
          No menu do navegador, toque em <strong className="text-text">Instalar app</strong> ou{" "}
          <strong className="text-text">Adicionar à tela inicial</strong>.
        </p>
        {inBrowser}
      </div>
    );

  if (where === "desktop")
    return (
      <div className="flex flex-col items-center gap-3">
        <Image className="rounded-md" src={qrFor(`${location.origin}/app`)} alt="QR code que abre o Arandu no celular" width={160} height={160} unoptimized />
        <p className="type-label">Abra no seu celular</p>
        <Link className="ar-btn ar-btn--secondary ar-btn--sm" href="/app">
          Testar no navegador
        </Link>
      </div>
    );

  return null;
}
