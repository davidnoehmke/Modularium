import { copyFileSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicFiles } from './public-files.mjs';
import './check-security-headers.mjs';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const output = join(root, 'public-build');
// Only enable a verified live link in a deliberately configured production build.
// A missing link, previews and local builds keep the inquiry-only page intact.
const rawPilotLink = process.env.MODULARIUM_ROOM_STUDIO_CHECKOUT_URL;
let pilotLink;
if (process.env.VERCEL_ENV === 'production' && rawPilotLink) {
  const url = new URL(rawPilotLink);
  if (url.protocol !== 'https:' || url.host !== 'buy.stripe.com' || url.username || url.password || url.search || url.hash || !/^\/[A-Za-z0-9]+$/.test(url.pathname)) {
    throw new Error('Invalid production Room Studio Stripe payment link.');
  }
  pilotLink = url.href;
}


for (const file of publicFiles) {
  const segments = file.split('/');
  if (segments.some((part) => !/^[a-z0-9][a-z0-9.-]*$/.test(part))) {
    throw new Error('Invalid public path: ' + file);
  }
  const source = join(root, file);
  if (realpathSync(source) !== source || !statSync(source).isFile()) {
    throw new Error('Expected a regular, non-symlink public file: ' + file);
  }
}
rmSync(output, { recursive: true, force: true });
for (const file of publicFiles) {
  const target = join(output, file);
  mkdirSync(dirname(target), { recursive: true });
  if (file === 'solutions/white-label/index.html' && pilotLink) {
    const source = readFileSync(join(root, file), 'utf8');
    const marker = '<!-- room-studio-stripe-checkout -->';
    if (source.split(marker).length !== 2) throw new Error('Room Studio checkout marker missing or duplicated.');
    const callToAction = `<div class="actions"><a class="btn" href="${pilotLink}" rel="noopener noreferrer" id="room-studio-stripe">Weiter zur Zahlung bei Stripe <span aria-hidden="true">↗</span></a></div><p class="note">Für Unternehmer. Bei 19 % deutscher USt.: 355,81 € insgesamt. Die Steuer wird bei Stripe anhand der Rechnungsdaten berechnet. Zahlung über Leaferservice Shop (David Nöhmke); der Pilotstart wird persönlich abgestimmt. Bitte prüfen Sie vor dem Kauf unsere <a href="/agb/">AGB</a> und <a href="/datenschutz/">Datenschutzhinweise</a>.</p>`;
    writeFileSync(target, source.replace(marker, callToAction));
  } else {
    copyFileSync(join(root, file), target);
  }
}
console.log('Built ' + publicFiles.length + ' allowlisted public files.');
