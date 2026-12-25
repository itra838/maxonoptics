// One-off generator for data/astronomy/dso-catalog.json (J2000 RA hours, Dec degrees, V mag, size arcmin).
// Coordinates are standard catalog values rounded for planning use (sub-arcminute precision is not needed).
import { writeFileSync } from 'node:fs'
const rows = `
M1|Crab Nebula|snr|5.5756|22.0145|8.4|6|4|Tau
M2||globular|21.5575|-0.8233|6.5|16|16|Aqr
M3||globular|13.7034|28.3773|6.2|18|18|CVn
M4||globular|16.3932|-26.5258|5.6|36|36|Sco
M5||globular|15.3092|2.081|5.6|23|23|Ser
M6|Butterfly Cluster|open-cluster|17.6724|-32.2542|4.2|25|25|Sco
M7|Ptolemy Cluster|open-cluster|17.8975|-34.7928|3.3|80|80|Sco
M8|Lagoon Nebula|emission|18.0603|-24.3867|6|90|40|Sgr
M10||globular|16.9524|-4.1003|6.6|20|20|Oph
M11|Wild Duck Cluster|open-cluster|18.851|-6.2667|6.3|14|14|Sct
M12||globular|16.7872|-1.9486|6.7|16|16|Oph
M13|Hercules Cluster|globular|16.6949|36.4613|5.8|20|20|Her
M15||globular|21.4996|12.167|6.2|18|18|Peg
M16|Eagle Nebula|emission|18.3133|-13.7833|6|35|28|Ser
M17|Omega Nebula|emission|18.3463|-16.1717|6|46|37|Sgr
M20|Trifid Nebula|emission|18.045|-22.9719|6.3|28|28|Sgr
M22||globular|18.6067|-23.9047|5.1|32|32|Sgr
M24|Sagittarius Star Cloud|star-cloud|18.2833|-18.55|4.6|90|90|Sgr
M27|Dumbbell Nebula|planetary|19.9934|22.7212|7.5|8|5.6|Vul
M29||open-cluster|20.3994|38.5077|7.1|7|7|Cyg
M30||globular|21.6729|-23.1797|7.2|12|12|Cap
M31|Andromeda Galaxy|galaxy|0.7123|41.2692|3.4|178|63|And
M32||galaxy|0.7116|40.8653|8.1|8|6|And
M33|Triangulum Galaxy|galaxy|1.5641|30.6602|5.7|73|45|Tri
M35||open-cluster|6.1514|24.3386|5.3|28|28|Gem
M36||open-cluster|5.6049|34.1407|6.3|12|12|Aur
M37||open-cluster|5.8733|32.5533|6.2|24|24|Aur
M38||open-cluster|5.4785|35.8549|7.4|21|21|Aur
M39||open-cluster|21.5301|48.4382|4.6|32|32|Cyg
M41||open-cluster|6.7667|-20.7333|4.5|38|38|CMa
M42|Orion Nebula|emission|5.5881|-5.3911|4|85|60|Ori
M44|Beehive Cluster|open-cluster|8.67|19.6667|3.7|95|95|Cnc
M45|Pleiades|open-cluster|3.7913|24.1053|1.6|110|110|Tau
M46||open-cluster|7.6967|-14.8167|6.1|27|27|Pup
M47||open-cluster|7.61|-14.4833|4.4|30|30|Pup
M48||open-cluster|8.23|-5.75|5.5|54|54|Hya
M49||galaxy|12.4963|8.0004|8.4|10|8|Vir
M50||open-cluster|7.0446|-8.364|5.9|16|16|Mon
M51|Whirlpool Galaxy|galaxy|13.4979|47.1953|8.4|11|7|CVn
M52||open-cluster|23.4134|61.5932|7.3|13|13|Cas
M53||globular|13.2155|18.1681|7.6|13|13|Com
M55||globular|19.6665|-30.9647|6.3|19|19|Sgr
M56||globular|19.2766|30.1835|8.3|9|9|Lyr
M57|Ring Nebula|planetary|18.8931|33.0292|8.8|1.4|1|Lyr
M63|Sunflower Galaxy|galaxy|13.2637|42.0293|8.6|12.6|7.2|CVn
M64|Black Eye Galaxy|galaxy|12.9455|21.6828|8.5|10|5|Com
M65||galaxy|11.3155|13.0922|9.3|10|3|Leo
M66||galaxy|11.3375|12.9915|8.9|9|4|Leo
M67||open-cluster|8.855|11.8|6.1|30|30|Cnc
M71||globular|19.8962|18.7792|8.2|7|7|Sge
M74|Phantom Galaxy|galaxy|1.6116|15.7836|9.4|10|9|Psc
M76|Little Dumbbell|planetary|1.7053|51.5754|10.1|2.7|1.8|Per
M77||galaxy|2.7113|-0.0133|8.9|7|6|Cet
M78||reflection|5.779|0.079|8.3|8|6|Ori
M81|Bode's Galaxy|galaxy|9.9259|69.0653|6.9|27|14|UMa
M82|Cigar Galaxy|galaxy|9.9312|69.6797|8.4|11|4|UMa
M83|Southern Pinwheel|galaxy|13.617|-29.8658|7.5|13|12|Hya
M84||galaxy|12.4177|12.8869|9.1|6.5|5.6|Vir
M86||galaxy|12.4365|12.9461|8.9|8.9|5.8|Vir
M87|Virgo A|galaxy|12.5137|12.3911|8.6|8|6|Vir
M92||globular|17.2852|43.1359|6.4|14|14|Her
M93||open-cluster|7.7415|-23.8531|6.2|22|22|Pup
M94|Croc's Eye Galaxy|galaxy|12.8482|41.1203|8.2|11|9|CVn
M95||galaxy|10.733|11.7037|9.7|7.4|5|Leo
M96||galaxy|10.7797|11.82|9.2|7.6|5.2|Leo
M97|Owl Nebula|planetary|11.2466|55.019|9.9|3.4|3.4|UMa
M99||galaxy|12.3137|14.4164|9.9|5.4|4.7|Com
M100||galaxy|12.3819|15.8222|9.3|7.4|6.3|Com
M101|Pinwheel Galaxy|galaxy|14.0535|54.3488|7.9|29|27|UMa
M103||open-cluster|1.5561|60.658|7.4|6|6|Cas
M104|Sombrero Galaxy|galaxy|12.6664|-11.6231|8|9|4|Vir
M106||galaxy|12.316|47.3037|8.4|19|8|CVn
M108|Surfboard Galaxy|galaxy|11.1918|55.6741|10|8.7|2.2|UMa
M109||galaxy|11.96|53.3745|9.8|7.6|4.7|UMa
M110||galaxy|0.6728|41.6853|8.5|22|11|And
NGC 7000|North America Nebula|emission|20.9767|44.3333|4|120|100|Cyg
IC 5070|Pelican Nebula|emission|20.8433|44.35|8|60|50|Cyg
NGC 6960|Western Veil Nebula|snr|20.76|30.7167|7|70|6|Cyg
NGC 6992|Eastern Veil Nebula|snr|20.94|31.7167|7|60|8|Cyg
NGC 6888|Crescent Nebula|emission|20.2018|38.3549|7.4|18|12|Cyg
IC 1396|Elephant's Trunk Nebula|emission|21.65|57.5|3.5|170|140|Cep
NGC 2237|Rosette Nebula|emission|6.5333|5.0333|9|80|60|Mon
NGC 2264|Cone Nebula & Christmas Tree|emission|6.6833|9.8833|3.9|20|20|Mon
IC 1805|Heart Nebula|emission|2.555|61.45|6.5|150|150|Cas
IC 1848|Soul Nebula|emission|2.855|60.4333|6.5|150|75|Cas
NGC 7635|Bubble Nebula|emission|23.346|61.2124|10|15|8|Cas
NGC 281|Pacman Nebula|emission|0.8817|56.6167|7.4|35|30|Cas
IC 434|Horsehead Nebula|emission|5.6833|-2.4583|7.3|60|10|Ori
NGC 2024|Flame Nebula|emission|5.6952|-1.8563|10|30|30|Ori
IC 405|Flaming Star Nebula|emission|5.2749|34.3562|6|37|19|Aur
NGC 1499|California Nebula|emission|4.0517|36.4167|6|145|40|Per
NGC 3372|Carina Nebula|emission|10.7517|-59.8667|1|120|120|Car
IC 2118|Witch Head Nebula|reflection|5.0667|-7.2333|13|180|60|Eri
NGC 869|Double Cluster|open-cluster|2.35|57.1333|3.7|60|30|Per
NGC 457|Owl Cluster|open-cluster|1.3257|58.2907|6.4|13|13|Cas
NGC 253|Sculptor Galaxy|galaxy|0.7928|-25.2883|7.1|27|7|Scl
NGC 4565|Needle Galaxy|galaxy|12.6058|25.9875|9.6|16|2|Com
NGC 891||galaxy|2.3753|42.3489|9.9|13.5|2.5|And
NGC 2392|Eskimo Nebula|planetary|7.4863|20.9118|9.2|0.8|0.8|Gem
NGC 7293|Helix Nebula|planetary|22.4936|-20.8372|7.6|25|25|Aqr
NGC 7009|Saturn Nebula|planetary|21.0697|-11.3632|8|0.6|0.6|Aqr
NGC 6543|Cat's Eye Nebula|planetary|17.9761|66.6328|8.1|0.4|0.4|Dra
NGC 5139|Omega Centauri|globular|13.4469|-47.4794|3.9|36|36|Cen
NGC 104|47 Tucanae|globular|0.4014|-72.0814|4.1|31|31|Tuc
Albireo|Albireo|double-star|19.512|27.96|3.1|0.6|0.6|Cyg
Mizar|Mizar & Alcor|double-star|13.3988|54.925|2.2|12|12|UMa
`.trim().split('\n')
const deepSky = rows.map((r) => {
  const [id, common, type, ra, dec, mag, maj, min, con] = r.split('|')
  return { id, name: common || id, type, ra: +ra, dec: +dec, mag: +mag, size: [+maj, +min], constellation: con }
})
const solarSystem = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map((b) => ({
  id: b.toLowerCase(), name: b, type: b === 'Moon' ? 'moon' : 'planet', body: b,
}))
writeFileSync('data/astronomy/dso-catalog.json', JSON.stringify({ version: 1, epoch: 'J2000', deepSky, solarSystem }, null, 1) + '\n')
console.log(deepSky.length, 'deep-sky +', solarSystem.length, 'solar system')
