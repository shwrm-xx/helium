# Architecture

## Flux

```
navigateur (web/)  ──POST /api/compress?level=…  (octets bruts du fichier)──▶  server/api.ts
                   ◀── fichier compressé + en-têtes x-original-size / x-output-size / x-kept-original
server/api.ts ─▶ server/compress/index.ts ─▶ png.ts, image.ts (sharp)  |  pdf.ts (Ghostscript)  |  video.ts (ffmpeg)
```

## Modules

| Dossier | Rôle |
|---|---|
| `shared/levels.ts` | **Contrat** front ↔ serveur : niveaux, libellés, types MIME, noms d'en-têtes, tailles max. |
| `server/compress/` | Moteur sans HTTP (Buffer → Buffer ; fichier → fichier pour les vidéos) : `png.ts`, `image.ts` (JPEG, GIF, WebP), `pdf.ts` (Ghostscript), `video.ts` (ffmpeg), `fonts.ts` (prétraitement pdf-lib). Testé par `tests/`. |
| `server/api.ts` | Seule route HTTP, qui traduit les erreurs du moteur en statuts (400/413/415/500). |
| `server/index.ts` | Serveur `node:http` : Vite en middleware (dev) ou `dist/` statique (`--prod`). |
| `web/` | UI vanilla TS. Tokens de design en variables CSS dans `styles.css`. |

## App macOS (`macos/`)

`Helium.swift` est une coque AppKit : elle choisit un port libre de `127.0.0.1`, lance le serveur
avec le `node` embarqué (`--prod`), puis affiche l'UI dans une `WKWebView`. Le serveur s'arrête
avec l'app. `build.sh` assemble le bundle et le DMG. **Le code serveur et web est inchangé** :
la coque place `Contents/MacOS` (où sont `node`, `gs`, `ffmpeg`) en tête du `PATH` et renseigne
`GS_LIB` vers `Resources/ghostscript`.

```
Helium.app/Contents/
  MacOS/       Helium (coque), node, gs, ffmpeg
  Frameworks/  bibliothèques Homebrew recopiées par dylibbundler
  Resources/   app/ (server, shared, dist, node_modules de prod), ghostscript/
```

- **Coque Swift plutôt qu'Electron ou Tauri** : pas de second moteur web ni de Rust ; l'UI web
  existante tourne telle quelle.
- **Binaires embarqués** (pas d'Homebrew requis chez l'utilisateur) : la taille passe à ~100 Mo
  de DMG, en échange d'une app autonome.
- La `WKWebView` ne gère seule ni `<input type="file">` ni les liens `download` : la coque fournit
  le panneau d'ouverture et enregistre les téléchargements dans `~/Downloads` sans écraser.
- **Assemblage dans `$TMPDIR`** : la synchro iCloud de `~/Documents` réappose des attributs étendus
  que `codesign` refuse.
- **Runtime durci seulement avec un vrai certificat** : en signature ad hoc (sans Team ID), la
  validation des bibliothèques empêcherait `node` de charger ses dylibs. `node` reçoit les droits
  JIT exigés par V8 (`node.entitlements`).

## Décisions

- **Traitement côté serveur local** plutôt que dans le navigateur : Ghostscript et libimagequant
  (via sharp) sont les meilleurs moteurs disponibles, et ils sont natifs.
- **Ghostscript** pour les PDF : c'est le seul moteur courant qui rééchantillonne et recompresse les
  images internes. C'est une dépendance système, pas npm. Niveaux : `lossless` = images intactes,
  `balanced` = 200 dpi en JPEG haute qualité, `max` = 100 dpi en JPEG qualité basse.
  **On ne passe pas par les préréglages `/printer` / `/ebook`** : ils recopient les JPEG tels quels
  et ne rééchantillonnent qu'au-delà de 1,5× la cible, si bien que la plupart des PDF sortaient
  identiques d'un niveau à l'autre.
- **Polices standard non embarquées** (niveaux avec perte, `server/compress/fonts.ts`) : dans les
  PDF « texte » (fiches de paie, factures), le poids vient surtout des polices. Certains
  générateurs recopient un sous-ensemble d'Helvetica à chaque page, et Ghostscript ne sait pas
  fusionner ces copies. On retire les copies des 12 polices standard (Helvetica, Times, Courier),
  que tout lecteur fournit, **uniquement si leur codage est standard et non symbolique** : sinon le
  texte deviendrait illisible. Les largeurs sont conservées, donc la mise en page est identique.
  Ghostscript reçoit `NeverEmbed` pour ne pas les réembarquer. Effet de bord : un PDF/A n'est plus
  conforme. `lossless` n'y touche pas, car le dessin des lettres dépend alors du lecteur.
- **PNG** : `lossless` réencode sans perte (on vérifie que les pixels sont identiques). Un PNG 16 bits
  est rendu tel quel, parce que sharp sortirait du 8 bits. Les niveaux avec perte testent aussi la
  version sans perte et **gardent la plus petite**. Ce qui sépare `balanced` de `max`, c'est le
  **tramage** et non la qualité ni le nombre de couleurs : avec tramage, aucune bande n'apparaît ;
  sans tramage, le fichier pèse 2 à 2,5 fois moins, avec des bandes sur les dégradés lisses.
- **JPEG, GIF, WebP** (`image.ts`) : même format en sortie qu'en entrée. L'orientation EXIF est
  appliquée aux pixels et le profil ICC conservé ; les autres métadonnées sont retirées. Un JPEG en
  `lossless` est rendu tel quel, sharp ne sachant pas le réencoder sans perte (on préfère l'afficher
  « inchangé » qu'un réencodage déguisé). Les GIF avec perte sont limités à 128
  puis 64 couleurs en fixant l'option interne `gifBitdepth` de sharp, car son option publique
  `colours` arrondit à 256 : à revérifier lors d'une montée de version. Un GIF en `lossless` réutilise sa palette, et l'original est
  rendu si les pixels décodés diffèrent (cas possible avec des palettes locales). Une animation
  portant une orientation EXIF est rendue telle quelle : sharp ne sait pas la pivoter.
- **Vidéos** (`video.ts`, ffmpeg en dépendance système) : même conteneur en sortie, jamais de
  redimensionnement. `lossless` = simple remux ; les niveaux avec perte réencodent en H.264/AAC
  (mp4, mov) ou VP9/Opus (webm). Les métadonnées et pistes de données (timecode, GPS) sont
  retirées. H.264 en `yuv420p` exige des dimensions paires : une dimension impaire perd un pixel.
- **Vidéos sur disque, le reste en mémoire** : le type est détecté sur le premier bloc reçu, puis une
  vidéo (2 Go max) transite en flux par un dossier temporaire à l'aller comme au retour. Au-delà de
  la limite, le surplus est lu et jeté avant de répondre 413, sinon le navigateur perd le message.
- **Jamais de fichier plus lourd** : si le résultat n'est pas plus petit, l'original est rendu et
  l'UI l'affiche (`x-kept-original`).
- **Type détecté par signature**, pas par extension. MKV et WebM partagent l'en-tête EBML : seul le
  DocType `webm` est accepté.
- **Corps brut** plutôt que multipart : un fichier par requête, sans dépendance d'upload. Les
  fichiers sont traités un par un côté UI pour ne pas lancer plusieurs Ghostscript ou ffmpeg à la fois.
- Pas de persistance : aucun fichier n'est conservé. Les fichiers temporaires de Ghostscript et
  de ffmpeg sont supprimés dans un `finally`.
