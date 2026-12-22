# Helium

Compresseur **local** de fichiers PNG, JPEG, GIF, WebP, PDF et de vidéos MP4, MOV et WebM. Les fichiers restent sur ton Mac.

## Télécharger

- [**Helium 0.3.2**](https://github.com/shwrm-xx/helium/raw/main/Helium-0.3.2.dmg) — dernière version
- [Helium 0.3.1](https://github.com/shwrm-xx/helium/raw/main/Helium-0.3.1.dmg) — ancienne : le bouton Compresser ne répond pas

DMG signés et notarisés. Notes de version : [Releases](https://github.com/shwrm-xx/helium/releases).

Il faut un Mac Apple Silicon sous **macOS 15.8.2 ou plus**. Ouvre le DMG et glisse Helium dans Applications.
Rien d'autre à installer. L'app propose ensuite elle-même ses mises à jour.

## Licences des composants inclus

Helium embarque des programmes libres, non modifiés, dans leur version compilée par Homebrew :

| Composant | Version | Licence | Code source |
|---|---|---|---|
| Ghostscript | 10.08.1 | AGPL-3.0 | [ghostscript.com](https://ghostscript.com/releases/) |
| FFmpeg | 9.1 | GPL-3.0 | [ffmpeg.org](https://ffmpeg.org/releases/) |
| x264 | r3222 | GPL-2.0 ou plus | [videolan.org](https://code.videolan.org/videolan/x264) |
| x265 | 4.4 | GPL-2.0 ou plus | [x265](https://bitbucket.org/multicoreware/x265_git) |
| Node.js | 26.15.1 | MIT | [nodejs.org](https://nodejs.org/dist/) |

Les recettes de compilation sont dans [homebrew-core](https://github.com/Homebrew/homebrew-core).
Textes des licences : [AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.html), [GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html).
