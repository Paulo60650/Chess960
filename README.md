# Cavalier 960

[Ouvrir la PWA](https://paulo60650.github.io/Chess960/)

Choisissez un départ de 0 à 959 ou lancez le dé. Pour roquer, touchez le roi puis la tour. Analyse locale avec Stockfish 17.1 Lite, export PGN et cadences personnalisées. Attendez la mention « Disponible hors connexion » puis utilisez Installer.

## Développement

Avec Node 24, exécutez `npm install`, `npm test` puis `npm run build`. Pour les icônes de la PWA, installez Pillow et CairoSVG et lancez `python3 icons.py`. Servez le dossier dist en HTTPS ou sur localhost.

## Multijoueur

GitHub Pages héberge le jeu local. Pour les comptes et les défis, lancez `npm start` après compilation puis ouvrez http://127.0.0.1:3000/ dans deux profils séparés. Pour un groupe privé distant, hébergez cette instance Node derrière un proxy HTTPS conservant Host, avec SECURE=1 et stockage persistant. Ne servez jamais le dossier contenant joueurs.sqlite. Parties amicales uniquement. Certaines positions mortes complexes ne sont pas reconnues.

## Licence

GPL v3. [Texte](https://www.gnu.org/licenses/gpl-3.0.html). [chessops](https://github.com/niklasf/chessops), pièces Cburnett via [Chessground](https://github.com/lichess-org/chessground), [Stockfish.js, sources de la version utilisée](https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f), Stockfish et contributeurs, réseau Linmiao Xu. Le script de compilation embarque le WebAssembly dans le worker pour le jeu hors ligne.
