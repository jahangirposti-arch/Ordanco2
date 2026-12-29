import { useEffect, useState } from 'react';
import { isLoaded, loadAsync } from 'expo-font';

/** The files of the faces of artistFaces.js, by the name of the family each one is loaded with. */
const files = {
  ArtistAbrilFatface: require('../../assets/fonts/artists/AbrilFatface.ttf'),
  ArtistAlfaSlabOne: require('../../assets/fonts/artists/AlfaSlabOne.ttf'),
  ArtistAsset: require('../../assets/fonts/artists/Asset.ttf'),
  ArtistAstlochBold: require('../../assets/fonts/artists/AstlochBold.ttf'),
  ArtistAudiowide: require('../../assets/fonts/artists/Audiowide.ttf'),
  ArtistBallet: require('../../assets/fonts/artists/Ballet.ttf'),
  ArtistBangers: require('../../assets/fonts/artists/Bangers.ttf'),
  ArtistBarrio: require('../../assets/fonts/artists/Barrio.ttf'),
  ArtistBebasNeue: require('../../assets/fonts/artists/BebasNeue.ttf'),
  ArtistBeon: require('../../assets/fonts/artists/Beon.ttf'),
  ArtistBlackOpsOne: require('../../assets/fonts/artists/BlackOpsOne.ttf'),
  ArtistBlackoutSunrise: require('../../assets/fonts/artists/BlackoutSunrise.ttf'),
  ArtistBlackoutTwoAM: require('../../assets/fonts/artists/BlackoutTwoAM.ttf'),
  ArtistBlaka: require('../../assets/fonts/artists/Blaka.ttf'),
  ArtistBluuNextBoldItalic: require('../../assets/fonts/artists/BluuNextBoldItalic.ttf'),
  ArtistBungee: require('../../assets/fonts/artists/Bungee.ttf'),
  ArtistBungeeInline: require('../../assets/fonts/artists/BungeeInline.ttf'),
  ArtistBungeeShade: require('../../assets/fonts/artists/BungeeShade.ttf'),
  ArtistButcherman: require('../../assets/fonts/artists/Butcherman.ttf'),
  ArtistChango: require('../../assets/fonts/artists/Chango.ttf'),
  ArtistCherryBombOne: require('../../assets/fonts/artists/CherryBombOne.ttf'),
  ArtistChokokutai: require('../../assets/fonts/artists/Chokokutai.ttf'),
  ArtistCinzelDecorative: require('../../assets/fonts/artists/CinzelDecorative.ttf'),
  ArtistCirrusCumulus: require('../../assets/fonts/artists/CirrusCumulus.ttf'),
  ArtistCodystar: require('../../assets/fonts/artists/Codystar.ttf'),
  ArtistCommunePochoir: require('../../assets/fonts/artists/CommunePochoir.ttf'),
  ArtistDanfo: require('../../assets/fonts/artists/Danfo.ttf'),
  ArtistEater: require('../../assets/fonts/artists/Eater.ttf'),
  ArtistEwert: require('../../assets/fonts/artists/Ewert.ttf'),
  ArtistFascinateInline: require('../../assets/fonts/artists/FascinateInline.ttf'),
  ArtistFasterOne: require('../../assets/fonts/artists/FasterOne.ttf'),
  ArtistFruktur: require('../../assets/fonts/artists/Fruktur.ttf'),
  ArtistFugazOne: require('../../assets/fonts/artists/FugazOne.ttf'),
  ArtistGajrajOne: require('../../assets/fonts/artists/GajrajOne.ttf'),
  ArtistGravitasOne: require('../../assets/fonts/artists/GravitasOne.ttf'),
  ArtistHanalei: require('../../assets/fonts/artists/Hanalei.ttf'),
  ArtistItaliana: require('../../assets/fonts/artists/Italiana.ttf'),
  ArtistJacquard24: require('../../assets/fonts/artists/Jacquard24.ttf'),
  ArtistJacquardaBastarda9: require('../../assets/fonts/artists/JacquardaBastarda9.ttf'),
  ArtistKablammo: require('../../assets/fonts/artists/Kablammo.ttf'),
  ArtistKnewave: require('../../assets/fonts/artists/Knewave.ttf'),
  ArtistKumarOneOutline: require('../../assets/fonts/artists/KumarOneOutline.ttf'),
  ArtistLimelight: require('../../assets/fonts/artists/Limelight.ttf'),
  ArtistLondrinaSolid: require('../../assets/fonts/artists/LondrinaSolid.ttf'),
  ArtistMattoneBlack: require('../../assets/fonts/artists/MattoneBlack.ttf'),
  ArtistMaziusExtraItalic: require('../../assets/fonts/artists/MaziusExtraItalic.ttf'),
  ArtistMegrim: require('../../assets/fonts/artists/Megrim.ttf'),
  ArtistMetalMania: require('../../assets/fonts/artists/MetalMania.ttf'),
  ArtistMichroma: require('../../assets/fonts/artists/Michroma.ttf'),
  ArtistMiltonianTattoo: require('../../assets/fonts/artists/MiltonianTattoo.ttf'),
  ArtistModak: require('../../assets/fonts/artists/Modak.ttf'),
  ArtistMoiraiOne: require('../../assets/fonts/artists/MoiraiOne.ttf'),
  ArtistMonofett: require('../../assets/fonts/artists/Monofett.ttf'),
  ArtistMonoton: require('../../assets/fonts/artists/Monoton.ttf'),
  ArtistNewRocker: require('../../assets/fonts/artists/NewRocker.ttf'),
  ArtistNosifer: require('../../assets/fonts/artists/Nosifer.ttf'),
  ArtistNotable: require('../../assets/fonts/artists/Notable.ttf'),
  ArtistOi: require('../../assets/fonts/artists/Oi.ttf'),
  ArtistPermanentMarker: require('../../assets/fonts/artists/PermanentMarker.ttf'),
  ArtistPlaster: require('../../assets/fonts/artists/Plaster.ttf'),
  ArtistPoiretOne: require('../../assets/fonts/artists/PoiretOne.ttf'),
  ArtistPressStart2P: require('../../assets/fonts/artists/PressStart2P.ttf'),
  ArtistRampartOne: require('../../assets/fonts/artists/RampartOne.ttf'),
  ArtistRibesBlack: require('../../assets/fonts/artists/RibesBlack.ttf'),
  ArtistRighteous: require('../../assets/fonts/artists/Righteous.ttf'),
  ArtistRock3D: require('../../assets/fonts/artists/Rock3D.ttf'),
  ArtistRockSalt: require('../../assets/fonts/artists/RockSalt.ttf'),
  ArtistRubikBeastly: require('../../assets/fonts/artists/RubikBeastly.ttf'),
  ArtistRubikBurned: require('../../assets/fonts/artists/RubikBurned.ttf'),
  ArtistRubikGemstones: require('../../assets/fonts/artists/RubikGemstones.ttf'),
  ArtistRubikGlitch: require('../../assets/fonts/artists/RubikGlitch.ttf'),
  ArtistRubikIso: require('../../assets/fonts/artists/RubikIso.ttf'),
  ArtistRubikMonoOne: require('../../assets/fonts/artists/RubikMonoOne.ttf'),
  ArtistRubikVinyl: require('../../assets/fonts/artists/RubikVinyl.ttf'),
  ArtistRubikWetPaint: require('../../assets/fonts/artists/RubikWetPaint.ttf'),
  ArtistRunicInline: require('../../assets/fonts/artists/RunicInline.ttf'),
  ArtistRye: require('../../assets/fonts/artists/Rye.ttf'),
  ArtistSancreek: require('../../assets/fonts/artists/Sancreek.ttf'),
  ArtistSedgwickAveDisplay: require('../../assets/fonts/artists/SedgwickAveDisplay.ttf'),
  ArtistShrikhand: require('../../assets/fonts/artists/Shrikhand.ttf'),
  ArtistSinistreBold: require('../../assets/fonts/artists/SinistreBold.ttf'),
  ArtistSixCaps: require('../../assets/fonts/artists/SixCaps.ttf'),
  ArtistSixtyfour: require('../../assets/fonts/artists/Sixtyfour.ttf'),
  ArtistSomeTimeLater: require('../../assets/fonts/artists/SomeTimeLater.ttf'),
  ArtistSpecialElite: require('../../assets/fonts/artists/SpecialElite.ttf'),
  ArtistStalinistOne: require('../../assets/fonts/artists/StalinistOne.ttf'),
  ArtistSyncopate: require('../../assets/fonts/artists/Syncopate.ttf'),
  ArtistTourney: require('../../assets/fonts/artists/Tourney.ttf'),
  ArtistTrickster: require('../../assets/fonts/artists/Trickster.ttf'),
  ArtistUnifrakturCook: require('../../assets/fonts/artists/UnifrakturCook.ttf'),
  ArtistYellowtail: require('../../assets/fonts/artists/Yellowtail.ttf'),
  ArtistYesevaOne: require('../../assets/fonts/artists/YesevaOne.ttf'),
  ArtistZenTokyoZoo: require('../../assets/fonts/artists/ZenTokyoZoo.ttf'),
};

/**
 * Has one of those faces ready to be drawn with: 'ready', 'waiting' or, when it could not be, 'failed'. Each one is only loaded with the
 * first artist who has it, in a few milliseconds, so that they cost nothing when the app opens.
 * @param {string | undefined} family
 */
export function useArtistFont(family) {
  const [seen, setSeen] = useState({ family: '', state: '' });
  const there = !family || isLoaded(family);
  useEffect(() => {
    if (there) return undefined;
    let wanted = true;
    loadAsync({ [family]: files[family] }).then(() => { if (wanted) setSeen({ family, state: 'ready' }); }, () => { if (wanted) setSeen({ family, state: 'failed' }); });
    return () => { wanted = false; };
  }, [family, there]);
  return there ? 'ready' : seen.family === family ? seen.state : 'waiting';
}
