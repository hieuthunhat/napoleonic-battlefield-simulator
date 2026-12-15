# Data and images license

The battle data and images in this repository are licensed under the
[Creative Commons Attribution 4.0 International License (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
This covers everything under `public/battles/` and `docs/images/`: orders of battle,
unit tracks, events, traced period features and baked terrain tiles.

You may share and adapt this data for any purpose, including commercially, as long as
you give appropriate credit, link to the license, and say whether you made changes.
A suitable credit is:

> Battle data from Napoleonic Battle Replay by hieuthunhat
> (https://github.com/hieuthunhat/napoleonic-battlefield-simulator), CC BY 4.0.

The source code is licensed separately under the MIT License; see [LICENSE](LICENSE).

## Third-party data

The terrain relief is derived from the Copernicus DEM GLO-30, which requires this attribution:

> Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and
> Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA;
> all rights reserved.

## Paintings

The backgrounds in `public/paintings/` are pixel-art conversions (downscaled to 320 px wide,
reduced to 32 colours, ordered dithering; `npm run paintings`, see `tools/paintings/pixelate.ts`)
of public-domain paintings: all were painted before 1931 and every painter died more than 70 years
ago (all but Lady Butler, d. 1933, more than 100). The scans on Wikimedia Commons are tagged PD-Art. The conversions are public domain like their sources.

| File | Painting | Collection | Source |
| --- | --- | --- | --- |
| `campagne-de-france.png` | Ernest Meissonier, *1814, Campagne de France*, 1864 | Musée d'Orsay, Paris | [Commons](https://commons.wikimedia.org/wiki/File:Jean-Louis-Ernest_Meissonier-Campagne_de_France.jpg), PD-Art / PD-old-auto-expired |
| `waterloo.png` | Elizabeth Thompson, Lady Butler, *Scotland Forever!*, 1881 | Leeds Art Gallery | [Commons](https://commons.wikimedia.org/wiki/File:Scotland_Forever!.jpg), PD-Art / PD-old-auto-expired |
| `austerlitz.png` | François Gérard, *La bataille d'Austerlitz, 2 décembre 1805*, 1810 | Château de Versailles | [Commons](https://commons.wikimedia.org/wiki/File:La_bataille_d%27Austerlitz._2_decembre_1805_(Fran%C3%A7ois_G%C3%A9rard).jpg), PD-Art / PD-old-100-expired |
| `borodino.png` | Louis-François Lejeune, *Bataille de la Moskowa, 7 septembre 1812*, 1822 | Château de Versailles | [Commons](https://commons.wikimedia.org/wiki/File:Battle_of_Borodino_1812.png), PD-Art / PD-old-100-1923 |
| `leipzig.png` | Alexander Sauerweid, *Battle of Leipzig, 2–7 October 1813* (Old Style dates), 1844 | Military Historical Museum of Artillery, Engineers and Signal Corps, St Petersburg | [Commons](https://commons.wikimedia.org/wiki/File:Sauerweid_A.I._Battle_of_Leipzig,_from_2_to_7_october_1813.jpg), PD-Art / PD-old-auto-expired |

## Historical sources

The historical facts in the data come from the published works cited in each battle's
`battle.json`. Those works remain under their own copyright. This data compiles and
cites them and does not reproduce them.
