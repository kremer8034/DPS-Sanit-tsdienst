// Gibt alle Sätze des Drehbuchs in Aussprache-Schreibweise als JSON aus.
import { SZENEN, AUSSPRACHE } from './drehbuch.mjs';

console.log(JSON.stringify(SZENEN.flatMap((z) => z.saetze.map((x) => AUSSPRACHE.reduce((t, [von, zu]) => t.replace(von, zu), x.s)))));
