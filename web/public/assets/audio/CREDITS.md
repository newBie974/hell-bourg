# Crédits audio

Tous les enregistrements de ce dossier viennent de [Freesound](https://freesound.org) et sont publiés par leurs
auteurs sous **Creative Commons 0 (CC0 1.0, domaine public)** — licence vérifiée sur la page de chaque son le
2026-12-29. Aucune attribution n'est légalement requise ; les auteurs sont cités quand même.

Les fichiers ont été modifiés : téléchargés depuis l'aperçu MP3 « haute qualité » de Freesound (sans compte),
puis découpés, filtrés (passe-haut), normalisés, parfois passés en mono, et ré-encodés en MP3 avec ffmpeg.
Les boucles sont rendues sans couture au chargement (fondu enchaîné dans `src/audio.js`).

| fichier | titre d'origine | auteur | licence | source |
|---|---|---|---|---|
| `oiseaux.mp3` | REUNION_ISLAND_MORNING_GARDEN.wav (extrait 100–128 s) — jardin au matin, île de La Réunion | keng-wai-chane-chick-te | CC0 1.0 | https://freesound.org/people/keng-wai-chane-chick-te/sounds/396444/ |
| `vent.mp3` | Ambiance_Wind_Trees_Leaves_Moderate_Loop_Stereo.wav (extrait 2–26 s) | Nox_Sound | CC0 1.0 | https://freesound.org/people/Nox_Sound/sounds/546759/ |
| `ruisseau.mp3` | Medium strength stream flowing - Loopable! | CheatinSloth | CC0 1.0 | https://freesound.org/people/CheatinSloth/sounds/770482/ |
| `ronron.mp3` | SND_CatPurring_Loop_01.wav (extrait 1–10 s) | megrez7274 | CC0 1.0 | https://freesound.org/people/megrez7274/sounds/508688/ |
| `cloche.mp3` | BELLLrg_Herz-Jesu Church Single Small Bell Close_GILLE_GRAZ_ZoomH3_Binaural3o.wav (un coup, 1,75–12,75 s) | JakobGille | CC0 1.0 | https://freesound.org/people/JakobGille/sounds/693774/ |
| `coq1.mp3` | 191009 Rooster Far.aiff | ToJohnPaul | CC0 1.0 | https://freesound.org/people/ToJohnPaul/sounds/443694/ |
| `coq2.mp3` | Rooster crows in a farm | nomadas | CC0 1.0 | https://freesound.org/people/nomadas/sounds/623796/ |
| `chien1.mp3` | Dogs Barking in Distance_Rural.wav | rvandemark | CC0 1.0 | https://freesound.org/people/rvandemark/sounds/581478/ |
| `chien2.mp3` | Distant Dog Bark | qubodup | CC0 1.0 | https://freesound.org/people/qubodup/sounds/813116/ |
| `miaou1.mp3` | cat meow | tuberatanka | CC0 1.0 | https://freesound.org/people/tuberatanka/sounds/110011/ |
| `miaou2.mp3` | cat meow short | skymary | CC0 1.0 | https://freesound.org/people/skymary/sounds/412017/ |
| `miaou3.mp3` | New Cat Meow 1 | steffcaffrey | CC0 1.0 | https://freesound.org/people/steffcaffrey/sounds/479272/ |
| `pas_herbe1.mp3` | Footsteps_Grass_Single_01.wav | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/487858/ |
| `pas_herbe2.mp3` | Footsteps_Grass_Single_02.wav | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/487859/ |
| `pas_gravier1.mp3` | Footsteps_Gravel_Single_01.wav | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/488073/ |
| `pas_gravier2.mp3` | Footsteps_Gravel_Single_02.wav | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/488070/ |

## Sons de synthèse (aucun fichier)

Générés à la volée avec la Web Audio API dans `src/audio.js` : pas de coussinets sur asphalte/béton,
griffes au saut, choc sourd à la réception. Un vent, un ruisseau et une cloche de synthèse servent aussi
de secours si un fichier ci-dessus manque. Pas de son de pluie.
