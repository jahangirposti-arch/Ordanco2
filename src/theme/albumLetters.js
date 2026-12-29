import { splitTitle } from '../catalog/cleanTitle.js';
import { hash, keyOf, looksOf } from './artistLetters.js';

/**
 * The lettering of the title of an album, which has to do with what the album is about. The best known ones have it chosen by hand; for the
 * others the title itself says it (blood drips, the night is a neon, the summer is a beach bar), or else what most of its songs are called
 * after, its genre and its years. Among the ones of the same mood, the title decides: always the same for the same album.
 */

/** The letters of each mood, in the cuts that suit it. @type {Record<string, string[]>} */
export const moodLooks = Object.fromEntries(Object.entries({
  horror: 'Nosifer.tint Butcherman.tint Eater.tint RubikWetPaint.tint Eater.ramp MetalMania.tint Butcherman.relief',
  fire: 'RubikBurned.tint RubikBurned.ramp Butcherman.ramp MetalMania.ramp RubikBeastly.ramp Nosifer.ramp',
  gothic: 'UnifrakturCook.relief Jacquard24.ramp AstlochBold.ramp Blaka.relief SinistreBold.relief Fruktur.relief JacquardaBastarda9.plain Trickster.tint',
  metal: 'MetalMania.ramp NewRocker.relief RunicInline.glow Blaka.tint UnifrakturCook.tint RubikBeastly.tint Butcherman.ramp NewRocker.tint',
  rock: 'NewRocker.ramp AlfaSlabOne.relief BebasNeue.echo BlackoutTwoAM.duo Trickster.relief FugazOne.relief RockSalt.ramp MiltonianTattoo.ramp CommunePochoir.relief RunicInline.ramp',
  punk: 'PermanentMarker.drop SpecialElite.drop BlackoutTwoAM.plain RockSalt.tint Rock3D.plain Barrio.drop RubikGlitch.drop',
  neon: 'Monoton.glow Beon.glow KumarOneOutline.glow Tourney.glow MoiraiOne.glow Audiowide.glow CirrusCumulus.glow',
  space: 'Codystar.glow Megrim.glow Michroma.glow Syncopate.glow Audiowide.ramp Megrim.wide Tourney.ramp',
  digital: 'PressStart2P.glow Sixtyfour.glow RubikGlitch.ramp StalinistOne.ramp RubikIso.ramp Sixtyfour.tint Monofett.duo Michroma.echo',
  electronic: 'Audiowide.glow Tourney.glow Syncopate.echo Michroma.ramp StalinistOne.relief Sixtyfour.ramp RubikVinyl.ramp Monoton.ramp',
  groovy: 'Shrikhand.ramp Chango.relief Oi.ramp Righteous.echo GajrajOne.echo ZenTokyoZoo.ramp RibesBlack.ramp MiltonianTattoo.relief Righteous.ramp',
  party: 'Monoton.ramp FascinateInline.ramp BungeeInline.ramp BungeeShade.ramp RubikVinyl.duo ZenTokyoZoo.duo Bangers.ramp RampartOne.ramp',
  deco: 'Limelight.relief PoiretOne.echo GravitasOne.relief AbrilFatface.duo Limelight.duo PoiretOne.wide Italiana.echo',
  fifties: 'Yellowtail.relief Righteous.relief Sancreek.duo Limelight.ramp Yellowtail.tilt AlfaSlabOne.echo FugazOne.tilt',
  western: 'Rye.relief Sancreek.relief Ewert.duo Rye.duo Asset.relief Ewert.plain AlfaSlabOne.upper',
  summer: 'Hanalei.ramp Kablammo.ramp Knewave.ramp Shrikhand.tilt CherryBombOne.ramp Chango.ramp Knewave.tilt Danfo.ramp',
  sea: 'Knewave.ramp CirrusCumulus.ramp RubikWetPaint.ramp Hanalei.plain Kablammo.relief Yellowtail.ramp Shrikhand.ramp',
  love: 'Ballet.ramp Yellowtail.ramp MaziusExtraItalic.ramp CirrusCumulus.ramp AbrilFatface.ramp BluuNextBoldItalic.ramp YesevaOne.ramp',
  sorrow: 'RubikWetPaint.ramp RockSalt.tint SixCaps.echo SpecialElite.duo CirrusCumulus.plain BluuNextBoldItalic.echo Eater.plain',
  sweet: 'CherryBombOne.relief Modak.ramp Chango.lower RubikGemstones.ramp MoiraiOne.ramp CherryBombOne.drop Modak.drop',
  nature: 'MaziusExtraItalic.relief YesevaOne.relief CirrusCumulus.ramp BluuNextBoldItalic.relief Hanalei.duo Trickster.ramp MaziusExtraItalic.duo',
  ice: 'RubikGemstones.glow Codystar.glow PoiretOne.glow Megrim.ramp Italiana.wide Beon.glow',
  gold: 'CinzelDecorative.ramp GravitasOne.ramp Asset.ramp RubikGemstones.duo AbrilFatface.relief CinzelDecorative.relief RibesBlack.duo',
  elegant: 'Italiana.wide CinzelDecorative.tint Ballet.plain YesevaOne.duo PoiretOne.wide BluuNextBoldItalic.relief MaziusExtraItalic.relief',
  holy: 'CinzelDecorative.relief SinistreBold.ramp UnifrakturCook.ramp JacquardaBastarda9.ramp BluuNextBoldItalic.ramp AstlochBold.tint',
  street: 'SedgwickAveDisplay.relief PermanentMarker.tilt Bungee.echo SedgwickAveDisplay.tilt BebasNeue.relief Barrio.duo Jacquard24.relief BlackOpsOne.relief',
  city: 'Bungee.relief BebasNeue.ramp BungeeShade.duo RubikIso.duo SixCaps.wide Beon.glow Plaster.duo',
  war: 'BlackOpsOne.upper StalinistOne.tint CommunePochoir.relief Plaster.relief BlackoutTwoAM.ramp BlackOpsOne.ramp',
  written: 'SpecialElite.drop RockSalt.tilt SpecialElite.duo Yellowtail.ramp CirrusCumulus.plain PermanentMarker.ramp',
  speed: 'FasterOne.ramp FugazOne.tilt Audiowide.ramp FasterOne.duo Yellowtail.tilt Bangers.tilt',
  magic: 'Trickster.ramp Kablammo.duo Chokokutai.ramp SinistreBold.tint Ewert.ramp Blaka.ramp ZenTokyoZoo.glow',
  heavy: 'MattoneBlack.relief Notable.relief RubikMonoOne.echo RampartOne.duo BungeeShade.tint Rock3D.duo MattoneBlack.echo BebasNeue.echo',
  pop: 'MattoneBlack.ramp RibesBlack.relief BungeeInline.echo FugazOne.echo MaziusExtraItalic.ramp RubikVinyl.ramp Righteous.ramp Plaster.ramp Notable.ramp',
  indie: 'Chokokutai.relief Plaster.ramp RibesBlack.ramp Barrio.ramp BluuNextBoldItalic.echo CommunePochoir.ramp SomeTimeLater.ramp ZenTokyoZoo.ramp Megrim.wide',
  flamenco: 'Sancreek.ramp MiltonianTattoo.ramp Trickster.ramp SinistreBold.ramp Limelight.duo Shrikhand.relief MaziusExtraItalic.ramp',
  asia: 'ZenTokyoZoo.duo Chokokutai.ramp RampartOne.ramp Chokokutai.echo CherryBombOne.ramp MoiraiOne.glow',
  africa: 'Danfo.duo Danfo.ramp Barrio.ramp Kablammo.ramp GajrajOne.ramp Oi.tint',
  nineties: 'RockSalt.tilt PermanentMarker.tilt Barrio.drop RubikGlitch.tint BlackoutTwoAM.duo Rock3D.ramp SpecialElite.ramp',
  eighties: 'FasterOne.tint Monoton.duo Knewave.relief Audiowide.echo FugazOne.echo GajrajOne.echo Tourney.duo BungeeInline.relief',
}).map(([mood, list]) => [mood, list.split(' ')]));

