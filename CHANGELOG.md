# Changelog

Format inspiré de Keep a Changelog. Une entrée datée par US.

## [Non publié]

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
