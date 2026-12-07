# Architecture

## Flux

```
navigateur (web/)  ──POST /api/compress?level=…  (octets bruts du fichier)──▶  server/api.ts
                   ◀── fichier compressé + en-têtes x-original-size / x-output-size / x-kept-original
server/api.ts ─▶ server/compress/index.ts ─▶ png.ts (sharp)  |  pdf.ts (Ghostscript, processus externe)
```

## Modules

| Dossier | Rôle |
|---|---|
| `shared/levels.ts` | **Contrat** front ↔ serveur : niveaux, libellés, noms d'en-têtes, taille max. |
| `server/compress/` | Moteur pur (Buffer → Buffer), sans HTTP. Testé directement par `tests/`. |
| `server/api.ts` | Seule route HTTP, qui traduit les erreurs du moteur en statuts (400/413/415/500). |
| `server/index.ts` | Serveur `node:http` : Vite en middleware (dev) ou `dist/` statique (`--prod`). |
| `web/` | UI vanilla TS. Tokens de design en variables CSS dans `styles.css`. |

## Décisions

- **Traitement côté serveur local** plutôt que dans le navigateur : Ghostscript et libimagequant
  (via sharp) sont les meilleurs moteurs disponibles, et ils sont natifs.
- **Ghostscript** pour les PDF : c'est le seul moteur courant qui rééchantillonne et recompresse les
  images internes. Niveaux : `lossless` = images intactes, `balanced` = `/printer` (300 dpi),
  `max` = `/ebook` (150 dpi). Ghostscript est une dépendance système, pas npm.
- **PNG** : `lossless` réencode sans perte (on vérifie que les pixels sont identiques). Un PNG 16 bits
  est rendu tel quel, parce que sharp sortirait du 8 bits. Les niveaux avec perte testent aussi la
  version sans perte et **gardent la plus petite** : le tramage de la palette alourdit les aplats et
  les dégradés.
- **Jamais de fichier plus lourd** : si le résultat n'est pas plus petit, l'original est rendu et
  l'UI l'affiche (`x-kept-original`).
- **Type détecté par signature**, pas par extension.
- **Corps brut** plutôt que multipart : un fichier par requête, sans dépendance d'upload. Les
  fichiers sont traités un par un côté UI pour ne pas lancer plusieurs Ghostscript à la fois.
- Pas de persistance : aucun fichier n'est conservé. Les fichiers temporaires de Ghostscript sont
  supprimés dans un `finally`.