/**
 * Words of a title, in Spanish and in English, and what they bring to mind. One that ends in * goes on: «noche*» is «noches» too.
 * @type {Record<string, string>}
 */
export const moodWords = {
  horror: 'sangre blood* bleed* monstr* monster* zombi* zombie* vampir* thriller horror* terror* miedo* fear* scar* pesadill* nightmare* muert* dead death* die* dying kill* morir asesin* murder* cadaver* skull* calaver* huesos bones cementeri* grave* graveyard tumba* tomb* halloween creep* veneno* poison* venom* macabr*',
  fire: 'fuego* fire* llama* flame* burn* quem* arde* ardiente* infiern* hell inferno* lava* volcan* volcano* ceniz* ashes humo smoke explo* hot dragon* incendi*',
  gothic: 'diabl* demon* devil* satan* lucifer brujas brujer* witch* maldi* curse* cursed oscur* dark* darkness sombra* shadow* cuervo* raven* negro negra black bestia* beast* wolf wolves lobo* medieval* reputation gotic* gothic*',
  metal: 'metal* iron hierro steel acero machine* maquin* thunder* trueno* rayo* lightning hammer* martillo* guillotin*',
  punk: 'anarc* anarch* punk* riot* revolu* rebel* rebeld* destro* destruc* rabia rage caos chaos* idiot* basura trash odio hate* mierda fuck* shit* sucio* dirty',
  neon: 'noche* night* midnight medianoche neon* luces light* afterhours nocturn* madrugada* insomn* club* vegas casino*',
  space: 'luna* moon* lunar space* espaci* estrell* star stars starlight stardust starboy starman starry planet* cosmos cosmic* galax* universo* universe* saturn* mars marte venus jupiter orbit* eclipse* astro* apolo apollo cometa* comet* interstellar* interestelar* futur* cielo* sky skies alien* extraterrestre* satel* gravity gravedad nebul* meteor* infinit*',
  digital: 'digital* computer* ordenador* robot* android* cyber* ciber* pixel* game* juego* gamer* arcade internet online virtual* codigo* code* error* glitch* data system* sistema* wifi matrix electr* technolog* tecnolog* 8bit binary video* algoritm* algorithm*',
  groovy: 'groov* funk* psych* psicodel* hippie* boogie* motown soul* vinilo* vinyl*',
  party: 'fiesta* party* disco* dance* dancing bail* rumba* perreo* reggaeton* ritmo* rhythm* celebra* carnaval* carnival* karaoke champagne* tequila saturday* sabado* viernes friday* borrach* drunk* mamb* salsa* verbena*',
  deco: 'jazz* swing* cabaret* teatro* theatre theater opera* showgirl* bolero* tango* hollywood* cine* cinema* gatsby* vaudevil* broadway*',
  fifties: 'rockabilly* jukebox* diner* cadillac* twist* rocknroll',
  western: 'cowboy* vaquer* rodeo* western* oeste west* caball* horse* country* texas* desierto* desert* outlaw* saloon* ranch* rancher* corrid* bandid* forajid* frontera* pistol* revolver* bala* bullet* gun*',
  summer: 'verano* summer* playa* beach* sol soles sun sunny sunshine sunset* sunrise* soleado tropic* palm* caribe* caribbean* coco* mango* isla* island* paradis* parais* paradise* calor* heat* vacacion* holiday* bronce* hawai* miami* ibiza* california* jungl* selva* chiringuito* ananas pina',
  sea: 'mar mares sea seas ocean* ola* wave* agua* water* marine* marino* nadar swim* barco* boat* ship* naufrag* rio* river* pirat* sirena* mermaid* ballena* whale* azul* surf* puerto* rain lluvia*',
  love: 'amor* love* lover* enamor* corazon* heart* beso* besa* kiss* romance* romantic* querer* quier* cari* pasion* passion* desire* deseo* amante* novio* novia* boda* wedding* valentin* honey miel* baby darling abraz* hug* tenderness ternura*',
  sorrow: 'lagrim* tear* llor* cry* cri* sad* trist* dolor* pain* solo* sola* soledad* lonel* alone* roto* rota* broke* broken adios* goodbye* despedid* perdid* lost* olvid* forget* herida* wound* hurt* heartbreak* melancol* nostalg* ausencia* blue blues ghost* fantasma*',
  sweet: 'dulce* sweet* candy* caramel* azucar* sugar* cherry* cereza* chicle* bubble* burbuja* cute* bonit* pink* rosa toy* juguet* nino* nina* kid* child* cumple* birthday* unicorn* teddy* gato* cat* kitten* fresa* strawberry* algodon* smile* sonris* happy feliz* lollipop*',
  nature: 'flor* flower* rose* rosas jardin* garden* bosque* forest* arbol* tree* wood* hoja* leaf leaves primaver* spring* mariposa* butterfl* tierra* earth* raiz* root* camp* montan* mountain* viento* wind* pajar* bird* animal* salvaj* luciern* firefl* otono* autumn* fall semilla* seed* cactus* tulip* girasol* sunflower* folklore evermore folclor*',
  ice: 'hielo* ice* icy frio* cold* invierno* winter* nieve* snow* navid* christmas* xmas* frozen* froze congelad* glaci* polar* artic* arctic* cristal* crystal* diamant* diamond* glass* frost* hiberna*',
  gold: 'oro gold golden dorad* rey reyes king* kingdom* reina* queen* corona* crown* principe* princes* prince imperi* empire* emperador* royal* joya* jewel* tesoro* treasure* rich* rico* rica dinero* money* million* millon* lujo* luxury* trono* throne* fame* fama platin* legend* leyenda* faraon* pharaoh* victor* triumph* triunf* campeon* champion* glori* glory',
  elegant: 'sinfoni* symphon* concert* sonat* nocturne* requiem* vals* waltz* orquest* orchestr* piano* violin* philharmonic* filarmonic* opus* preludio* prelude* quartet* cuartet*',
  holy: 'dios* god* angel* angeles heaven* santo santos santa santas saint* pray* reza* oracion* milagr* miracle* iglesia* church* templ* temple* cruz cross* fe faith* espirit* spirit* alma* bibl* genesis exodus* exodo* apocalip* apocalyps* pecad* sins sinner* gospel* bendi* bless* hallelujah aleluya virgen* profet* prophet* lux',
  street: 'calle* street* barrio* ghetto* hood* gang* trap* rap* hip mixtape* flow* underground* trampa* hustl* thug* gangsta* pandill* bloque* block* favela* hustle*',
  city: 'ciudad* city* cities urban* metro* subway* tokyo* tokio* york* paris* london* londres madrid* barcelona* berlin* brooklyn* hotel* road* avenida* avenue* edifici* building* tower* torre* chicago* detroit* manhattan* compton*',
  war: 'guerra* war wars guerrer* warrior* soldad* soldier* militar* military* arm* army* batall* battle* bomb* tank* tanque* combat* invasion* ejercit* misil* missile* atom* nuclear* trinchera* fight* luch*',
  written: 'carta* letter* diari* diary* poet* poem* poesi* libr* book* cuent* story stories histori* verso* verse* palabra* word* notas notebook* cuadern* memori* memoir* recuerd* remember* paper* papel* foto* photo* polaroid* capitul* chapter* biograf* tinta* ink',
  speed: 'speed* veloci* fast* rapid* coche* car cars racing race* carrera* moto* motor* highway* autopista* autobahn* carretera* drive* driv* rocket* cohete* nitro* turbo* run running corr* viaj* travel* journey* gasolin*',
  magic: 'magi* magic* mago* wizard* circo* circus* sueno* dream* wonder* maravill* fantas* hada* fair* illusion* ilusion* carousel* carrusel* tarot* oraculo* hechizo* karma mister* myster* secret* alic* laberint* labyrinth*',
  asia: 'japan* japon* samurai* ninja* geisha* sakura* china* chinatown* kimono* anime* manga* shogun* seoul* bangkok* osaka*',
  africa: 'africa* african* afro* zulu* sahara* lagos* safari* savan*',
  flamenco: 'flamenc* gitan* gypsy* duende* buleria* rumbero* tablao* tarant* soleares* tangos sevillan* andaluc* jaleo* guitarra*',
};

