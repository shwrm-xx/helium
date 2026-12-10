# Spec US#1 — Images JPEG, GIF, WebP

<!-- spec-v2 -->

- US : #1
- epic : Images et vidéos

## Récit

En tant qu'utilisateur de compressall,
je veux compresser aussi mes JPEG, GIF et WebP,
afin de réduire le poids de toutes mes images courantes avec le même outil.

## Cadrage d'exécution

- Fichiers visés : `shared/levels.ts`, `server/compress/index.ts`, `server/compress/image.ts` (nouveau), `server/api.ts`, `web/index.html`, `web/main.ts`, `tests/compress.test.ts`, `README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`.
- Contrat :
  - `FileKind = 'png' | 'pdf' | 'jpeg' | 'gif' | 'webp'` ; table `MIME: Record<FileKind, string>` déplacée dans `shared/levels.ts` (api.ts la consomme).
  - `detectKind` par signature : JPEG `FF D8 FF` ; GIF `GIF87a`/`GIF89a` ; WebP `RIFF` (0–3) + `WEBP` (8–11).
  - Format de sortie = format d'entrée (aucune conversion). Orientation EXIF appliquée (`.rotate()`), profil ICC conservé (`keepIccProfile()`), autres métadonnées retirées.
  - JPEG : `lossless` = original rendu tel quel (sharp ne sait pas réencoder un JPEG sans perte) ; `balanced` = mozjpeg q80 ; `max` = mozjpeg q60.
  - WebP : `lossless` = `lossless: true` ; `balanced` = q80 ; `max` = q60 ; animation conservée (`animated: true`).
  - GIF : `lossless` = réencodage avec palette réutilisée (`reuse: true`), pixels identiques ; `balanced` = 128 couleurs, `dither: 1` ; `max` = 64 couleurs, `dither: 0`, `interFrameMaxError: 8`. Animation conservée.
  - Règle « jamais plus lourd » de `compress()` inchangée.
  - UI : l'attribut `accept`, le sous-titre et le texte de la zone de dépôt citent PNG, JPEG, GIF, WebP, PDF. Pas d'autre changement d'écran.
- Dépend de : aucune.
- Modèle · effort : sonnet · medium.

## Décisions

- Pas de conversion de format : l'utilisateur récupère le même type de fichier.
- JPEG sans perte = original : on préfère l'honnêteté (le fichier est affiché comme « original conservé ») à un réencodage déguisé.
- Maquettes écartées : seuls des libellés changent.

## Critères d'acceptation

1. Étant donné un JPEG de test, quand on le compresse en `balanced` puis `max`, alors les deux sorties sont des JPEG plus petits et `max` < `balanced`.
2. Étant donné un JPEG, quand on le compresse en `lossless`, alors `keptOriginal` vaut `true` et la sortie est l'original.
3. Étant donné un WebP et un GIF animé (≥ 2 images), quand on les compresse en `balanced`/`max`, alors la sortie garde le format, le nombre d'images, et `max` ≤ `balanced` < original.
4. Étant donné un GIF, quand on le compresse en `lossless`, alors les pixels décodés sont identiques à l'original.
5. Étant donné un fichier BMP, quand on l'envoie, alors l'API répond 415 avec un message citant les formats acceptés.

## Hors périmètre

- AVIF, HEIC, TIFF, BMP : non demandés explicitement (interprétation minimale du « … »).
- Conversion de format et redimensionnement : non demandés.
- Vidéos : US#2.

## Preuve de clôture

- `npm run typecheck && npm test && npm run build`

## Notes

- Les fixtures sont générées dans les tests avec sharp (pas de binaires committés).
