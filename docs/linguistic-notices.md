# Offline language analysis

The plugin embeds the analyzers and data. After npm ci, the build generates worker factories from pinned packages and verifies their hash. It extracts three WordNet exception dictionaries into the compressed English model. The offline acceptance test compares all 5,644 entries with the package and reconstructs the original seven model objects. The plugin never needs a separate model download. Use the public API in `src/v4/language.ts` only in the editor or renderer. Exported slides need no language runtime.

## Upstream sources and terms

| Component | Exact source | License and changes |
| --- | --- | --- |
| Garu 0.15.8 | [WASM binding](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/js/pkg/garu_wasm.js), [WASM binary](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/js/pkg/garu_wasm_bg.wasm), [Rust source](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/crates/garu-wasm/src/lib.rs) | [Apache-2.0](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/LICENSE). The JS adapter instantiates a compiled in-memory module, removes network initialization and supplies the imported clock with `performance.now()`. The WASM is unchanged. |
| Garu dictionary and parameters | [base.gmdl](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/js/models/base.gmdl), [original notices](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/js/models/NOTICE.md), [per-entry provenance](https://github.com/ongjin/garu/blob/96fb774059ec560713e0d1502509e5dcae112cb3/js/models/bulk-provenance.json) | Byte-for-byte original data. The dictionary terms below continue to apply. |
| winkNLP 2.4.0 | [Source](https://github.com/winkjs/wink-nlp/blob/c2fa2f1554a64de12dd76421cb6199ded1b6b062/src/wink-nlp.js) | [MIT](https://github.com/winkjs/wink-nlp/blob/c2fa2f1554a64de12dd76421cb6199ded1b6b062/LICENSE), copyright © 2017–25 GRAYPE Systems Private Limited. Bundled JavaScript. |
| wink-eng-lite-web-model 1.8.1 | [Source](https://github.com/winkjs/wink-eng-lite-web-model/blob/449d7c8e5ad157de09ff28b156d10fc9f2460d8e/dist/model.js), [models](https://github.com/winkjs/wink-eng-lite-web-model/tree/449d7c8e5ad157de09ff28b156d10fc9f2460d8e/dist/languages/cur/models) | [MIT](https://github.com/winkjs/wink-eng-lite-web-model/blob/449d7c8e5ad157de09ff28b156d10fc9f2460d8e/LICENSE), copyright © 2017–20 GRAYPE Systems Private Limited. JSON data is packed separately from the code. |

Garu's imported word list includes Eunjeon [mecab-ko-dic](https://bitbucket.org/eunjeon/mecab-ko-dic), revision `f0e76b67ca2eeca45732c909b587d797f2cc70a7`, by Yongwoon Lee, Yungho Yu and contributors, under Apache-2.0. It also includes words from the National Institute of Korean Language (국립국어원) [한국어기초사전](https://krdict.korean.go.kr/) and [우리말샘](https://opendict.korean.go.kr/) and its credited contributors. These portions and Garu's selection and normalization are available under [CC BY-SA 2.0 KR](https://creativecommons.org/licenses/by-sa/2.0/kr/). Garu's notice describes the upstream normalization, deduplication, training provenance and dictionary compilation.

The leading legal comment in [the source adapter](../src/v4/linguistic/engines.js) contains the Garu notice, MeCab author and contributor lists, Apache-2.0 and CC BY-SA 2.0 KR texts, and both MIT notices. The production bundler retains that comment in `main.js`. Keep it with redistributed copies. The application's MIT license does not replace these terms.

## Universal Dependencies annotations for role ranking

The separate [role trainer](../scripts/train-roles.mjs) extracts part-of-speech context and maps dependency annotations to five roles. It trains an averaged perceptron on the training partitions, quantizes its weights and evaluates the development and test partitions separately. The shipped [role data](../src/v4/roleData.ts) consists of those weights. Source sentences and original annotations are absent from the plugin. The annotation sources use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with the original acknowledgments and prior changes recorded at the following revisions.

* [UD_Korean-Kaist](https://github.com/UniversalDependencies/UD_Korean-Kaist/blob/74e5160f7665478efca4f779560c6b6cb7e3c16f/README.md) derives from the KAIST Tree-Tagging Corpus. Credit goes to Jayeol Chun, Na-Rae Han, Jena D. Hwang and Jinho D. Choi, with Key-Sun Choi credited for the original treebank. See [Chun et al., LREC 2018](https://aclanthology.org/L18-1347/).
* [UD_Korean-GSD](https://github.com/UniversalDependencies/UD_Korean-GSD/blob/e2f8773ea4c778157621e977155c8cf9c2298fc5/README.md) credits Ryan McDonald, Joakim Nivre, Daniel Zeman and the Korean treebank authors above. Original contributors include Adam LaMontagne, Milan Souček, Timo Järvinen and Alessandra Radici. See [McDonald et al., ACL 2013](https://aclanthology.org/P13-2017/) and [Chun et al., LREC 2018](https://aclanthology.org/L18-1347/). The source distinguishes rights in the annotations from rights in the underlying text.
* [UD_English-EWT](https://github.com/UniversalDependencies/UD_English-EWT/blob/491be069d36e378f67c29f183699eea88308ea42/README.md) credits its treebank contributors and identifies the annotations as © 2013–2021 The Board of Trustees of The Leland Stanford Junior University. The original [English Web Treebank](https://catalog.ldc.upenn.edu/LDC2012T13) has separate text rights.

| Role input | SHA-256 |
| --- | --- |
| `ko_kaist-ud-train.conllu` | `766e3320776ac20cf480ecd11984652eb3e3c3e3b68beea2065c11dc0a13c524` |
| `ko_kaist-ud-dev.conllu` | `6ba44b13ee0c717b96f3da1386510800b57098c0e019d34be77c021bc606540e` |
| `ko_kaist-ud-test.conllu` | `b4134e421b74791df11d07da9fd19873ac2682c192214e81f47f9b2fa0b56892` |
| `ko_gsd-ud-train.conllu` | `3609905b5bd76d1a9373a5ce6f3619e8668fc2833c7a84ce91de3b106e1241a9` |
| `ko_gsd-ud-dev.conllu` | `9dfc748392836f5928e8afc028378909b71109a5cd29227d7c4f4b6531facf3f` |
| `ko_gsd-ud-test.conllu` | `02c79cddb809a35fc29cc5205e73d07775ade76dda05904f1b580e9cba2f26f4` |
| `en_ewt-ud-train.conllu` | `fa6b2c9fc048273ee52f9609bcdc5880df366b6b72847e01a353259ea78c2a37` |
| `en_ewt-ud-dev.conllu` | `ebd876f58675824910a380e1c28145739856a0d595fc44851d577d0e7047f356` |
| `en_ewt-ud-test.conllu` | `5b5df91ca23677345b941dc58d81617753e0d2d8bee12094e2a25cead3c18973` |

## Reproduction

Use a clean checkout with the locked dependencies installed via `npm ci`. The reference environment is Node 24.12.0 with esbuild 0.28.1. From the repository root, verify the checked-in outputs without a model cache or network access.

```sh
node scripts/build-language.mjs --verify
node scripts/acceptance-language.mjs --idle
```

The second command needs a local Chromium browser. It checks the Node CommonJS and browser ESM bundles, offline browser worker, in-thread fallback, source offsets, deterministic outputs, cancellation, restart and 30-second idle shutdown. Set `ACHMAGE_BROWSER` to the executable if needed. Omit `--idle` for a shorter run.

To reproduce both generated files from upstream, the following first command alone enables missing-source downloads into the ignored `build/v4/p026/models` cache. It compares rebuilt assets with their checked-in copies. Subsequent builds can run offline.

```sh
node scripts/build-language.mjs --download
node scripts/build-language.mjs
```

Use `node scripts/build-language.mjs --write` only to regenerate the assets from the verified local cache. [The builder](../scripts/build-language.mjs) pins every input by SHA-256, checks the Git revisions in both tar archives, reads the JS and JSON entries in memory and checks that the compressed data round-trips. It does not install packages or run downloaded setup scripts. The output integrity check normalizes line endings for Windows checkouts. On a planned upstream revision, review the source, license changes and generated diff before updating hashes and `LEX_VERSION`.

| Input or output | SHA-256 |
| --- | --- |
| `base.gmdl` | `41fc8a67adb1606a1093f8da5203bd22381b092273aaf5b3f6c7e7ec0b5391f3` |
| `garu_wasm_bg.wasm` | `a1fb116a6add08bb726406986918c61163e28887e0f7834aaafcc58638448d90` |
| `garu_wasm.js` | `ee2e09ee3807977f9230c96ef13f3d8c25ff6d16058844a076afc4586fc22ef3` |
| winkNLP source archive | `f1ee9c2425b201ea439a08e7e17984af56b3ef73bb096c6b25103065cf2b502a` |
| wink English model archive | `ad723befe8f7dcc8f738bbefb48e47dbdabb6c5d6f919fb50fc4143127d96c75` |
| Seven English model JSON objects, sorted by filename and serialized together | `0a418543bf96c403af7df8ec5770aac27d21c3b1cab41d6273ad1f8b5bc09dce` |
| `src/v4/linguistic/engines.js` | `4355d71d1a6889777fe80c3ad72fcc4e479dd289b8fa3a426ac027c206bf4069 |
| Worker factories from lockfile | 9d40e148d562544b43d03dc795892772ec61d082c20ee8d3c04e5a8d7520a5da` |
| `src/v4/languageData.ts` | `b52bb36562f3407521fcdbf240eee7a31234472fae6154f9f65a48c235ee24ac` |

The build compiles worker factories offline from garu-ko 0.15.8, wink-nlp 2.4.0 and wink-eng-lite-web-model 1.8.1 in the lockfile. The generated functions have the same SHA-256 as the functions shipped in the 4.0.0 source. The desktop dictionary codec stores 13 bits per two printable digits. The English lexicon is transposed in 16-byte records before compression. The independent acceptance test reconstructs all seven original JSON objects and compares their bytes. Wasm remains Brotli plus Base64.

## Runtime boundaries

`tagPassages` accepts plain-text projections. `U+FFFC` separates protected content. Returned `[start, end)` ranges index UTF-16 code units of each input and `text` preserves the original slice. Korean contractions can assign several tags to the same syllable. Use `lemma` for the analyzed form. For long irregular words, the original Garu spacing-unit range can be shared. Latin runs receive English POS tags in mixed passages. A Latin script alone cannot establish the language of a passage.

Analysis uses bounded sections of up to 4,096 UTF-16 code units. Boundaries can limit context. A POS tag is a model prediction and carries no independent proof of the semantic relation. The caller should preserve the source and report unavailable analysis if initialization or tagging rejects. A single worker serves queued requests and expires after 30 seconds of inactivity. Call `closeLanguage()` on renderer unload to cancel pending work and release the worker immediately.