/** What each genre of Deezer sounds like: the first mood is what it is most. @type {Record<number, string>} */
const genres = {
  2: 'africa', 12: 'magic elegant', 16: 'asia sweet', 36: 'flamenco', 65: 'western flamenco', 67: 'party summer', 71: 'summer party', 75: 'summer groovy', 76: 'summer party', 79: 'summer party', 81: 'groovy magic',
  84: 'western', 85: 'indie punk', 86: 'indie', 95: 'sweet', 98: 'elegant', 106: 'electronic digital', 107: 'space electronic', 113: 'party neon', 116: 'street heavy', 122: 'summer street neon', 129: 'deco', 132: 'pop',
  138: 'flamenco party', 144: 'summer africa', 152: 'rock', 153: 'western deco', 165: 'neon love', 167: 'groovy love', 168: 'party', 169: 'groovy', 173: 'space gold', 174: 'space gold', 186: 'holy', 187: 'holy groovy', 197: 'summer love',
  464: 'metal gothic', 466: 'nature written',
};

// The genres that follow the fashion of their years: the others look the same in all of them.
const fashion = new Set([0, 85, 106, 113, 132, 165, 167, 168, 169]);

/** How much the years say of an album. @param {number} year @param {number} genre */
function weightOfYear(year, genre) {
  if (fashion.has(genre)) return year < 1980 ? 6 : year < 2000 ? 4 : 1;
  return genre === 152 && year < 1980 ? 4 : 1;
}

