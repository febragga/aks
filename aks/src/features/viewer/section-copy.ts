import type { SectionFamily, StructuralSection } from "../../lib/aks/structural/model";
import type { SectionIssue } from "../../lib/aks/structural/sections/geometry";

const labels = {
  library: ["Biblioteca de seções", "Section library", "Bibliothèque de sections"],
  project: ["Seções do projeto", "Project sections", "Sections du projet"],
  catalog: ["Perfis comerciais", "Standard profiles", "Profilés du commerce"],
  personal: ["Biblioteca pessoal", "Personal library", "Bibliothèque personnelle"],
  remember: ["Salvar na biblioteca pessoal", "Save to personal library", "Enregistrer dans la bibliothèque personnelle"],
  search: ["Buscar seções", "Search sections", "Rechercher des sections"],
  name: ["Nome", "Name", "Nom"],
  family: ["Família", "Family", "Famille"],
  source: ["Origem", "Source", "Source"],
  all: ["Todas", "All", "Toutes"],
  projectsEmpty: ["Nenhuma seção encontrada.", "No sections found.", "Aucune section trouvée."],
  new: ["Nova seção", "New section", "Nouvelle section"],
  save: ["Salvar seção", "Save section", "Enregistrer la section"],
  edit: ["Editar seção", "Edit section", "Modifier la section"],
  rename: ["Renomear", "Rename", "Renommer"],
  updateShared: ["Atualizar definição", "Update definition", "Mettre à jour la définition"],
  duplicate: ["Duplicar", "Duplicate", "Dupliquer"],
  derive: ["Criar variante paramétrica", "Create parametric variant", "Créer une variante paramétrique"],
  variant: ["Variante", "Variant", "Variante"],
  add: ["Adicionar ao projeto", "Add to project", "Ajouter au projet"],
  remove: ["Excluir seção", "Delete section", "Supprimer la section"],
  close: ["Fechar", "Close", "Fermer"],
  cancel: ["Cancelar", "Cancel", "Annuler"],
  assign: ["Atribuir seção", "Assign section", "Affecter la section"],
  saveAndAssign: ["Salvar e atribuir", "Save and assign", "Enregistrer et affecter"],
  unassign: ["Remover atribuição", "Clear assignment", "Retirer l’affectation"],
  selectMembers: ["Selecionar barras associadas", "Select assigned members", "Sélectionner les barres affectées"],
  onlySection: ["Isolar seção", "Isolate section", "Isoler la section"],
  clearFilter: ["Limpar filtro de seção", "Clear section filter", "Effacer le filtre de section"],
  assigned: ["Barras associadas", "Assigned members", "Barres affectées"],
  selected: ["Barras selecionadas", "Selected members", "Barres sélectionnées"],
  chooseMembers: ["Selecione barras para atribuir ou rotacionar.", "Select members to assign or rotate.", "Sélectionnez les barres à affecter ou à faire pivoter."],
  shared: ["A atualização afeta todas as barras associadas.", "The update affects all assigned members.", "La mise à jour affecte toutes les barres associées."],
  used: ["Remova ou substitua as atribuições antes de excluir.", "Clear or replace assignments before deleting.", "Retirez ou remplacez les affectations avant de supprimer."],
  rotate: ["Aplicar rotação", "Apply rotation", "Appliquer la rotation"],
  rotation: ["Rotação da seção", "Section rotation", "Rotation de la section"],
  angleError: ["Informe um ângulo válido em graus ou rad.", "Enter a valid angle in degrees or rad.", "Saisissez un angle valide en degrés ou rad."],
  unavailable: ["Indisponível", "Unavailable", "Indisponible"],
  preview: ["Desenho da seção transversal", "Cross-section drawing", "Dessin de la section transversale"],
  previewOptions: ["Exibir no desenho", "Show in drawing", "Afficher sur le dessin"],
  dimensions: ["Dimensões", "Dimensions", "Dimensions"],
  centroid: ["Centroide", "Centroid", "Centre géométrique"],
  axes: ["Eixos locais", "Local axes", "Axes locaux"],
  principal: ["Eixos principais", "Principal axes", "Axes principaux"],
  insertion: ["Origem e inserção", "Origin and insertion", "Origine et insertion"],
  isotropic: ["Direção principal indeterminada", "Indeterminate principal direction", "Direction principale indéterminée"],
  properties: ["Propriedades geométricas", "Geometric properties", "Propriétés géométriques"],
  calculated: ["Calculado", "Calculated", "Calculé"],
  declared: ["Declarado", "Declared", "Déclaré"],
  difference: ["Diferença", "Difference", "Écart"],
  compare: ["Comparar com", "Compare with", "Comparer avec"],
  units: ["Unidades da seção", "Section units", "Unités de section"],
  chord: ["Contorno curvo discretizado em cordas.", "Curved contour sampled with chords.", "Contour courbe discrétisé en cordes."],
  modulus: ["W usa a distância à fibra extrema em cada sentido. Iyz segue ∫yz dA.", "W uses the extreme-fibre distance in each direction. Iyz follows ∫yz dA.", "W utilise la distance à la fibre extrême dans chaque sens. Iyz suit ∫yz dA."],
  torsionUnavailable: ["J exige um método específico para esta geometria.", "J requires a method specific to this geometry.", "J exige une méthode propre à cette géométrie."],
  orientation: ["Orientação da ocorrência", "Instance orientation", "Orientation de l’occurrence"],
  original: ["IFC original", "Original IFC", "IFC d’origine"],
  derived: ["Geometria derivada", "Derived geometry", "Géométrie dérivée"],
  overlay: ["Sobreposição", "Overlay", "Superposition"],
  physicalSource: ["Origem física", "Physical source", "Origine physique"],
  fallback: ["Barras sem geometria física aparecem como linhas.", "Members without physical geometry appear as lines.", "Les barres sans géométrie physique sont affichées sous forme de lignes."],
  sectionColor: ["Cores por seção", "Colors by section", "Couleurs par section"],
  sectionNames: ["Nomes das seções", "Section names", "Noms des sections"],
  unassigned: ["Sem seção", "Unassigned section", "Sans section"],
  active: ["Seção para novas barras", "Section for new members", "Section des nouvelles barres"],
  allSections: ["Todas as seções", "All sections", "Toutes les sections"],
  noComparison: ["Nenhuma", "None", "Aucune"],
  localError: ["A biblioteca pessoal não está acessível.", "The personal library is unavailable.", "La bibliothèque personnelle est inaccessible."],
} as const;

