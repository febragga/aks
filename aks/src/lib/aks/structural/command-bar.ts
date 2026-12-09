export type ModelerToolId =
  | "select"
  | "add-node"
  | "add-member"
  | "polyline"
  | "move"
  | "copy"
  | "rotate"
  | "mirror"
  | "array"
  | "split"
  | "merge"
  | "delete"
  | "cplane"
  | "generator";

export const loadingActions = ["support","release","node-load","load-moment","point-load","distributed-load","self-weight","thermal-load","load-case","load-combination"] as const;
export type LoadingCommandId = typeof loadingActions[number];
export function isLoadingCommand(id: string): id is LoadingCommandId {
  return (loadingActions as readonly string[]).includes(id);
}

export type CommandBarActionId =
  | ModelerToolId
  | LoadingCommandId
  | "undo"
  | "redo"
  | "cancel"
  | "grid"
  | "ortho"
  | "polar"
  | "osnap"
  | "renumber"
  | "group";

export interface CommandDefinition {
  readonly id: CommandBarActionId;
  readonly canonical: string;
  readonly aliases: readonly string[];
  readonly labels: {
    readonly "pt-BR": string;
    readonly en: string;
    readonly fr: string;
  };
  readonly shortcut?: string;
}

export const COMMAND_DEFINITIONS: readonly CommandDefinition[] = [
  { id: "support", canonical: "SUPPORT", aliases: ["support","apoio","appui"],
    labels: { "pt-BR": "Apoios", en: "Supports", fr: "Appuis" } },
  { id: "release", canonical: "RELEASE", aliases: ["release","liberacao","relachement"],
    labels: { "pt-BR": "Liberações", en: "End releases", fr: "Relâchements" } },
  { id: "node-load", canonical: "NODELOAD", aliases: ["nodeload","carganodal","chargenodale"],
    labels: { "pt-BR": "Carga nodal", en: "Nodal load", fr: "Charge nodale" } },
  { id: "load-moment", canonical: "MOMENT", aliases: ["moment","momento"],
    labels: { "pt-BR": "Momento concentrado", en: "Point moment", fr: "Moment ponctuel" } },
  { id: "point-load", canonical: "POINTLOAD", aliases: ["pointload","cargapontual","chargeponctuelle"],
    labels: { "pt-BR": "Carga concentrada", en: "Point load", fr: "Charge ponctuelle" } },
  { id: "distributed-load", canonical: "DISTLOAD", aliases: ["distload","cargadistribuida","chargerepartie"],
    labels: { "pt-BR": "Carga distribuída", en: "Distributed load", fr: "Charge répartie" } },
  { id: "self-weight", canonical: "SELFWEIGHT", aliases: ["selfweight","pesoproprio","poidspropre"],
    labels: { "pt-BR": "Peso próprio", en: "Self-weight", fr: "Poids propre" } },
  { id: "thermal-load", canonical: "THERMAL", aliases: ["thermal","termica","thermique"],
    labels: { "pt-BR": "Ação térmica", en: "Thermal action", fr: "Action thermique" } },
  { id: "load-case", canonical: "LOADCASE", aliases: ["loadcase","casodecarga","casdecharge"],
    labels: { "pt-BR": "Caso de carga", en: "Load case", fr: "Cas de charge" } },
  { id: "load-combination", canonical: "LOADCOMBO", aliases: ["loadcombo","combinacao","combinaison"],
    labels: { "pt-BR": "Combinação de carga", en: "Load combination", fr: "Combinaison de charges" } },
  {
    id: "select",
    canonical: "Select",
    aliases: ["select", "sel", "selecionar", "selectionner"],
    labels: { "pt-BR": "Selecionar", en: "Select", fr: "Sélectionner" },
    shortcut: "V",
  },
  {
    id: "add-node",
    canonical: "Node",
    aliases: ["node", "n", "no", "nó", "noeud", "nœud", "point", "pt"],
    labels: { "pt-BR": "Adicionar nó", en: "Add node", fr: "Ajouter un nœud" },
    shortcut: "N",
  },
  {
    id: "add-member",
    canonical: "Member",
    aliases: ["member", "m", "barra", "barre", "line", "beam", "bar"],
    labels: { "pt-BR": "Adicionar barra", en: "Add member", fr: "Ajouter une barre" },
    shortcut: "B",
  },
  {
    id: "polyline",
    canonical: "Polyline",
    aliases: ["polyline", "pl", "poly", "polilinha", "polyligne", "chain"],
    labels: { "pt-BR": "Barras em polilinha", en: "Polyline members", fr: "Barres en polyligne" },
    shortcut: "P",
  },
  {
    id: "move",
    canonical: "Move",
    aliases: ["move", "mv", "mover", "deplacer", "déplacer"],
    labels: { "pt-BR": "Mover", en: "Move", fr: "Déplacer" },
    shortcut: "G",
  },
  {
    id: "copy",
    canonical: "Copy",
    aliases: ["copy", "co", "cp", "copiar", "copier"],
    labels: { "pt-BR": "Copiar", en: "Copy", fr: "Copier" },
    shortcut: "C",
  },
  {
    id: "rotate",
    canonical: "Rotate",
    aliases: ["rotate", "ro", "rot", "rotacionar", "girar", "pivoter"],
    labels: { "pt-BR": "Rotacionar", en: "Rotate", fr: "Pivoter" },
  },
  {
    id: "mirror",
    canonical: "Mirror",
    aliases: ["mirror", "mi", "espelhar", "miroir"],
    labels: { "pt-BR": "Espelhar", en: "Mirror", fr: "Miroir" },
  },
  {
    id: "array",
    canonical: "Array",
    aliases: ["array", "ar", "matriz", "reseau", "réseau"],
    labels: { "pt-BR": "Matriz (Array)", en: "Array", fr: "Réseau" },
  },
  {
    id: "split",
    canonical: "Split",
    aliases: ["split", "sp", "dividir", "diviser", "divide"],
    labels: { "pt-BR": "Dividir barra", en: "Split member", fr: "Diviser la barre" },
    shortcut: "S",
  },
  {
    id: "merge",
    canonical: "Merge",
    aliases: ["merge", "mg", "unir", "fusionner"],
    labels: { "pt-BR": "Unir nós", en: "Merge nodes", fr: "Fusionner les nœuds" },
    shortcut: "J",
  },
  {
    id: "delete",
    canonical: "Delete",
    aliases: ["delete", "del", "excluir", "supprimer", "remove"],
    labels: { "pt-BR": "Excluir", en: "Delete", fr: "Supprimer" },
    shortcut: "Del",
  },
  {
    id: "undo",
    canonical: "Undo",
    aliases: ["undo", "u", "desfazer", "annuler"],
    labels: { "pt-BR": "Desfazer", en: "Undo", fr: "Annuler" },
    shortcut: "Ctrl+Z",
  },
  {
    id: "redo",
    canonical: "Redo",
    aliases: ["redo", "refazer", "retablir", "rétablir"],
    labels: { "pt-BR": "Refazer", en: "Redo", fr: "Rétablir" },
    shortcut: "Ctrl+Y",
  },
  {
    id: "cplane",
    canonical: "CPlane",
    aliases: ["cplane", "cp-plane", "plano", "plan"],
    labels: { "pt-BR": "Plano de construção", en: "Construction plane", fr: "Plan de construction" },
  },
  {
    id: "grid",
    canonical: "Grid",
    aliases: ["grid", "grade", "grille"],
    labels: { "pt-BR": "Grade estrutural", en: "Structural grid", fr: "Grille structurelle" },
  },
  {
    id: "ortho",
    canonical: "Ortho",
    aliases: ["ortho", "ortogonal", "orthogonal"],
    labels: { "pt-BR": "Modo ortogonal", en: "Ortho mode", fr: "Mode orthogonal" },
  },
  {
    id: "polar",
    canonical: "Polar",
    aliases: ["polar", "polaire"],
    labels: { "pt-BR": "Rastreamento polar", en: "Polar tracking", fr: "Suivi polaire" },
  },
  {
    id: "osnap",
    canonical: "OSNAP",
    aliases: ["osnap", "snap", "atracao", "atração", "accrochage"],
    labels: { "pt-BR": "OSNAP estrutural", en: "Structural OSNAP", fr: "Accrochage structurel" },
  },
  {
    id: "generator",
    canonical: "Generate",
    aliases: ["generate", "gen", "portal", "frame", "truss", "portico", "pórtico", "trelica", "treliça", "treillis", "gerador"],
    labels: { "pt-BR": "Geradores paramétricos", en: "Parametric generators", fr: "Générateurs paramétriques" },
  },
  {
    id: "group",
    canonical: "Group",
    aliases: ["group", "grupo", "groupe"],
    labels: { "pt-BR": "Grupos estruturais", en: "Structural groups", fr: "Groupes structurels" },
  },
  {
    id: "renumber",
    canonical: "Renumber",
    aliases: ["renumber", "renumerar", "renumeroter", "renumérotér"],
    labels: { "pt-BR": "Renumerar", en: "Renumber", fr: "Renuméroter" },
  },
  {
    id: "cancel",
    canonical: "Cancel",
    aliases: ["cancel", "esc", "cancelar", "annuler-outil"],
    labels: { "pt-BR": "Cancelar", en: "Cancel", fr: "Annuler" },
    shortcut: "Esc",
  },
];

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function matchCommandInput(input: string): CommandDefinition | undefined {
  const token = normalizeToken(input.split(/\s+/)[0] ?? "");
  if (!token) return undefined;
  return COMMAND_DEFINITIONS.find(
    (def) =>
      normalizeToken(def.canonical) === token ||
      def.aliases.some((alias) => normalizeToken(alias) === token)
  );
}

export function suggestCommands(
  query: string,
  locale: "pt-BR" | "en" | "fr",
  limit = 6
): readonly CommandDefinition[] {
  const token = normalizeToken(query);
  if (!token) return COMMAND_DEFINITIONS.slice(0, limit);
  const scored: { def: CommandDefinition; score: number }[] = [];
  for (const def of COMMAND_DEFINITIONS) {
    const canonical = normalizeToken(def.canonical);
    const label = normalizeToken(def.labels[locale]);
    const aliases = def.aliases.map(normalizeToken);
    if (canonical === token || aliases.includes(token)) {
      scored.push({ def, score: 0 });
    } else if (canonical.startsWith(token) || aliases.some((a) => a.startsWith(token))) {
      scored.push({ def, score: 1 });
    } else if (label.includes(token) || canonical.includes(token)) {
      scored.push({ def, score: 2 });
    }
  }
  scored.sort((a, b) => a.score - b.score || a.def.canonical.localeCompare(b.def.canonical));
  return scored.slice(0, limit).map((s) => s.def);
}