/** What the years an album is from look like. @param {number} year */
function moodOfYear(year) {
  if (year < 1950) return 'deco';
  if (year < 1964) return 'fifties';
  if (year < 1980) return 'groovy';
  if (year < 1990) return 'eighties';
  if (year < 2000) return 'nineties';
  return year < 2010 ? 'heavy' : 'pop';
}

/** The albums whose lettering is chosen by hand, by what they are about: their title and who they are by. @type {Record<string, string[]>} */
export const knownAlbums = {
  'Nosifer.tint': ['thriller / michael jackson'],
  'Ewert.ramp': ['dangerous / michael jackson', 'astroworld / travis scott', 'sgt pepper s lonely hearts club band / beatles'],
  'PermanentMarker.ramp': ['bad / michael jackson', 'viva la vida or death and all his friends / coldplay'],
  'PermanentMarker.tilt': ['1989 / taylor swift', 'tapestry / carole king'],
  'PermanentMarker.drop': ['american idiot / green day'],
  'Monoton.glow': ['off the wall / michael jackson', 'saturday night fever / bee gees'],
  'Megrim.ramp': ['the dark side of the moon / pink floyd', 'in rainbows / radiohead'],
  'Megrim.glow': ['music of the spheres / coldplay', 'black holes and revelations / muse'],
  'Megrim.wide': ['unknown pleasures / joy division'],
  'RockSalt.tint': ['the wall / pink floyd', 'motomami / rosalia', 'guts / olivia rodrigo'],
  'RockSalt.tilt': ['good kid m a a d city / kendrick lamar'],
  'RubikBurned.ramp': ['wish you were here / pink floyd'],
  'RubikBurned.tint': ['californication / red hot chili peppers', 'highway to hell / ac dc', 'utopia / travis scott'],
  'Bungee.relief': ['abbey road / beatles'],
  'Oi.ramp': ['rubber soul / beatles', 'paranoid / black sabbath'],
  'ZenTokyoZoo.ramp': ['magical mystery tour / beatles', 'currents / tame impala'],
  'Chango.ramp': ['yellow submarine / beatles', 'graduation / kanye west'],
  'RubikWetPaint.ramp': ['nevermind / nirvana'],
  'RubikWetPaint.tint': ['after hours / the weeknd'],
  'Trickster.tint': ['in utero / nirvana'],
  'CinzelDecorative.ramp': ['a night at the opera / queen', 'lux / rosalia'],
  'SinistreBold.ramp': ['el mal querer / rosalia', 'senderos de traicion / heroes del silencio'],
  'Kablammo.ramp': ['un verano sin ti / bad bunny', 'plastic beach / gorillaz'],
  'Hanalei.ramp': ['debi tirar mas fotos / bad bunny', 'legend / bob marley', 'uprising / bob marley'],
  'SedgwickAveDisplay.relief': ['yhlqmdlg / bad bunny', 'demon days / gorillaz', 'barrio fino / daddy yankee'],
  'SedgwickAveDisplay.ramp': ['mylo xyloto / coldplay', 'to pimp a butterfly / kendrick lamar'],
  'BlackOpsOne.relief': ['el ultimo tour del mundo / bad bunny'],
  'Rye.relief': ['nadie sabe lo que va a pasar manana / bad bunny', 'cowboy carter / beyonce', 'rodeo / travis scott'],
  'Audiowide.glow': ['discovery / daft punk', 'starboy / the weeknd'],
  'Yellowtail.ramp': ['random access memories / daft punk', 'lover / taylor swift', 'bachata rosa / juan luis guerra', 'short n sweet / sabrina carpenter', 'dirty dancing /'],
  'Yellowtail.relief': ['grease /', 'buena vista social club / buena vista social club'],
  'Sixtyfour.tint': ['human after all / daft punk'],
  'Sixtyfour.glow': ['homework / daft punk', 'computer world / kraftwerk'],
  'Tourney.glow': ['tron legacy / daft punk'],
  'Syncopate.glow': ['dawn fm / the weeknd', 'am / arctic monkeys', 'blackstar / david bowie'],
  'Eater.plain': ['when we all fall asleep where do we go / billie eilish', 'disintegration / the cure'],
  'CirrusCumulus.plain': ['hit me hard and soft / billie eilish'],
  'UnifrakturCook.relief': ['reputation / taylor swift', 'back in black / ac dc'],
  'BluuNextBoldItalic.relief': ['folklore / taylor swift', 'evermore / taylor swift'],
  'BluuNextBoldItalic.ramp': ['rumours / fleetwood mac'],
  'Righteous.echo': ['midnights / taylor swift', 'future nostalgia / dua lipa', 'tranquility base hotel casino / arctic monkeys'],
  'Righteous.ramp': ['the rise and fall of ziggy stardust and the spiders from mars / david bowie'],
  'SpecialElite.duo': ['the tortured poets department / taylor swift'],
  'SpecialElite.drop': ['born to run / bruce springsteen'],
  'Limelight.ramp': ['the life of a showgirl / taylor swift', 'cosa nuestra / rauw alejandro'],
  'Limelight.duo': ['the eminem show / eminem'],
  'Limelight.relief': ['back to black / amy winehouse'],
  'MetalMania.tint': ['master of puppets / metallica'],
  'NewRocker.ramp': ['ride the lightning / metallica'],
  'Butcherman.ramp': ['the number of the beast / iron maiden'],
  'MiltonianTattoo.ramp': ['appetite for destruction / guns n roses', 'purple rain / prince'],
  'MiltonianTattoo.duo': ['blood sugar sex magik / red hot chili peppers'],
  'RunicInline.ramp': ['led zeppelin iv / led zeppelin', 'exodus / bob marley'],
  'RunicInline.glow': ['gaia / mago de oz', 'gaia ii la voz dormida / mago de oz', 'gaia iii atlantia / mago de oz'],
  'Beon.glow': ['hotel california / eagles'],
  'GravitasOne.ramp': ['abba gold / abba', 'gold greatest hits / abba'],
  'FascinateInline.ramp': ['aladdin sane / david bowie'],
  'Codystar.glow': ['david bowie / david bowie', 'space oddity / david bowie', 'saturno / rauw alejandro'],
  'RubikGlitch.drop': ['ok computer / radiohead'],
  'RubikGlitch.tint': ['hybrid theory / linkin park'],
  'Notable.relief': ['damn / kendrick lamar'],
  'Notable.ramp': ['lemonade / beyonce'],
  'RubikGemstones.ramp': ['las mujeres ya no lloran / shakira', 'la joia / bad gyal'],
  'RubikGemstones.glow': ['the fame / lady gaga', 'chromatica / lady gaga'],
  'CherryBombOne.ramp': ['manana sera bonito / karol g'],
  'Sancreek.ramp': ['el madrileno / c tangana', 'the rise and fall of a midwest princess / chappell roan'],
  'Shrikhand.ramp': ['la leyenda del tiempo / camaron'],
  'AstlochBold.ramp': ['genesis / peso pluma'],
  'Ballet.ramp': ['romance / luis miguel', 'romances / luis miguel', 'segundo romance / luis miguel'],
  'MattoneBlack.lower': ['brat / charli xcx'],
  'Bangers.ramp': ['dookie / green day'],
  'BlackoutTwoAM.duo': ['never mind the bollocks here s the sex pistols / sex pistols', 'never mind the bollocks / sex pistols'],
  'StalinistOne.relief': ['the man machine / kraftwerk'],
  'FasterOne.ramp': ['autobahn / kraftwerk', 'trans europe express / kraftwerk'],
  'AlfaSlabOne.echo': ['born in the u s a / bruce springsteen'],
  'AlfaSlabOne.relief': ['pulp fiction /'],
  'Michroma.glow': ['interstellar / hans zimmer'],
  'Blaka.tint': ['the black parade / my chemical romance'],
  'Barrio.ramp': ['sour / olivia rodrigo'],
  'PoiretOne.wide': ['kind of blue / miles davis', 'blue train / john coltrane'],
};

