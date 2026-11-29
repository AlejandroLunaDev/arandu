/**
 * What Sophia wears and stands with on a chapter of the Caminho tower: the career's things (blender/sophia/wear.py and
 * kit.py), so its theme reads at a glance. The career is the person's, by its slug; the first area that matches it
 * wins, so the narrower ones come first. Each chapter takes the next thing of its area, round again past the last.
 */
export type SophiaLook = { wear: readonly string[]; item: string };

const AREAS: { match: RegExp; wear: readonly string[]; items: readonly string[] }[] = [
  { match: /odontolog/, wear: ["coat"], items: ["KitTooth", "KitPills"] },
  { match: /veterin|zootec/, wear: ["coat", "stethoscope"], items: ["KitBone", "KitPills"] },
  {
    match: /medicin|enferm|fisioter|fonoaud|radiolog|saude|hospital|gerontolog|terapia|biomed|podolog|optometr|farmac|analises/,
    wear: ["coat", "stethoscope"],
    items: ["KitSkeleton", "KitPills", "KitMicroscope"],
  },
  { match: /nutri|gastronom|alimento/, wear: ["coat"], items: ["KitFruitPlate", "KitApple"] },
  { match: /educacao-fisica|esport|desport/, wear: [], items: ["KitDumbbell", "KitFruitPlate"] },
  { match: /quimic|biolog|biotec|ecolog|polimer|materiais/, wear: ["coat", "goggles"], items: ["KitFlask", "KitMicroscope", "KitDna"] },
  { match: /matemat|estatist|fisica|atuari|astronom|geofis/, wear: [], items: ["KitChalkboard", "KitCalculator", "KitChart"] },
  {
    match: /arquitet|urban|civil|constru|obra|edific|interiores|agrimens|estradas/,
    wear: ["hard_hat"],
    items: ["KitMaquette", "KitBuilding", "KitBricks"],
  },
  { match: /direito|juridic|penais|mediacao/, wear: ["gown"], items: ["KitGavel", "KitScales", "KitLawBook"] },
  { match: /psicolog|psicoped/, wear: [], items: ["KitCouch", "KitBooks"] },
  { match: /inteligencia-artificial|automac|mecatron|robot/, wear: [], items: ["KitRobot", "KitChip", "KitLaptop"] },
  { match: /jogos|animacao/, wear: [], items: ["KitJoystick", "KitLaptop"] },
  {
    match: /computa|software|sistemas|dados|redes|internet|informacao|ciberne/,
    wear: [],
    items: ["KitLaptop", "KitChip", "KitDiscs"],
  },
  { match: /engenharia/, wear: ["hard_hat"], items: ["KitBlueprint", "KitCalculator", "KitChart"] },
  {
    match: /administ|gestao|contab|econom|negocio|financ|comerc|marketing|empreend|logist|seguros|secretar/,
    wear: ["tie"],
    items: ["KitPiggyBank", "KitChart", "KitCalculator"],
  },
  {
    match: /jornal|comunica|publicid|relacoes-publicas|radio|cinema|audiovis|fonograf|eventos/,
    wear: [],
    items: ["KitMicrophone", "KitMegaphone"],
  },
  { match: /pedagog|professor|letras|historia|filosof|educacao|biblioteco/, wear: [], items: ["KitApple", "KitBooks", "KitChalkboard"] },
];
/** Any other career: she reads. */
const BOOKS: SophiaLook = { wear: [], item: "KitBooks" };

export function sophiaLook(career: string | null, chapter: number): SophiaLook {
  const area = career ? AREAS.find((a) => a.match.test(career)) : undefined;
  if (!area) return BOOKS;
  return { wear: area.wear, item: area.items[chapter % area.items.length]! };
}
