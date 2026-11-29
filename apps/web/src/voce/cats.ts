import type { CatAvatar } from "@arandu/contracts";

/** Each portrait's breed, as blender/npcs/build.py models it: the picker names the cat by it. */
export const BREEDS: Record<CatAvatar, string> = {
  "coruja-noturna": "Azul Russo",
  "lapis-veloz": "Abissínio",
  "marca-texto": "Laranja sem raça definida",
  "nota-dez": "Siamês",
  "cafe-e-livros": "Burmês",
  "pergunta-boa": "Scottish Fold",
  "caderno-azul": "British Shorthair",
  "leitora-voraz": "Ragdoll",
  rascunho: "Frajola sem raça definida",
  "ideia-fixa": "Bengal",
  sublinhado: "Persa",
  "ponto-e-virgula": "Tricolor sem raça definida",
  fichamento: "Maine Coon",
  "biblioteca-viva": "Norueguês da Floresta",
  "regua-e-compasso": "Sphynx",
  "mapa-mental": "Sagrado da Birmânia",
  "post-it-amarelo": "Angorá Turco",
  "prova-surpresa": "Savannah",
  "borracha-fiel": "Siberiano",
  "clipe-dourado": "Mau Egípcio",
  "estojo-cheio": "Exótico de pelo curto",
  "resumo-bom": "Devon Rex",
  "lupa-curiosa": "Oriental de pelo curto",
  "giz-de-cera": "Van Turco",
  "tinta-fresca": "Himalaio",
  "folha-pautada": "American Shorthair",
  "atlas-aberto": "Bobtail Japonês",
  eureka: "Ocicat",
  "dever-de-casa": "Tonquinês",
  "marcador-roxo": "Balinês",
  "lousa-limpa": "Persa Chinchila",
  apontador: "Cornish Rex",
  glossario: "Somali",
  "grifo-verde": "Korat",
  "hora-do-estudo": "Escaminha sem raça definida",
};

export const CATS = Object.keys(BREEDS) as CatAvatar[];

/** The cat of an avatar URL ("/img/npcs/<cat>.webp"), or null when it is none of the 35. */
export const catOf = (avatarUrl: string | null): CatAvatar | null => {
  const slug = /^\/img\/npcs\/([a-z-]+)\.webp$/.exec(avatarUrl ?? "")?.[1];
  return CATS.find((cat) => cat === slug) ?? null;
};

/** The nickname the API takes (PUT /me/wardrobe): 2 to 20 letters, digits, spaces and . _ - */
export const NICKNAME = /^[\p{L}\p{N} ._-]{2,20}$/u;