/** @type {Map<string, { by: string, letters: string }[]>} */
const chosen = new Map();
for (const [letters, albums] of Object.entries(knownAlbums)) for (const album of albums) {
  const [title, by] = album.split('/').map(part => part.trim());
  chosen.set(title, [...chosen.get(title) ?? [], { by, letters }]);
}

/**
 * What a word brings to mind, by one of those lists. A short stem only goes on for a letter or two: «rio» is «rios», and not «riot».
 * @param {Record<string, string>} words @returns {(word: string) => string | undefined}
 */
export function moodFinder(words) {
  /** @type {Map<string, string>} */
  const whole = new Map();
  /** @type {[string, string][]} */
  const stems = [];
  for (const [mood, list] of Object.entries(words)) for (const word of list.split(' ')) {
    if (word.endsWith('*')) stems.push([word.slice(0, -1), mood]);
    else whole.set(word, mood);
  }
  // The longest one says it best: «heartbreak» is not only a heart.
  stems.sort((a, b) => b[0].length - a[0].length);
  return word => whole.get(word) ?? stems.find(([stem]) => word.startsWith(stem) && word.length <= stem.length + (stem.length < 4 ? 1 : stem.length < 5 ? 2 : 6))?.[1];
}

export const moodOfWord = moodFinder(moodWords);

