# Spec US#2 — Vidéos MP4, MOV, WebM (ffmpeg)

<!-- spec-v2 -->

- US : #2
- epic : Images et vidéos

## Récit

En tant qu'utilisateur de compressall,
je veux compresser mes vidéos MP4, MOV et WebM,
afin de les partager ou les archiver sans qu'elles pèsent trop lourd.

## Cadrage d'exécution

- Fichiers visés : `server/compress/video.ts` (nouveau), `shared/levels.ts`, `server/compress/index.ts`, `server/api.ts`, `web/index.html`, `web/main.ts`, `tests/compress.test.ts`, `README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`.
- Contrat :
  - `FileKind` gagne `'mp4' | 'mov' | 'webm'` (MIME `video/mp4`, `video/quicktime`, `video/webm`).
  - Détection : `ftyp` aux octets 4–7 ; marque majeure `qt  ` ⇒ `mov`, sinon `mp4`. WebM/Matroska : `1A 45 DF A3`.
  - ffmpeg = dépendance système (`brew install ffmpeg`), comme Ghostscript. Absent ⇒ `FfmpegMissingError` ⇒ 500 avec message lisible affiché par l'UI.
  - Sortie dans le même conteneur que l'entrée.
    - `lossless` : remux `-map 0 -c copy -map_metadata -1` (+ `-movflags +faststart` en mp4/mov).
    - `balanced` : mp4/mov = `libx264 -crf 23 -preset slow` + AAC 128k ; webm = `libvpx-vp9 -crf 32 -b:v 0` + Opus 96k.
    - `max` : mp4/mov = `libx264 -crf 30 -preset slow` + AAC 96k ; webm = `libvpx-vp9 -crf 40 -b:v 0` + Opus 64k.
    - `-pix_fmt yuv420p`, pas de redimensionnement.
  - Limite d'envoi vidéo : **2 Go**, corps écrit **en flux dans un fichier temporaire** (le type est détecté sur le premier bloc reçu). Images/PDF : limite 200 Mo, lecture en mémoire inchangée. Constante `MAX_VIDEO_UPLOAD_BYTES` dans `shared/levels.ts`.
  - Réponse vidéo renvoyée en flux depuis le fichier de sortie ; temporaires supprimés dans un `finally`. Règle « jamais plus lourd » conservée.
  - UI : `accept` et textes de la zone de dépôt citent aussi MP4, MOV, WebM. Pas d'autre changement d'écran.
- Dépend de : US#1 (registre `FileKind`/`MIME`).
- Modèle · effort : sonnet · medium.

## Décisions

- Même conteneur en sortie, pas de conversion.
- 2 Go en flux disque plutôt que 200 Mo en mémoire (choix utilisateur au découpage).
- Pas de barre de progression : le traitement un par un existant suffit pour ce lot.
- Maquettes écartées : seuls des libellés changent.

## Critères d'acceptation

1. Étant donné une vidéo MP4 `testsrc` de 3 s générée par ffmpeg, quand on la compresse en `balanced` et `max`, alors les sorties sont des MP4 lisibles par `ffprobe`, de durée ±0,1 s, et `max` < `balanced` < original.
2. Idem pour un WebM et un MOV : le conteneur de sortie est identique à l'entrée.
3. Étant donné une vidéo de 300 Mo, quand on l'envoie, alors elle est acceptée (pas de 413) ; au-delà de 2 Go ⇒ 413.
4. Étant donné ffmpeg absent du PATH, quand on envoie une vidéo, alors l'API répond 500 avec un message demandant d'installer ffmpeg.
5. Après chaque requête vidéo (succès ou erreur), aucun fichier temporaire ne subsiste.

## Hors périmètre

- Redimensionnement, changement de codec/conteneur, HEVC/AV1 : non demandés.
- Barre de progression, annulation : non demandées.
- Autres conteneurs (AVI, MKV avec extension .mkv rendue telle quelle) : la détection Matroska renvoie `webm` ; MKV non garanti.

## Preuve de clôture

- `npm run typecheck && npm test && npm run build`

## Notes

- Tests vidéo ignorés (`skipIf`) seulement si ffmpeg est absent ; la clôture exige ffmpeg installé.
