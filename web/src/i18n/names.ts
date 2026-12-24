import { language } from "./language.ts";

/** English names of the genera and species in the tree register, which gives only botanical and German ones. Added by hand. */
const ENGLISH: Record<string, string> = {
  Acer: "Maple", Aesculus: "Horse chestnut", Ailanthus: "Tree of heaven", Alnus: "Alder", Betula: "Birch", Carpinus: "Hornbeam",
  Castanea: "Sweet chestnut", Catalpa: "Catalpa", Celtis: "Hackberry", Cercidiphyllum: "Katsura", Cornus: "Dogwood", Corylus: "Hazel",
  Crataegus: "Hawthorn", Davidia: "Handkerchief tree", Fagus: "Beech", Fraxinus: "Ash", Ginkgo: "Ginkgo", Gleditsia: "Honey locust",
  Gymnocladus: "Coffeetree", Ilex: "Holly", Juglans: "Walnut", Koelreuteria: "Golden rain tree", Larix: "Larch", Liquidambar: "Sweetgum",
  Liriodendron: "Tulip tree", Malus: "Apple", Mespilus: "Medlar", Metasequoia: "Dawn redwood", Morus: "Mulberry", Parrotia: "Persian ironwood",
  Paulownia: "Foxglove tree", Pinus: "Pine", Platanus: "Plane", Populus: "Poplar", Prunus: "Cherry and plum", Pterocarya: "Wingnut",
  Pyrus: "Pear", Quercus: "Oak", Robinia: "Black locust", Salix: "Willow", Sequoiadendron: "Giant sequoia", Sophora: "Pagoda tree",
  Sorbus: "Rowan and whitebeam", Taxodium: "Bald cypress", Taxus: "Yew", Tetradium: "Bee tree", Thuja: "Thuja", Tilia: "Lime",
  Tsuga: "Hemlock", Ulmus: "Elm",

  "Acer campestre": "Field maple", "Acer negundo": "Box elder", "Acer platanoides": "Norway maple", "Acer pseudoplatanus": "Sycamore maple",
  "Acer rubrum": "Red maple", "Acer saccharinum": "Silver maple", "Acer saccharum": "Sugar maple",
  "Aesculus carnea": "Red horse chestnut", "Aesculus flava": "Yellow buckeye", "Aesculus hippocastanum": "Common horse chestnut",
  "Ailanthus altissima": "Tree of heaven",
  "Alnus cordata": "Italian alder", "Alnus glutinosa": "Black alder", "Alnus incana": "Grey alder", "Alnus spaethii": "Späth's alder",
  "Betula pendula": "Silver birch", "Betula platyphylla": "Japanese white birch", "Betula pubescens": "Downy birch",
  "Carpinus betulus": "Hornbeam", "Castanea sativa": "Sweet chestnut", "Catalpa bignonioides": "Indian bean tree",
  "Celtis occidentalis": "Common hackberry", "Cercidiphyllum japonicum": "Katsura", "Cornus controversa": "Wedding cake tree",
  "Corylus colurna": "Turkish hazel", "Crataegus laevigata": "Midland hawthorn", "Crataegus monogyna": "Common hawthorn",
  "Davidia involucrata": "Handkerchief tree", "Fagus sylvatica": "Beech",
  "Fraxinus excelsior": "Ash", "Fraxinus ornus": "Manna ash", "Ginkgo biloba": "Ginkgo", "Gleditsia triacanthos": "Honey locust",
  "Gymnocladus dioica": "Kentucky coffeetree", "Ilex aquifolium": "Holly", "Juglans regia": "Walnut",
  "Koelreuteria integrifolia": "Chinese flame tree", "Koelreuteria paniculata": "Golden rain tree",
  "Larix decidua": "European larch", "Liquidambar styraciflua": "Sweetgum", "Liriodendron tulipifera": "Tulip tree",
  "Malus domestica": "Orchard apple", "Malus floribunda": "Japanese crab apple", "Mespilus germanica": "Medlar",
  "Metasequoia glyptostroboides": "Dawn redwood", "Morus alba": "White mulberry", "Parrotia persica": "Persian ironwood",
  "Paulownia tomentosa": "Foxglove tree", "Pinus nigra": "Black pine", "Pinus sylvestris": "Scots pine", "Platanus hispanica": "London plane",
  "Populus berolinensis": "Berlin poplar", "Populus canadensis": "Canadian poplar", "Populus canescens": "Grey poplar",
  "Populus nigra": "Black poplar", "Populus simonii": "Simon's poplar",
  "Prunus avium": "Wild cherry", "Prunus padus": "Bird cherry", "Prunus serotina": "Black cherry", "Prunus serrulata": "Japanese cherry",
  "Prunus spinosa": "Blackthorn", "Pterocarya fraxinifolia": "Caucasian wingnut", "Pyrus communis": "Orchard pear", "Pyrus pyraster": "Wild pear",
  "Quercus cerris": "Turkey oak", "Quercus libani": "Lebanon oak", "Quercus palustris": "Pin oak", "Quercus petraea": "Sessile oak",
  "Quercus robur": "English oak", "Quercus rubra": "Red oak", "Quercus turneri": "Turner's oak", "Robinia pseudoacacia": "Black locust",
  "Salix alba": "White willow", "Sequoiadendron giganteum": "Giant sequoia", "Sorbus aucuparia": "Rowan", "Sorbus intermedia": "Swedish whitebeam",
  "Styphnolobium japonicum": "Pagoda tree", "Taxodium distichum": "Bald cypress", "Taxus baccata": "Yew", "Tetradium daniellii": "Bee tree",
  "Thuja occidentalis": "White cedar", "Tilia cordata": "Small-leaved lime", "Tilia intermedia": "Common lime",
  "Tilia platyphyllos": "Large-leaved lime", "Tilia tomentosa": "Silver lime", "Tsuga canadensis": "Eastern hemlock",
  "Ulmus glabra": "Wych elm", "Ulmus laevis": "European white elm", "Ulmus minor": "Field elm",
};

