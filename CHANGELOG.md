# Changelog

Format inspiré de Keep a Changelog. Une entrée datée par US.

## 2026-12-11 — Release v0.1.0

- Release GitHub `v0.1.0` publiée avec `Helium-0.1.0.dmg` (arm64).
- DMG de la release remplacé par un build signé Developer ID et notarisé par Apple :
  Gatekeeper l'accepte, plus de contournement à faire ; notes de release mises à jour.
- README : lien de téléchargement, création du profil de notarisation, piège du trousseau iCloud.

## 2026-12-10 — App macOS Helium et DMG

- Nouvelle app macOS native « Helium » (fenêtre AppKit + WKWebView) qui lance le moteur local.
- Node, Ghostscript et ffmpeg embarqués : aucune installation requise.
- `npm run package:mac` produit `build/Helium-<version>.dmg` ; signature Developer ID et
  notarisation activées par `SIGN_ID` et `NOTARY_PROFILE`.
- Choix de fichiers et téléchargements (dans Téléchargements, sans écraser) gérés par l'app.
- Projet renommé `helium` (dossier, paquet npm) et publié sur github.com/shwrm-xx/helium.

## 2026-12-10 — US#3 Arbitrages images et vidéos

- Un fichier MKV n'est plus pris pour un WebM : il est refusé avec la liste des formats acceptés.
- Vérifié : GIF et WebP animés déposés dans la page donnent un résultat animé.

## 2026-12-10 — US#2 Vidéos MP4, MOV, WebM

- Compresse les vidéos MP4, MOV et WebM sans changer de conteneur (ffmpeg requis).
- Accepte les vidéos jusqu'à 2 Go, traitées sur disque.
- Sans perte : remux sans métadonnées ; Équilibré et Maximal : réencodage H.264/AAC ou VP9/Opus.
- Message d'installation affiché si ffmpeg manque.

## 2026-12-10 — US#1 Images JPEG, GIF, WebP

- Prise en charge des JPEG, GIF (animés compris) et WebP, sans conversion de format.
- Orientation EXIF appliquée, profil ICC conservé, autres métadonnées retirées.
- « Sans perte » : JPEG rendu tel quel, WebP réencodé sans perte, GIF aux pixels identiques.
- GIF avec perte : 128 couleurs (Équilibré), 64 couleurs (Maximal).
- Textes de l'écran et message d'erreur : liste des formats acceptés mise à jour.

## [Non publié]

## 2026-12-07 — PDF texte : polices standard non embarquées

### Corrigé
- PDF sans images (fiches de paie, factures) : Équilibré et Maximal n'embarquent plus les copies
  des polices standard (Helvetica, Times, Courier) quand c'est sans risque pour le texte.
  Sur une fiche de paie réelle : −9 % → −65 % ; sur une attestation EDF : −75 % → −83 %.
- Les polices à codage spécifique restent embarquées, pour ne pas rendre le texte illisible.
- `pdf-lib` passe en dépendance d'exécution ; test ajouté (9 tests).

## 2026-12-07 — Changer de niveau recompresse les fichiers

### Corrigé
- Cliquer sur un niveau recompresse tous les fichiers déjà déposés. Avant, le niveau n'était lu
  qu'au dépôt, et le clic ne changeait rien au résultat affiché.
- Chaque résultat indique le niveau qui l'a produit (« Maximal : 950 Ko → 9 Ko »).

## 2026-12-07 — Niveaux de compression vraiment distincts

### Corrigé
- PDF : Équilibré et Maximal recompressent maintenant les JPEG internes (200 dpi / 100 dpi,
  qualité haute / basse). Avant, Ghostscript les recopiait tels quels et le gain restait
  identique d'un niveau à l'autre (0 % / 0 % / −89 % sur un PDF de photos → 0 % / −76 % / −94 %).
- PNG : Maximal supprime le tramage (bandes possibles sur les dégradés). Avant, il produisait le
  même fichier qu'Équilibré (−66 % / −66 % → −66 % / −86 % sur une photo).
- Libellé de Maximal mis à jour ; tests d'écart entre niveaux ajoutés (8 tests).

## 2026-12-07 — Compresseur PNG et PDF (v0.1)

### Ajouté
- Interface web locale : choix du niveau (Sans perte / Équilibré / Maximal), dépôt multi-fichiers,
  taille avant → après, gain, téléchargement.
- Compression PNG avec sharp (réencodage sans perte, ou palette quantifiée) et PDF avec Ghostscript.
- L'original est rendu si la compression ne le réduit pas ; erreurs (format, niveau, taille)
  visibles dans l'UI.
- Tests du moteur (7), `README.md`, `ARCHITECTURE.md`.

## 2026-12-07 — Socle projet

### Ajouté
- Dépôt git initialisé.
- Socle Promptimizer : `CLAUDE.md`, `AGENTS.md`, `CHANGELOG.md`, `.vibe-agent/` (règles, trigramme `CMP`).