/** The moods of a title, each with how many of its words have it. @param {string} title @param {(word: string) => string | undefined} [find] @returns {Map<string, number>} */
export function moodsOf(title, find = moodOfWord) {
  /** @type {Map<string, number>} */
  const found = new Map();
  for (const word of keyOf(title).split(' ')) {
    const year = /^(?:19|20)\d\d$/.test(word) ? moodOfYear(Number(word)) : undefined;
    const mood = year ?? find(word);
    if (mood) found.set(mood, (found.get(mood) ?? 0) + 1);
  }
  return found;
}

/** The mood most of the songs share, when enough of them do. @param {string[]} songs */
export function moodOfSongs(songs) {
  /** @type {Map<string, number>} */
  const counted = new Map();
  for (const song of songs) for (const mood of moodsOf(splitTitle(song).name).keys()) counted.set(mood, (counted.get(mood) ?? 0) + 1);
  const [first, second] = [...counted].sort((a, b) => b[1] - a[1]);
  return first && first[1] >= Math.max(3, songs.length * .25) && first[1] > (second?.[1] ?? 0) ? first[0] : null;
}

/** The moods of a genre of Deezer, what it is most first. @param {number | null | undefined} genre @returns {string[]} */
export const moodsOfGenre = genre => (genre && genres[genre] ? genres[genre].split(' ') : []);