/** German names of the genera, and of the species whose usual name differs from the register or is missing there. */
const DEUTSCH: Record<string, string> = {
  Acer: "Ahorn", Aesculus: "Rosskastanie", Ailanthus: "Götterbaum", Alnus: "Erle", Betula: "Birke", Carpinus: "Hainbuche",
  Castanea: "Esskastanie", Catalpa: "Trompetenbaum", Celtis: "Zürgelbaum", Cercidiphyllum: "Katsurabaum", Cornus: "Hartriegel", Corylus: "Hasel",
  Crataegus: "Weißdorn", Davidia: "Taschentuchbaum", Fagus: "Buche", Fraxinus: "Esche", Ginkgo: "Ginkgo", Gleditsia: "Lederhülsenbaum",
  Gymnocladus: "Geweihbaum", Ilex: "Stechpalme", Juglans: "Walnuss", Koelreuteria: "Blasenbaum", Larix: "Lärche", Liquidambar: "Amberbaum",
  Liriodendron: "Tulpenbaum", Malus: "Apfel", Mespilus: "Mispel", Metasequoia: "Urweltmammutbaum", Morus: "Maulbeerbaum", Parrotia: "Eisenholzbaum",
  Paulownia: "Blauglockenbaum", Pinus: "Kiefer", Platanus: "Platane", Populus: "Pappel", Prunus: "Kirsche und Pflaume", Pterocarya: "Flügelnuss",
  Pyrus: "Birne", Quercus: "Eiche", Robinia: "Robinie", Salix: "Weide", Sequoiadendron: "Mammutbaum", Sophora: "Schnurbaum",
  Sorbus: "Eberesche und Mehlbeere", Taxodium: "Sumpfzypresse", Taxus: "Eibe", Tetradium: "Bienenbaum", Thuja: "Lebensbaum", Tilia: "Linde",
  Tsuga: "Hemlocktanne", Ulmus: "Ulme",

  "Acer campestre": "Feldahorn", "Acer negundo": "Eschenahorn", "Acer platanoides": "Spitzahorn", "Acer pseudoplatanus": "Bergahorn",
  "Acer rubrum": "Rotahorn", "Acer saccharinum": "Silberahorn", "Acer saccharum": "Zuckerahorn",
  "Aesculus carnea": "Rotblühende Rosskastanie", "Aesculus flava": "Gelbe Rosskastanie", "Aesculus hippocastanum": "Gewöhnliche Rosskastanie",
  "Ailanthus altissima": "Götterbaum",
  "Alnus cordata": "Herzblättrige Erle", "Alnus glutinosa": "Schwarzerle", "Alnus incana": "Grauerle", "Alnus spaethii": "Purpurerle",
  "Betula pendula": "Sandbirke", "Betula platyphylla": "Japanische Weißbirke", "Betula pubescens": "Moorbirke",
  "Carpinus betulus": "Hainbuche", "Castanea sativa": "Esskastanie", "Catalpa bignonioides": "Trompetenbaum",
  "Celtis occidentalis": "Amerikanischer Zürgelbaum", "Cercidiphyllum japonicum": "Katsurabaum", "Cornus controversa": "Pagoden-Hartriegel",
  "Corylus colurna": "Baumhasel", "Crataegus laevigata": "Zweigriffliger Weißdorn", "Crataegus monogyna": "Eingriffliger Weißdorn",
  "Davidia involucrata": "Taschentuchbaum", "Fagus sylvatica": "Rotbuche",
  "Fraxinus excelsior": "Gewöhnliche Esche", "Fraxinus ornus": "Blumenesche", "Ginkgo biloba": "Ginkgo", "Gleditsia triacanthos": "Amerikanische Gleditschie",
  "Gymnocladus dioica": "Geweihbaum", "Ilex aquifolium": "Stechpalme", "Juglans regia": "Walnuss",
  "Koelreuteria integrifolia": "Chinesischer Blasenbaum", "Koelreuteria paniculata": "Blasenesche",
  "Larix decidua": "Europäische Lärche", "Liquidambar styraciflua": "Amberbaum", "Liriodendron tulipifera": "Tulpenbaum",
  "Malus domestica": "Kulturapfel", "Malus floribunda": "Vielblütiger Apfel", "Mespilus germanica": "Mispel",
  "Metasequoia glyptostroboides": "Urweltmammutbaum", "Morus alba": "Weißer Maulbeerbaum", "Parrotia persica": "Eisenholzbaum",
  "Paulownia tomentosa": "Blauglockenbaum", "Pinus nigra": "Schwarzkiefer", "Pinus sylvestris": "Waldkiefer", "Platanus hispanica": "Ahornblättrige Platane",
  "Populus berolinensis": "Berliner Lorbeerpappel", "Populus canadensis": "Kanadische Pappel", "Populus canescens": "Graupappel",
  "Populus nigra": "Schwarzpappel", "Populus simonii": "Birkenpappel",
  "Prunus avium": "Vogelkirsche", "Prunus padus": "Gewöhnliche Traubenkirsche", "Prunus serotina": "Spätblühende Traubenkirsche", "Prunus serrulata": "Japanische Blütenkirsche",
  "Prunus spinosa": "Schlehe", "Pterocarya fraxinifolia": "Kaukasische Flügelnuss", "Pyrus communis": "Kulturbirne", "Pyrus pyraster": "Wildbirne",
  "Quercus cerris": "Zerreiche", "Quercus libani": "Libanoneiche", "Quercus palustris": "Sumpfeiche", "Quercus petraea": "Traubeneiche",
  "Quercus robur": "Stieleiche", "Quercus rubra": "Roteiche", "Quercus turneri": "Wintergrüne Eiche", "Robinia pseudoacacia": "Robinie",
  "Salix alba": "Silberweide", "Sequoiadendron giganteum": "Riesenmammutbaum", "Sorbus aucuparia": "Eberesche", "Sorbus intermedia": "Schwedische Mehlbeere",
  "Styphnolobium japonicum": "Japanischer Schnurbaum", "Taxodium distichum": "Sumpfzypresse", "Taxus baccata": "Europäische Eibe", "Tetradium daniellii": "Bienenbaum",
  "Thuja occidentalis": "Abendländischer Lebensbaum", "Tilia cordata": "Winterlinde", "Tilia intermedia": "Holländische Linde",
  "Tilia platyphyllos": "Sommerlinde", "Tilia tomentosa": "Silberlinde", "Tsuga canadensis": "Kanadische Hemlocktanne",
  "Ulmus glabra": "Bergulme", "Ulmus laevis": "Flatterulme", "Ulmus minor": "Feldulme",
};

/** The name in the chosen language. Falls back to the botanical one. */
export const treeName = (botanical: string) => (language() === "de" ? DEUTSCH : ENGLISH)[botanical] ?? botanical;
/** For the middle of a sentence, where only German keeps the capital. */
export const treeNameInText = (botanical: string) => language() === "de" ? treeName(botanical) : treeName(botanical).toLowerCase();
/** All common names, so that a search finds each. */
export const treeNames = (botanical: string) => [ENGLISH[botanical], DEUTSCH[botanical]];
