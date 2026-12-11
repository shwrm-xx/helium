# helium

Compresseur **local** de fichiers PNG, JPEG, GIF (animés compris), WebP, PDF et de vidéos MP4, MOV et WebM, avec un niveau de perte réglable. Tout reste sur ta
machine : le serveur n'écoute que sur `127.0.0.1`.

## Prérequis

- Node.js ≥ 23.6 (exécute le TypeScript du serveur sans compilation)
- Ghostscript pour les PDF : `brew install ghostscript`
- ffmpeg pour les vidéos : `brew install ffmpeg`

## Lancer

```bash
npm install
npm run dev        # http://localhost:5180 (Vite en middleware, rechargement à chaud)
npm start          # build puis sert dist/ (mode prod)
```

Vérifications : `npm run typecheck`, `npm test`, `npm run build`.

## Parcours

1. Choisir un niveau : **Sans perte**, **Équilibré** (par défaut) ou **Maximal**.
2. Déposer un ou plusieurs PNG, JPEG, GIF, WebP, PDF, MP4, MOV ou WebM (ou cliquer pour les choisir).
3. Chaque fichier garde son format (aucune conversion). Pour chaque fichier, l'outil affiche la taille avant → après et le gain, puis propose un lien
   **Télécharger** (`nom-compressé.ext`).
   Si la compression ne réduit pas la taille, il rend le fichier d'origine et affiche « déjà optimal »
   (toujours le cas d'un JPEG en **Sans perte**).
   Une vidéo accepte jusqu'à 2 Go (images et PDF : 200 Mo) ; son réencodage peut prendre plusieurs minutes.
4. Changer de niveau recompresse aussitôt tous les fichiers déjà déposés.

## App macOS (Helium)

L'outil est aussi livré en app macOS native, **Helium**, distribuée en DMG (Apple Silicon,
macOS 13+). L'app embarque tout : Node, Ghostscript, ffmpeg. Rien à installer chez l'utilisateur.
Téléchargement : [releases GitHub](https://github.com/shwrm-xx/helium/releases) (DMG signé et notarisé).

```bash
npm run package:mac        # build/Helium-<version>.dmg, signature ad hoc (usage local)
```

Build diffusable (signé Developer ID et notarisé) :

```bash
SIGN_ID="Developer ID Application: <Nom> (<TEAMID>)" NOTARY_PROFILE=helium npm run package:mac
```

Prérequis du build : Homebrew avec `node`, `ghostscript`, `ffmpeg`, `dylibbundler`, plus Xcode.
`NOTARY_PROFILE` désigne un profil créé une fois avec
`xcrun notarytool store-credentials helium --apple-id <apple-id> --team-id <TEAMID>`
(mot de passe pour app créé sur account.apple.com). Le certificat Developer ID doit être
importé dans le trousseau **session** : le trousseau iCloud le refuse (erreur -25294).
Publication : `gh release create v<version> build/Helium-<version>.dmg`
(remplacer le DMG d'une release existante : `gh release upload v<version> <dmg> --clobber`).

Licences : l'app redistribue Ghostscript (AGPL) et ffmpeg (GPL, build Homebrew).

Le détail technique est dans [ARCHITECTURE.md](ARCHITECTURE.md).