/** Whether the title is enough to know what the letters of an album are. @param {{ title?: string, artist?: string }} album */
export const saysItself = album => Boolean(byHand(album)) || moodsOf(nameOf(album.title)).size > 0;

/** @param {string | undefined} title */
const nameOf = title => splitTitle(title).name;

/** @param {{ title?: string, artist?: string }} album */
function byHand({ title, artist }) {
  const by = ` ${keyOf(artist ?? '')} `;
  const name = nameOf(title);
  // «GUTS (spilled)» is still GUTS.
  const albums = chosen.get(keyOf(name)) ?? chosen.get(keyOf(name.replace(/\s+[([].*$/, '')));
  return albums?.find(album => !album.by || by.includes(` ${album.by} `))?.letters;
}

/**
 * The face and the cut of the title of an album, or null when none can write it. `genre` is the one Deezer gives it, `year` the one it came out in
 * and `songs` the titles of its songs; whatever is not known does without.
 * @param {{ title?: string, artist?: string, genre?: number | null, year?: number | null, songs?: string[] }} album
 */
export function albumLetters({ title, artist, genre, year, songs = [] }) {
  const name = nameOf(title);
  const known = byHand({ title, artist });
  /** @type {Map<string, number>} */
  const weights = new Map();
  /** @param {string | null | undefined} mood @param {number} weight */
  const add = (mood, weight) => { if (mood) weights.set(mood, (weights.get(mood) ?? 0) + weight); };
  const own = moodsOf(name);
  for (const [mood, times] of own) add(mood, 12 * times);
  add(moodOfSongs(songs), 6);
  const kind = genre && genres[genre] ? genre : 0;
  const [first, ...more] = (genres[kind] ?? 'pop').split(' ');
  add(first, kind ? 4 : 1);
  for (const mood of more) add(mood, 2);
  if (year) add(moodOfYear(year), weightOfYear(year, kind));
  return lettersOfMoods(name, weights, keyOf(artist ?? ''), known);
}

/**
 * The letters that go with some moods, each with its weight: `known` when it can write the name, and then those of the mood there is most of. The
 * name, and who it is `by`, decide among them.
 * @param {string} name @param {Map<string, number>} weights @param {string} [by] @param {string} [known]
 */
export function lettersOfMoods(name, weights, by = '', known = undefined) {
  // Those that suit the other moods too come before the rest.
  const heaviest = Math.max(...weights.values());
  const able = new Set([...weights].filter(([, weight]) => weight >= heaviest * .8).flatMap(([mood]) => moodLooks[mood]));
  const seed = hash(`${keyOf(name) || name} / ${by}`);
  const ranked = [...able].map(look => {
    const face = look.split('.')[0] + '.';
    let weight = 0;
    for (const [mood, value] of weights) if (moodLooks[mood].some(other => other.startsWith(face))) weight += value;
    return { look, order: Math.log((hash(look + seed) + 1) / 4294967297) / weight ** 2 };
  }).sort((a, b) => b.order - a.order).map(({ look }) => look);
  return looksOf(name, (known ? [known, ...ranked] : ranked).map(look => {
    const [face, cut] = look.split('.');
    return { face, cut };
  }));
}
