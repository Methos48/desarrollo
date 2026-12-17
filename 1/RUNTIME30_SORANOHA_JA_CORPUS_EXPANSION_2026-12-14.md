# RUNTIME-30: Japanese public-domain corpus expansion (2026-12-14)

## Change

Added 12 individually identified Japanese Aozora Bunko texts exposed through Soranoha. The acquisition adapter is separate from the existing MCM/CC0 repository adapter. It pins the Soranoha release manifest, catalog digest, rights statement revision, repository commit, plaintext artifact SHA-256 and byte length. Each work must pass the per-work `public-domain` flag, a single `著者` contributor check, and a first-publication year check before bytes are acquired.

## Rights boundaries

- **Text used for training:** only the 12 selected records whose per-work manifest and catalog both say `public-domain` in Japan.
- **Packaging/encoding:** Soranoha's published encoding layer is CC0 1.0; this is not treated as a blanket licence for every underlying work.
- **Metadata:** Soranoha's catalog is marked CC BY 4.0. Bibliographic metadata is retained only as acquisition/audit evidence, with attribution; it is not fed to any trainer. The adapter requires exactly one original author and rejects translation/multi-contributor catalog rows.
- Other works, any CC-BY text, unpinned releases, unverified hashes, and texts lacking Japanese native script are rejected.

Rights statement: https://github.com/borh/soranoha/blob/a14db35a69b81c3cefa088ecc4967be056f6dfd2/docs/rights.md
Pinned release: https://github.com/borh/soranoha-chain/blob/db0366c8fe211a16fc15053b0a581d456fa1101e/releases/c373bb085971c6a88d8aa1c164788c53ebf304ab501a6f5188c3077ac5482916.json
Pinned catalog: https://github.com/borh/soranoha-chain/blob/db0366c8fe211a16fc15053b0a581d456fa1101e/blobs/sha256/2e/2ee50a2c19cfa3edad5040654c16b48fa6610eabbc41064ae75f2d52d659cc89

## New source coverage

| Work | Author | First publication | Author died | Plaintext bytes |
|---|---|---:|---:|---:|
| こころ | 夏目 漱石 | 1914 | 1916 | 484,087 |
| 吾輩は猫である | 夏目 漱石 | 1905 | 1916 | 958,154 |
| たけくらべ | 樋口 一葉 | 1895 | 1896 | 86,053 |
| にごりえ | 樋口 一葉 | 1895 | 1896 | 60,420 |
| 河童 | 芥川 竜之介 | 1927 | 1927 | 112,774 |
| 偸盗 | 芥川 竜之介 | 1917 | 1927 | 147,324 |
| 雁 | 森 鴎外 | 1911 | 1922 | 221,702 |
| 病牀六尺 | 正岡 子規 | 1902 | 1902 | 263,875 |
| 日本橋 | 泉 鏡花 | 1914 | 1939 | 268,133 |
| みだれ髪 | 与謝野 晶子 | 1901 | 1942 | 32,514 |
| 破戒 | 島崎 藤村 | 1906 | 1943 | 609,981 |
| 忘れえぬ人々 | 国木田 独歩 | 1898 | 1908 | 28,202 |

The 12 works increase the authorized registry from 175 to 187 items. Japanese authorized-source coverage rises from 6 to 18 distinct source IDs. This is an acquisition/coverage change only; it is **not** evidence that the new works have been downloaded, incorporated into model parameters, or improved Japanese comprehension. No language is marked as newly learned by this commit. Acceptance remains blocked on the next training cycle's hash-verified acquisition, non-zero parameter/adapter deltas, and independent per-language before/after evaluation with no regression.

## Quality gates

- Registry, owner authorization snapshot and policy now require the exact 187 source IDs.
- Per-work hash, byte length, text rights, encoding rights, metadata attribution, authorship and first-publication checks are tested.
- Existing evaluation thresholds and holdout separation were not relaxed.
