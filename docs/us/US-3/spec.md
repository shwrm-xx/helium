# Spec US#3 — Arbitrages — Images et vidéos

<!-- spec-v2 -->

- US : #3
- epic : Images et vidéos

## Récit

En tant qu'utilisateur,
je veux qu'un MKV soit refusé clairement et que les images animées marchent à l'écran,
afin de ne pas obtenir un résultat inattendu.

## Cadrage d'exécution

- Fichiers visés : server/compress/*.ts, tests/compress.test.ts (+ README/ARCHITECTURE si ce qu'ils décrivent change)
- Contrat : un fichier Matroska (DocType EBML « matroska ») n'est plus pris pour un WebM ; il est refusé en 415 avec le message des formats acceptés. Les vrais WebM (DocType « webm ») restent acceptés.
- Dépend de : #1, #2
- Modèle · effort : sonnet · medium

## Décisions

Décisions : toutes prises — aucune question ouverte.

## Critères d'acceptation

1. Étant donné un MKV en H.264, quand on le dépose, alors réponse 415 (test automatisé).
2. Étant donné un WebM, quand on le compresse, alors le comportement est inchangé.
3. Étant donné un GIF animé et un WebP animé, quand on les dépose par glisser dans la preview, alors un résultat animé du même format est proposé, sans erreur console.

## Hors périmètre

- Barre de progression : reportée en dette.
- Réglages du niveau Équilibré : inchangés.

## Preuve de clôture

- npm run typecheck && npm test && npm run build

## Notes

- Seul le DocType EBML `webm` est accepté ; un Matroska est refusé.
