import { Drawer } from '@/components/backfocus/fields'
import { SOFT_ARCSEC } from '@/lib/suggest/photo'
import { MIN_GROUP } from '@/lib/photo-check/night'

const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>

export function MethodDrawer() {
  return (
    <Drawer title="Sources and method" hint="How each check works, and what it cannot know">
      <div className="pc-method">
        <div>
          <h3>Stars</h3>
          <ul>
            <li>Width (FWHM) is how wide a star is at half its brightness. HFR is the radius that holds half its light. The numbers shown are the middle values of all clean stars.</li>
            <li>Roundness is the short side as a share of the long side. Below 80% stars look long to the eye.</li>
            <li>On color cameras only the green pixels are measured, because the other colors focus at slightly different places.</li>
            <li>Other programs use their own formulas, so their numbers can differ. Stars with a wide glow around them can read up to about 15% wider here. Compare photos within one program.</li>
          </ul>
          <h3>Tilt or spacing</h3>
          <p>The photo is split into nine. One side softer than the other points to tilt, all corners softer than the middle to spacing. One photo cannot prove which part is to blame, so turn the camera by 90° and compare. Softness that stays on the same side of the picture belongs to the camera.</p>
          <h3>A whole night</h3>
          <p>Each photo is compared with others of the same target, filter and exposure, once there are {MIN_GROUP}. What counts as normal comes from the better part of your own night, so there is no fixed limit to pass.</p>
        </div>
        <div>
          <h3>Focus mask</h3>
          <p>The tool finds the three spikes and measures how far the middle one passes from where the others cross. Focuser travel follows from pixel size and focal ratio, for a mask of the usual pattern. It is a guide to within about 15%, and too low when you are very far off.</p>
          <h3>Mirror alignment</h3>
          <p>One circle is fitted to the ring and one to its dark middle. The distance between their centers is given as a share of the ring’s radius. Moving air shifts it by a few percent, so anything below 4% counts as lined up. That limit is our own choice.</p>
          <h3>Camera and sky</h3>
          <dl className="bf-math-dl">
            <dt>Electrons per count</dt><dd className="bf-eq">(bright − dark) ÷ (noise² bright − noise² dark)</dd>
            <dt>Sky brightness</dt><dd className="bf-eq">sky electrons ÷ time ÷ opening ÷ sky area</dd>
          </dl>
          <p>Noise comes from the difference of two alike photos, so uneven light and fixed patterns cancel out. Sky brightness assumes how much light a typical telescope and camera lose, and the light of an ordinary filter. It can be off by half a magnitude.</p>
          <h3>What to keep in mind</h3>
          <ul>
            <li>The focus mask and mirror checks were tested on computed stars with known answers. Real ones can be messier.</li>
            <li>Stars wider than {SOFT_ARCSEC} arcseconds count as soft here. Steady air at a usual site gives 2 to 4.</li>
            <li>Processed pictures and JPGs give rough numbers only.</li>
          </ul>
        </div>
        <div className="pc-sources">
          <h3>Sources</h3>
          <ul>
            <li><Out href="https://fits.gsfc.nasa.gov/fits_standard.html">FITS Standard 4.0</Out><span>The file format, and how a position on the sky is written in it.</span></li>
            <li><Out href="https://ui.adsabs.harvard.edu/abs/1996A%26AS..117..393B">Bertin and Arnouts, SExtractor (1996)</Out><span>Finding stars above an uneven background, and half-flux size.</span></li>
            <li><Out href="https://www.astropy.org/ccd-reduction-and-photometry-guide/">Astropy, CCD data reduction guide</Out><span>Gain and read noise from pairs of photos. Our camera test gives the same gain for its example camera.</span></li>
            <li><Out href="https://doi.org/10.5281/zenodo.23896484">OriginStack, raw photos of Messier 37</Out><span>The example photo and example night, CC BY 4.0. The photo is saved here with fewer brightness steps.</span></li>
            <li><Out href="https://github.com/ElementAstro/fitsjs-ng">fitsjs-ng</Out><span>Reads FITS and XISF files. MIT license.</span></li>
            <li><Out href="https://github.com/image-js/fast-png">fast-png</Out><span>Reads 16-bit PNG files. MIT license.</span></li>
          </ul>
        </div>
      </div>
    </Drawer>
  )
}
