import type { Metadata } from "next";
import Link from "next/link";
import { GITHUB_URL } from "@/landing/links";

export const metadata: Metadata = {
  title: "Privacidade · Arandu",
  description: "O que o Arandu guarda sobre você, quem lê, e como apagar.",
  alternates: { canonical: "/privacidade" },
};

// Written from what the code does (apps/api: auth, account, memory, home; apps/web: auth): change it with the code.
export default function PrivacidadePage() {
  return (
    <main className="mx-auto flex max-w-prose flex-col gap-6 px-6 py-12 text-pretty">
      <h1 className="type-h1">Privacidade</h1>
      <p className="type-body-lg">
        O que o Arandu guarda sobre você, quem lê, e como apagar.
      </p>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Entrar</h2>
        <p className="type-body">
          Para começar, você não precisa de cadastro: o app cria uma conta de
          visitante, sem nome nem e-mail. Uma conta de visitante que não é usada
          por 30 dias é apagada com tudo o que tem.
        </p>
        <p className="type-body">
          Se você entra com o Google, guardamos o identificador da sua conta
          Google, o seu e-mail e o seu nome. A sua foto não é usada: o seu
          avatar é um dos gatos do app. Quando uma conta nova entra com o
          Google, a equipe pode receber um aviso interno com o nome dela.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">O que fica guardado</h2>
        <p className="type-body">
          As suas conversas com o Arandu, o que ele lembra de você a partir
          delas, o seu perfil, o seu progresso nas matérias e o que você
          escreveu ao terminar cada uma, e as suas coisas do jogo (peixinhos,
          itens, liga).
        </p>
        <p className="type-body">
          Tudo fica no banco de dados do Arandu, e só a API do Arandu acessa
          esse banco. A API só entrega a cada conta os dados dela.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Quem lê as suas conversas</h2>
        <p className="type-body">
          Nenhuma outra pessoa no app. Para responder, o que você escreve é
          enviado a um modelo de inteligência artificial pela OpenRouter. Na
          Liga, os outros participantes veem só o seu apelido, o seu gato e a
          sua sabedoria.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Cookies</h2>
        <p className="type-body">
          Um cookie de sessão, selado e inacessível a scripts, mantém você
          conectado. Não usamos cookies de publicidade nem de análise.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Apagar</h2>
        <p className="type-body">
          No sonho do Arandu, &ldquo;Apagar conversas&rdquo; apaga as conversas
          do sonho; o que ele aprendeu sobre você nelas continua na memória
          dele. Para apagar essa memória, ou a sua conta inteira com todos os
          dados, abra uma issue no{" "}
          <a
            className="underline"
            href={`${GITHUB_URL}/issues`}
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub do Arandu
          </a>{" "}
          com o título &ldquo;Apagar minha conta&rdquo;, sem nenhum dado
          pessoal, e respondemos por um canal privado.
        </p>
      </section>

      <p className="type-body">
        <Link className="underline" href="/">
          Voltar ao Arandu
        </Link>
      </p>
    </main>
  );
}
