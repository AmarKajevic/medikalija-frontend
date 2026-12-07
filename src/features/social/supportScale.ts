// Skala za procenu intenziteta podrške (obrazac 11) — kao u metodologiji i na serveru
// (medikalija-api/services/social/supportScale.ts; menja se na oba mesta).
// Ocena: 1 = najmanje samostalan (ne može sam), 4 = potpuno samostalan. Uz svaku ocenu stoji opis
// iz skale, da socijalni radnik vidi šta koji broj znači za tu stavku.
// Stepen oblasti se čita iz zbira (tabela 8.7); dominantni stepen = najniži stepen među oblastima.

export interface ScaleScore {
  now: number | null;
  expected: number | null;
}

export interface ScaleItem {
  key: string;
  label: string;
  /** Opisi ocena 1, 2, 3 i 4 */
  levels: [string, string, string, string];
}

export interface ScaleGroup {
  key: string;
  label: string;
  short: string;
  /** Gornje granice zbira za I, II, III i IV stepen */
  bands: [number, number, number, number];
  items: ScaleItem[];
}

const item = (key: string, label: string, ...levels: ScaleItem["levels"]): ScaleItem => ({ key, label, levels });

export const SCALE_GROUPS: ScaleGroup[] = [
  {
    key: "daily",
    label: "Svakodnevne životne aktivnosti",
    short: "ADL",
    bands: [9, 15, 20, 24],
    items: [
      item(
        "toilet",
        "Upotreba toaleta",
        "Ne može samostalno da koristi toalet.",
        "Potrebna pomoć drugog lica u korišćenju toaleta i održavanju higijene genitalne regije i toaleta.",
        "Samostalno koristi toalet, potrebno je povremeno podsećanje na održavanje higijene genitalne regije i toaleta.",
        "Samostalno koristi toalet, održava higijenu genitalne regije i toaleta."
      ),
      item(
        "hygiene",
        "Održavanje lične higijene",
        "Samostalno ne održava higijenu ruku/lica/zuba/tela.",
        "Potrebna je pomoć u održavanju higijene ili razvijanju neophodnih veština.",
        "Sposoban je da samostalno održava ličnu higijenu. Nema usvojene higijenske navike.",
        "Ima usvojene higijenske navike."
      ),
      item(
        "dressing",
        "Oblačenje i svlačenje odeće",
        "Samostalno se ne oblači, niti svlači.",
        "Samostalno ili uz pomoć drugog može da obuče i svuče jednostavnije delove garderobe.",
        "Samostalno oblači i svlači sve delove garderobe. Povremeno ne usklađuje garderobu sa vremenskim prilikama ili ne vodi računa o higijeni.",
        "Samostalno oblači i svlači sve delove garderobe. Vodi računa o urednosti i prikladnosti odeće."
      ),
      item(
        "footwear",
        "Obuvanje i izuvanje obuće",
        "Samostalno ne obuva, niti izuva obuću.",
        "Samostalno obuva i izuva jednostavniju obuću.",
        "Samostalno obuva i izuva sve vrste obuće. Povremeno je ne usklađuje sa vremenskim prilikama i ne održava potrebnu higijenu obuće.",
        "Samostalno obuva i izuva sve vrste obuće. Vodi računa o urednosti i prikladnosti obuće."
      ),
      item(
        "meals",
        "Uzimanje obroka",
        "Samostalno se ne hrani.",
        "Može da se hrani uz pomoć drugog lica ili uz pomagala koja mu obezbeđuju samostalnu ishranu.",
        "Samostalno se hrani. Nema usvojene navike vezane za redovnost i pravilnu ishranu, ponašanje za stolom, korišćenje pribora.",
        "Redovno i pravilno se hrani, adekvatno se ponaša za stolom i koristi pribor za jelo."
      ),
      item(
        "medication",
        "Uzimanje propisane terapije",
        "Usled intelektualnih ili fizičkih ograničenja samostalno ne uzima prepisanu terapiju.",
        "Uz pripremu i nadzor druge osobe samostalno uzima lekove.",
        "Samostalno uzima prepisanu terapiju uz podsećanje drugog lica.",
        "Samostalno uzima prepisanu terapiju."
      ),
    ],
  },
  {
    key: "instrumental",
    label: "Instrumentalne životne veštine",
    short: "IADL",
    bands: [15, 22, 30, 36],
    items: [
      item(
        "transport",
        "Korišćenje javnog prevoza",
        "Nije u stanju da putuje.",
        "Koristi javni prevoz uz pratnju druge osobe ili uz prilagođena prevozna sredstva.",
        "Samostalno koristi javni prevoz, ali ima problema u snalaženju ili ne poštuje pravila ponašanja u javnom saobraćaju.",
        "Samostalno koristi javni prevoz / upravlja ličnim prevoznim sredstvom ukoliko ga poseduje."
      ),
      item(
        "services",
        "Korišćenje javnih službi",
        "Nije u mogućnosti da koristi javne usluge.",
        "Potrebna mu je pomoć prilikom korišćenja javnih službi usled intelektualnih ili fizičkih ograničenja.",
        "Svestan je namene javnih službi, ali ih neadekvatno koristi. Nije dovoljno samostalan i samoinicijativan.",
        "Samostalno, adekvatno i samoinicijativno koristi javne službe."
      ),
      item(
        "shopping",
        "Kupovina (namirnice i ostalo)",
        "Ne može da obavlja kupovinu usled intelektualnih ili fizičkih ograničenja.",
        "Potrebna mu je pomoć drugog lica prilikom odlaska u kupovinu usled intelektualnog ili fizičkog ograničenja.",
        "Ima razvijenu svest i odlazi samostalno u kupovinu, ali nenamenski troši novac.",
        "Samostalno vodi računa o svojim potrebama za svim potrebnim dobrima."
      ),
      item(
        "money",
        "Raspolaganje novcem",
        "Nema razvijenu svest o novcu, njegovoj vrednosti i nameni.",
        "Potrebna mu je pomoć u raspolaganju novcem.",
        "Ima razvijenu svest, ali neracionalno raspolaže novcem.",
        "Samostalno i racionalno raspolaže novcem."
      ),
      item(
        "housekeeping",
        "Održavanje higijene ličnog i zajedničkog prostora",
        "Nije u stanju da samostalno održava higijenu ličnog/grupnog prostora.",
        "Uz podršku drugog održava higijenu ličnog/grupnog prostora.",
        "Samostalno održava higijenu ličnog/grupnog prostora, nema usvojene navike i ne pokazuje inicijativu.",
        "Ima usvojene navike o održavanju higijene ličnog/grupnog prostora."
      ),
      item(
        "work",
        "Radno angažovanje / obrazovanje",
        "Nije moguće radno ga angažovati ili nije radno angažovan u skladu sa kapacitetima.",
        "Uz podršku drugog lica može da obavlja određene radne zadatke.",
        "Samostalno obavlja radne zadatke na kojima je angažovan, ali nisu sve veštine razvijene i nije u potpunosti uspostavljena odgovornost.",
        "Samostalno obavlja radne zadatke na kojima je angažovan; razvijene su potrebne veštine i uspostavljena odgovornost."
      ),
      item(
        "cooking",
        "Pripremanje hrane i napitaka",
        "Samostalno ne priprema hranu, ni napitke.",
        "Uz podršku druge osobe sprema napitke ili jednostavnije obroke.",
        "Sposoban da samostalno sprema jednostavnije obroke, ali nema razvijene veštine pripreme složenijih obroka.",
        "Samostalno priprema više različitih obroka."
      ),
      item(
        "phone",
        "Korišćenje telefona",
        "Potpuna nemogućnost upotrebe telefona.",
        "Potrebna mu je pomoć prilikom upotrebe telefonskog aparata.",
        "Svestan je namene, samostalno upotrebljava aparat, ali ga ne koristi u skladu sa potrebama.",
        "Koristi telefon potpuno samostalno."
      ),
      item(
        "orientationSpace",
        "Orijentacija u prostoru",
        "Nema orijentaciju u prostoru. Ne snalazi se ni u poznatom okruženju.",
        "Orijentiše se u poznatom prostoru (npr. ustanova, kuća, dvorište, komšiluk).",
        "Teškoće u snalaženju u nepoznatom prostoru usled nedovoljno razvijenih znanja i veština korišćenja resursa zajednice.",
        "Snalazi se u poznatom i nepoznatom okruženju."
      ),
    ],
  },
  {
    key: "social",
    label: "Funkcionisanje u socijalnom okruženju",
    short: "SOC",
    bands: [15, 22, 30, 36],
    items: [
      item(
        "rules",
        "Odnos prema pravilima",
        "Ne razume pravila ili usled fizičkih teškoća ne može da ih primeni.",
        "Potrebna mu je pomoć drugog lica u razumevanju i poštovanju pravila.",
        "Razume pravila, ima negativistički odnos prema njima, nije uspostavio naviku da ih poštuje.",
        "Ima pozitivan odnos prema pravilima i poštuje ih."
      ),
      item(
        "peers",
        "Odnos prema vršnjacima",
        "Ne uspostavlja odnose sa vršnjacima.",
        "Uz inicijativu drugog lica stupa u komunikaciju sa vršnjacima. Odnosi su situacioni i površni.",
        "Stupa u odnose sa vršnjacima, ali ne uspostavlja dugotrajnije prijateljske odnose.",
        "Samoinicijativno stupa u adekvatne kontakte sa vršnjacima. Sklapa prijateljstva i održava ih."
      ),
      item(
        "others",
        "Odnos prema drugim osobama",
        "Ne razlikuje osobe koje svakodnevno viđa.",
        "Prepoznaje osobe sa kojima svakodnevno provodi vreme, ali ne i one koje viđa ređe.",
        "Ima adekvatan odnos sa poznatima, dok sa nepoznatima neselektivno ostvaruje ili ne ostvaruje kontakt.",
        "Ima adekvatan kontakt sa poznatim i nepoznatim osobama."
      ),
      item(
        "family",
        "Održavanje porodičnih odnosa",
        "Veoma ograničena svest o značaju porodičnih odnosa; nije u mogućnosti ili ne želi da ih uspostavlja.",
        "Delimično je svestan ili je svestan, ali ne želi da uspostavlja intenzivnije porodične odnose.",
        "Svestan je značaja i želi da uspostavlja porodične odnose. Potrebna mu je podrška u uspostavljanju adekvatnijih odnosa.",
        "Svestan je značaja porodičnih odnosa, samostalno ih uspostavlja i razvija."
      ),
      item(
        "groups",
        "Grupne aktivnosti — učešće u zajednici",
        "Ne učestvuje u grupnim aktivnostima, odnosno aktivnostima u zajednici.",
        "Učestvuje u organizovanim grupnim aktivnostima isključivo uz podsticaj (pasivni učesnik — posmatrač).",
        "Učestvuje u organizovanim aktivnostima uz podsticaj i aktivan je; retko ih inicira, bojkotuje ih ako nije lično zainteresovan.",
        "Spontano i sa željom aktivno učestvuje u organizovanim aktivnostima. Često inicira grupne aktivnosti."
      ),
      item(
        "danger",
        "Izbegavanje opasnosti",
        "Nije svestan rizičnih situacija po sebe i druge.",
        "Potrebna mu je pomoć u razumevanju posledica rizičnih situacija u koje dovodi sebe ili druge.",
        "Razume rizične situacije, svesno ulazi u njih, dovodeći u opasnost sebe i/ili druge.",
        "Prepoznaje sve situacije koje mogu da ugroze bezbednost i izbegava ih."
      ),
      item(
        "orientationTime",
        "Orijentacija u vremenu",
        "Nema orijentaciju u vremenu.",
        "Svestan je događaja iz sadašnjosti i bliske prošlosti, nema razvijene sposobnosti dugoročnijeg planiranja.",
        "Orijentiše se u vremenu, ima poteškoće u planiranju, usklađivanju vremena, resursa i ciljeva.",
        "Samostalno planira svoje vreme."
      ),
      item(
        "communication",
        "Komunikacija",
        "Ima veoma ograničene mogućnosti komunikacije.",
        "Ispoljava teškoće u komunikaciji i razumevanju, usled čega je potrebna pomoć druge osobe ili pomagala.",
        "Razvijena, ali neadekvatna komunikacija; potrebna veća pažnja sagovornika usled nedovoljno jasnog načina komuniciranja.",
        "Komunikacija u potpunosti razvijena; jasno izražava svoje stavove, želje, misli."
      ),
      item(
        "aggression",
        "Agresivnost",
        "Učestalo agresivno i autoagresivno ponašanje bez vidljivih povoda.",
        "Učestale i neprimerene agresivne fizičke ili verbalne reakcije u odnosu na povode.",
        "Povremene i neprimerene agresivne fizičke ili verbalne reakcije u odnosu na povode.",
        "Primerene reakcije u skladu sa situacijom, težnja ka nenasilnom rešavanju konflikata."
      ),
    ],
  },
  {
    key: "mobility",
    label: "Mobilnost",
    short: "M",
    bands: [3, 5, 7, 8],
    items: [
      item(
        "indoor",
        "Mobilnost unutar ustanove",
        "Kretanje moguće samo u ležećem položaju, odnosno kretanje je u potpunosti onemogućeno.",
        "Kreće se u prilagođenom prostoru ili uz pomoć druge osobe i pomagala.",
        "Samostalno ustaje, kreće se uz nesiguran hod.",
        "Samostalno se kreće unutar ustanove (bez pomagala i bez pomoći druge osobe)."
      ),
      item(
        "outdoor",
        "Mobilnost u spoljnoj sredini",
        "Kretanje moguće samo u ležećem položaju, odnosno kretanje je u potpunosti onemogućeno.",
        "Kreće se uz pomoć druge osobe ili pomagala.",
        "Samostalno hoda, ali ima većih poteškoća kod kretnji koje zahtevaju veći fizički napor.",
        "Samostalno hoda, trči, skače."
      ),
    ],
  },
];

