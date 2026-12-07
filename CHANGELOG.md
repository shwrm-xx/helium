# Changelog

Format inspiré de Keep a Changelog. Une entrée datée par US.

## [Non publié]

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
