# Architecture

## Flux

```
navigateur (web/)  ──POST /api/compress?level=…  (octets bruts du fichier)──▶  server/api.ts
                   ◀── fichier compressé + en-têtes x-original-size / x-output-size / x-kept-original
server/api.ts ─▶ server/compress/index.ts ─▶ png.ts, image.ts (sharp)  |  pdf.ts (Ghostscript, processus externe)
```

## Modules

| Dossier | Rôle |
|---|---|
| `shared/levels.ts` | **Contrat** front ↔ serveur : niveaux, libellés, types MIME, noms d'en-têtes, taille max. |
| `server/compress/` | Moteur pur (Buffer → Buffer), sans HTTP : `png.ts`, `image.ts` (JPEG, GIF, WebP), `pdf.ts` (Ghostscript), `fonts.ts` (prétraitement pdf-lib). Testé par `tests/`. |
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
- **Jamais de fichier plus lourd** : si le résultat n'est pas plus petit, l'original est rendu et
  l'UI l'affiche (`x-kept-original`).
- **Type détecté par signature**, pas par extension.
- **Corps brut** plutôt que multipart : un fichier par requête, sans dépendance d'upload. Les
  fichiers sont traités un par un côté UI pour ne pas lancer plusieurs Ghostscript à la fois.
- Pas de persistance : aucun fichier n'est conservé. Les fichiers temporaires de Ghostscript sont
  supprimés dans un `finally`.
