# compressall

Compresseur **local** de fichiers PNG, JPEG, GIF (animés compris), WebP et PDF, avec un niveau de perte réglable. Tout reste sur ta
machine : le serveur n'écoute que sur `127.0.0.1`.

## Prérequis

- Node.js ≥ 23.6 (exécute le TypeScript du serveur sans compilation)
- Ghostscript pour les PDF : `brew install ghostscript`

## Lancer

```bash
npm install
npm run dev        # http://localhost:5180 (Vite en middleware, rechargement à chaud)
npm start          # build puis sert dist/ (mode prod)
```

Vérifications : `npm run typecheck`, `npm test`, `npm run build`.

## Parcours

1. Choisir un niveau : **Sans perte**, **Équilibré** (par défaut) ou **Maximal**.
2. Déposer un ou plusieurs PNG, JPEG, GIF, WebP ou PDF (ou cliquer pour les choisir).
3. Chaque fichier garde son format (aucune conversion). Pour chaque fichier, l'outil affiche la taille avant → après et le gain, puis propose un lien
   **Télécharger** (`nom-compressé.ext`).
   Si la compression ne réduit pas la taille, il rend le fichier d'origine et affiche « déjà optimal »
   (toujours le cas d'un JPEG en **Sans perte**).
4. Changer de niveau recompresse aussitôt tous les fichiers déjà déposés.

Le détail technique est dans [ARCHITECTURE.md](ARCHITECTURE.md).
