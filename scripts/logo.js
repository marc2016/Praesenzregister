// Schreibt das Logo aus shared/logo.js nach web/public/logo.svg und docs/logo.svg (npm run logo, danach npm run build)
import { writeFileSync } from 'node:fs';
import { logoSvg } from '../shared/logo.js';

for (const ziel of ['web/public/logo.svg', 'docs/logo.svg']) {
  writeFileSync(ziel, logoSvg());
  console.log(ziel);
}