/** Opšte značenje ocena (kao u metodologiji: 1 = najmanje, 4 = najviše samostalnosti) */
export const SCALE_POINTS: Array<{ value: number; label: string }> = [
  { value: 1, label: "ne može samostalno" },
  { value: 2, label: "uz pomoć drugog lica" },
  { value: 3, label: "samostalno uz nadzor / podsećanje" },
  { value: 4, label: "potpuno samostalno" },
];

const ALL_KEYS = SCALE_GROUPS.flatMap((g) => g.items.map((i) => i.key));

/** Zbir oblasti → stepen I–IV po tabeli 8.7 (0 = nije određen) */
export const bandLevel = (bands: readonly number[], sum: number) => {
  const i = bands.findIndex((max) => sum <= max);
  return sum > 0 && i >= 0 ? i + 1 : 0;
};

export function scaleSummary(scale: Record<string, ScaleScore | undefined>) {
  const val = (k: string, col: keyof ScaleScore) => {
    const n = Number(scale[k]?.[col]);
    return n >= 1 && n <= 4 ? n : 0;
  };
  const groups = SCALE_GROUPS.map((g) => {
    const keys = g.items.map((i) => i.key);
    const side = (col: keyof ScaleScore) => {
      const sum = keys.reduce((s, k) => s + val(k, col), 0);
      const rated = keys.filter((k) => val(k, col)).length;
      return { sum, rated, level: rated === keys.length ? bandLevel(g.bands, sum) : 0 };
    };
    const now = side("now");
    const expected = side("expected");
    const both = keys.filter((k) => val(k, "now") && val(k, "expected"));
    return {
      key: g.key,
      label: g.label,
      of: keys.length,
      now: now.sum,
      expected: expected.sum,
      rated: now.rated,
      levelNow: now.level,
      levelExpected: expected.level,
      plus: both.reduce((s, k) => s + Math.max(0, val(k, "expected") - val(k, "now")), 0),
      minus: both.reduce((s, k) => s + Math.max(0, val(k, "now") - val(k, "expected")), 0),
    };
  });
  const dominant = (pick: (g: (typeof groups)[number]) => number) => (groups.every((g) => pick(g) > 0) ? Math.min(...groups.map(pick)) : 0);
  return {
    groups,
    totalNow: groups.reduce((s, g) => s + g.now, 0),
    totalExpected: groups.reduce((s, g) => s + g.expected, 0),
    plus: groups.reduce((s, g) => s + g.plus, 0),
    minus: groups.reduce((s, g) => s + g.minus, 0),
    rated: groups.reduce((s, g) => s + g.rated, 0),
    of: ALL_KEYS.length,
    level: dominant((g) => g.levelNow),
    levelExpected: dominant((g) => g.levelExpected),
  };
}