export const familyLabels: Record<SectionFamily, readonly [string, string, string]> = {
  rectangle: ["Retangular", "Rectangle", "Rectangle"], square: ["Quadrada", "Square", "Carrée"],
  circle: ["Circular", "Circle", "Circulaire"], ellipse: ["Elíptica", "Ellipse", "Elliptique"],
  triangle: ["Triangular isósceles", "Isosceles triangle", "Triangle isocèle"],
  i: ["Perfil I / H", "I / H section", "Profilé I / H"], channel: ["Perfil U / C", "U / C channel", "Profilé U / C"],
  angle: ["Perfil L", "L angle", "Cornière L"], tee: ["Perfil T", "T section", "Profilé T"],
  zee: ["Perfil Z", "Z section", "Profilé Z"], rhs: ["Tubo retangular · RHS", "Rectangular hollow · RHS", "Tube rectangulaire · RHS"],
  shs: ["Tubo quadrado · SHS", "Square hollow · SHS", "Tube carré · SHS"],
  chs: ["Tubo circular · CHS", "Circular hollow · CHS", "Tube circulaire · CHS"],
};

export const categoryLabels: Record<StructuralSection["category"], readonly [string, string, string]> = {
  parametric: ["Paramétrica", "Parametric", "Paramétrique"], catalog: ["Catálogo", "Catalog", "Catalogue"],
  ifc: ["Importada do IFC", "Imported from IFC", "Importée de l’IFC"], custom: ["Personalizada", "Custom", "Personnalisée"],
};

export const issueLabels: Record<SectionIssue, readonly [string, string, string]> = {
  "missing-dimensions": ["Preencha as dimensões da seção.", "Enter the section dimensions.", "Renseignez les dimensions de la section."],
  "invalid-dimensions": ["Revise a dimensão indicada.", "Check the indicated dimension.", "Vérifiez la dimension indiquée."],
  "incompatible-thickness": ["A espessura excede o espaço disponível.", "Thickness exceeds the available space.", "L’épaisseur dépasse l’espace disponible."],
  "incompatible-radius": ["O raio excede o espaço disponível.", "The radius exceeds the available space.", "Le rayon dépasse l’espace disponible."],
  "degenerate-contour": ["Contorno degenerado.", "Degenerate contour.", "Contour dégénéré."],
  "intersecting-contour": ["O contorno se intercepta.", "The contour intersects itself.", "Le contour s’auto-intersecte."],
  "invalid-hole": ["O vazio toca ou cruza outro contorno.", "A void touches or crosses another contour.", "Un vide touche ou croise un autre contour."],
  "disconnected-regions": ["Regiões desconectadas ainda não são avaliadas.", "Disconnected regions are not evaluated yet.", "Les régions disjointes ne sont pas encore évaluées."],
  "unstable-geometry": ["Geometria fora da precisão suportada.", "Geometry outside supported precision.", "Géométrie hors de la précision prise en charge."],
  "unsupported-profile": ["Geometria de seção sem interpretação disponível.", "Section geometry cannot be interpreted.", "Géométrie de section sans interprétation disponible."],
};

export const methodLabels: Record<string, readonly [string, string, string]> = {
  analytical: ["Fórmula analítica", "Analytical formula", "Formule analytique"],
  polygon: ["Integração poligonal", "Polygon integration", "Intégration polygonale"],
  "arc-chords": ["Integração por cordas", "Chord integration", "Intégration sur cordes"],
  "saint-venant-series": ["Série de Saint-Venant", "Saint-Venant series", "Série de Saint-Venant"],
  "ifc-declared": ["Declarado no IFC", "IFC declared", "Déclaré dans l’IFC"],
  "catalog-declared": ["Declarado no catálogo", "Catalog declared", "Déclaré au catalogue"],
  "user-declared": ["Declarado pelo usuário", "User declared", "Déclaré par l’utilisateur"],
};

export const dimensionLabels: Record<string, readonly [string, string, string]> = {
  b: ["Largura b", "Width b", "Largeur b"], h: ["Altura h", "Depth h", "Hauteur h"],
  d: ["Diâmetro D", "Diameter D", "Diamètre D"], t: ["Espessura t", "Thickness t", "Épaisseur t"],
  tw: ["Espessura da alma tw", "Web thickness tw", "Épaisseur d’âme tw"],
  tf: ["Espessura da mesa tf", "Flange thickness tf", "Épaisseur de semelle tf"],
  r: ["Raio de concordância r", "Root radius r", "Rayon de raccordement r"],
  ro: ["Raio externo", "Outer radius", "Rayon extérieur"], ri: ["Raio interno", "Inner radius", "Rayon intérieur"],
};

export function getSectionCopy(locale: string) {
  const language = locale === "pt-BR" ? 0 : locale === "fr" ? 2 : 1;
  const copy = Object.fromEntries(Object.entries(labels).map(([key, translations]) => [key, translations[language]])) as Record<keyof typeof labels, string>;
  return { copy, language };
}
