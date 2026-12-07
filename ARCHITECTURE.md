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
  images internes. C'est une dépendance système, pas npm. Niveaux : `lossless` = images intactes,
  `balanced` = 200 dpi en JPEG haute qualité, `max` = 100 dpi en JPEG qualité basse.
  **On ne passe pas par les préréglages `/printer` / `/ebook`** : ils recopient les JPEG tels quels
  et ne rééchantillonnent qu'au-delà de 1,5× la cible, si bien que la plupart des PDF sortaient
  identiques d'un niveau à l'autre.
- **PNG** : `lossless` réencode sans perte (on vérifie que les pixels sont identiques). Un PNG 16 bits
  est rendu tel quel, parce que sharp sortirait du 8 bits. Les niveaux avec perte testent aussi la
  version sans perte et **gardent la plus petite**. Ce qui sépare `balanced` de `max`, c'est le
  **tramage** et non la qualité ni le nombre de couleurs : avec tramage, aucune bande n'apparaît ;
  sans tramage, le fichier pèse 2 à 2,5 fois moins, avec des bandes sur les dégradés lisses.
- **Jamais de fichier plus lourd** : si le résultat n'est pas plus petit, l'original est rendu et
  l'UI l'affiche (`x-kept-original`).
- **Type détecté par signature**, pas par extension.
- **Corps brut** plutôt que multipart : un fichier par requête, sans dépendance d'upload. Les
  fichiers sont traités un par un côté UI pour ne pas lancer plusieurs Ghostscript à la fois.
- Pas de persistance : aucun fichier n'est conservé. Les fichiers temporaires de Ghostscript sont
  supprimés dans un `finally`.
