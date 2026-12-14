// Worker factories are compiled from the locked dependencies by scripts/build-language.mjs.
/*!
Garu 0.15.8, Apache-2.0. https://github.com/ongjin/garu/tree/96fb774059ec560713e0d1502509e5dcae112cb3
Changes to JS glue: offline module initialization and local performance_now. WASM and model unmodified.
Provenance and dictionary licenses: https://raw.githubusercontent.com/ongjin/garu/96fb774059ec560713e0d1502509e5dcae112cb3/js/models/
Dictionary provenance: https://raw.githubusercontent.com/ongjin/garu/96fb774059ec560713e0d1502509e5dcae112cb3/js/models/bulk-provenance.json
# Dictionary data notices

The Garu engine and package code are licensed under Apache-2.0. The imported dictionary entries embedded in Section 6 of `base.gmdl` retain the terms of their sources. The other model sections are unchanged by this dictionary import.

`bulk-provenance.json` identifies the imported words, source records, snapshots and model hash. The source list is maintained in `training/codebook_data/bulk_supplement.tsv` in the Garu repository. Our selection and normalization of this combined imported list is offered under CC BY-SA 2.0 KR; this does not replace the original source licenses or the rights granted for the MeCab portions under Apache-2.0.

| Source | Attribution and snapshot | Terms |
|---|---|---|
| [mecab-ko-dic](https://bitbucket.org/eunjeon/mecab-ko-dic) | Eunjeon project; Yongwoon Lee, Yungho Yu and credited contributors. Commit `f0e76b67ca2eeca45732c909b587d797f2cc70a7`. | [Apache-2.0](licenses/Apache-2.0.txt). Original [authors](licenses/MeCab-AUTHORS.txt) and [contributors](licenses/MeCab-CONTRIBUTORS.txt) are retained. |
| [한국어기초사전](https://krdict.korean.go.kr/) | National Institute of Korean Language (국립국어원), October 2026 full export. | [CC BY-SA 2.0 KR](licenses/CC-BY-SA-2.0-KR.txt); [source policy](https://krdict.korean.go.kr/kor/kboardPolicy/copyRightTermsInfo). |
| [우리말샘](https://opendict.korean.go.kr/) | National Institute of Korean Language and contributors credited by the source; reviewed-information export dated October 4, 2026. Per-entry source links are included in the provenance file. | [CC BY-SA 2.0 KR](licenses/CC-BY-SA-2.0-KR.txt); [source policy](https://opendict.korean.go.kr/service/copyrightPolicy). |

The changes comprise Unicode normalization, POS mapping, deduplication, selection based on morphology and corpus checks, assignment of a conservative dictionary weight, and FST compilation. The imported list contains word/POS data; it does not include dictionary definitions, example sentences, multimedia, or original corpus paragraphs. Source dictionary costs are not reused as Garu frequencies.

Retain the applicable attribution and modification notices when redistributing this data. Include a copy of the Apache-2.0 license for the MeCab-derived portions, and the CC license text or its URI for the CC-licensed portions. The ShareAlike condition applies to adaptations of the CC-licensed data. This notice does not relicense the independent engine code or grant new rights to the original training corpora. The full license texts govern their respective source material.

The context-POS parameters in Section 16, the optional `garu-ko/text` boundary weights and the Q4 context-verifier weights in `garu-ko/sentences` were trained from the National Institute of Korean Language (국립국어원) NIKL morphological corpus, 2021 edition. Since research history #83 the sentence half of the `garu-ko/text` boundary weights also uses Instagram sentence records from the NIKL online posting materials corpus 2025 (국립국어원 온라인 게시 자료 말뭉치 2025, version 1.0), and the Section 17 spoken `그` rule uses the 2021 spoken corpus with tildes removed. Training and evaluation lineage is recorded in `training/ambiguity/` and `training/boundaries/` in the repository; `sentence-provenance.json` identifies both the fast and morphology-assisted Q4 artifacts. Original corpus paragraphs and annotations are not included in the package.

Section 19 resolves the verb stems 사 and 살 using context features from 3,369 labeled occurrences in 1,115 documents of the NIKL 2021 morphological training corpus. The packaged section contains feature hashes and quantized weights. The 2025 evaluation sets were used for evaluation only for this classifier.

Yongwoon Lee <bibreen@gmail.com>
Yungho Yu <mousegood@gmail.com>

u0hun


                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

Creative Commons 저작자표시-동일조건변경허락 2.0 대한민국
Source: https://creativecommons.org/licenses/by-sa/2.0/kr/legalcode

저작자표시-동일조건변경허락 2.0
‘크리에이티브 커먼즈(Creative Commons)’ 및 ‘크리에이티브
커먼즈 코리아(Creative Commons Korea)’는 법률사무소 또는
법률회사가 아닙니다. 본 이용허락규약을 배포한다고 해서 법률
서비스가 제공되는 관계가 발생하는 것은 아닙니다. ‘크리에이티브
커먼즈’ 및 ‘크리에이티브 커먼즈 코리아’는 본 이용허락규약상의
정보를 있는 그대로 제공하는 것이지, 이러한 정보에 관하여
보증을 하거나 이를 이용함으로써 야기되는 손해에 대하여 책임을
부담하지는 않습니다.
이용허락
저작물(본 이용허락에서 정의됨)은 본 '크리에이티브 커먼즈
코리아의 일반이용허락(Creative Commons Korea Public License,
이하 “이용허락”)'의 조건에 따라 제공됩니다. 저작물은 저작권법
및/또는 기타의 법에 의하여 보호됩니다. 본 이용허락 또는
저작권법에 따라 허용된 것 이외의 저작물의 이용은 금지됩니다.
귀하(본 이용허락에서 정의됨)는, 본 이용허락에 따라 저작물을
이용하기 위한 권리를 행사함으로써, 본 이용허락의 조건을
수용하고 이에 동의한 것으로 됩니다. 이용허락자는, 귀하가 본
이용허락의 조건을 수용하는 것을 조건으로 하여, 본 이용허락에
따라 저작물을 이용하기 위한 권리를 부여합니다.
1. 정의
"2차적 저작물"
은 원저작물을 번역·편곡·변형·각색·영상제작 그 밖의
방법으로 작성한 창작물을 의미합니다. 그러나 편집저작물
및 데이터베이스를 구성하는 저작물은 본 이용허락을
적용함에 있어서 2차적 저작물이 되지 않습니다.
"이용허락자"
는 본 이용허락의 조건에 따라 저작물을 제공하는 개인 또는
단체를 의미합니다.
"원저작자"
는 저작물을 창작한 개인 또는 단체를 의미합니다.
"저작물"
은 본 이용허락의 조건에 따라 제공되는 것으로서 저작권에
의하여 보호되는 저작물을 의미합니다.
"저작인접물"
은 저작인접권의 대상인 실연·음반·방송을 의미하며, 본
이용허락이 달리 정하지 않는 한, 저작물에 포함되는 것으로
봅니다.
귀하는 저작물에 관한 본 이용허락의 조건을 이전에 위반하지
않은 자로서 본 이용허락에 따라 권리를 행사하는 개인이나
단체, 또는 이전에 위반을 하였으나 이용허락자로부터 본
이용허락에 따라 권리를 행사하는 것을 명시적으로 허락받은
개인이나 단체를 의미합니다.
본 이용허락은 이용허락자가 선정하고 본 이용허락의 표지에
표시되어 있는 저작자의 표시(Attribution),
동일조건변경허락(ShareAlike)의 두 요소로 구성되며, 귀하는
이러한 요소들에 바탕을 둔 본 이용허락의 조건에 따라 저작물을
이용할 수 있습니다.
2. 저작권의 제한
본 이용허락의 어떠한 조항도 최초판매의 원칙을 비롯한, 저작권법
또는 기타 법률에 의하여 인정되는 저작권자의 배타적인 권리의
제한에 따르는 귀하의 이익을 축소 또는 제한하거나 금지하지
않습니다.
3. 이용허락
본 이용허락의 조건에 따라 이용허락자는, 다음과 같이 (저작권의
존속기간동안) 귀하가 저작물을 이용하도록, 저작물의 전세계적,
무상, 비배타적, 영구적인 이용을 허락합니다.
저작물의 복제, 편집저작물을 작성하거나 데이터베이스를
제작하기 위한 저작물의 이용, 편집저작물이나 데이터베이스에
포함되어 있는 저작물의 복제
2차적 저작물의 작성 및 복제
저작물(편집저작물 또는 데이터베이스에 포함된 저작물을 포함)
및 그 복제물의 배포, 전송, 전시, 공연 및 방송
2차적 저작물 및 그 복제물의 배포, 전송, 전시, 공연 및 방송
본 이용허락에 따라 저작물을 이용할 수 있는 권리는 현재 알려져
있거나 장래 개발되는 모든 매체 및 형식으로 행하여질 수
있습니다. 이러한 권리에는 저작물을 각기 다른 매체 및 형식으로
이용하기 위하여 기술적으로 수정하는 것도 포함됩니다.
이용허락자는 본 이용허락에 따른 저작물의 이용에 대하여
저작인격권을 행사하지 않습니다. 본 이용허락에 의하여
이용허락자가 명시적으로 허락하지 않는 저작물의 이용에 관한
권리는 이용허락자에게 유보됩니다.
4. 이용허락의 제한
제3조에 의하여 허여된 이용허락은 다음의 사항에 의하여
명시적으로 제한을 받습니다.
귀하는 본 이용허락의 조건에 따라서만 저작물을 배포, 전송,
전시, 공연 및 방송할 수 있으며, 귀하가 배포, 전송, 전시,
공연 및 방송하는 모든 저작물의 복제물이나 음반에 본
이용허락서의 복제물이나 이에 대한 통일자원식별부호(Uniform
Resource Identifier)를 포함시켜야 합니다. 귀하는 본
이용허락의 조건을 변경·제한하거나 배포 등의 상대방에 의한 본
이용허락상의 권리행사를 변경·제한하는 조건을 제공하거나
부과할 수 없습니다. 귀하는 귀하가 이용허락받은 저작물을 다시
이용허락할 수 없습니다. 귀하는 본 이용허락 및 보증의 부인에
대한 모든 표시를 제거 또는 변경시켜서는 안 됩니다. 귀하는 본
이용허락의 조건을 위반하는 방식으로 저작물에 대한 접근이나
저작물의 이용을 통제하는 기술적 보호조치를 이용하여 저작물을
배포, 전송, 전시, 공연 및 방송하여서는 안 됩니다. 이러한
제한은 편집저작물 또는 데이터베이스에 포함되어 있는
저작물에도 적용되지만, 저작물을 포함하고 있는 편집저작물
또는 데이터베이스가 그 저작물과는 별개로 본 이용허락의
조건에 제한받는 것은 아닙니다. 만약 귀하가 편집저작물을
작성하거나 데이터베이스를 제작하였다면, 이용허락자의 통지가
있는 경우, 귀하는, 실행가능한 한도에서, 이용허락자가 통지에
의하여 요청한 바에 따라서 편집저작물 또는 데이터베이스에서
이용허락자나 원저작자를 나타내는 사항을 삭제하여야 합니다.
귀하는 본 이용허락, 본 이용허락과 동일한 내용을 포함하는
장래의 개정된 이용허락 또는 [예컨대 일본의
귀속-동일조건허락(Attribution-Sharealike) 2.0과 같이] 본
이용허락과 동일한 이용허락의 요소를 포함하는 다른 국가의
크리에이티브 커먼즈 이용허락의 조건에 따라서만 2차적
저작물을 배포, 전송, 전시, 공연 및 방송할 수 있습니다.
귀하는 귀하가 배포, 전송, 전시, 공연 및 방송하는 2차적
저작물의 모든 복제물이나 음반에 본 이용허락서나 앞서 언급한
다른 이용허락서의 복제물이나 이에 대한 통일자원식별부호를
포함시켜야 합니다. 귀하는 2차적 저작물에 대하여 2차적
저작물을 배포받는 등의 상대방에 의한 본 이용허락상의
권리행사를 변경하거나 제한하는 조건을 제공하거나 부과할 수
없으며, 본 이용허락 및 보증의 부인과 관계되는 모든 표시를
제거 또는 변경시켜서는 안 됩니다. 귀하는 본 이용허락의
조건을 위반하는 방식으로 2차적 저작물에 대한 이용을 통제하는
기술적 보호조치를 이용하여 2차적 저작물을 배포, 전송, 전시,
공연 및 방송하여서는 안 됩니다. 이러한 제한은 편집저작물
또는 데이터베이스에 포함되어 있는 2차적 저작물에도
적용되지만, 2차적 저작물을 포함하고 있는 편집저작물 또는
데이터베이스가 그 2차적 저작물과는 별개로 본 이용허락의
조건에 제한받는 것은 아닙니다.
귀하가 저작물, 2차적 저작물, 편집저작물, 데이터베이스를
배포, 전송, 전시, 공연 및 방송하는 경우, 귀하는 저작물에
대한 모든 저작권표시를 제거 또는 변경시켜서는 안 되며,
원저작자의 성명(이명이 있는 경우에는 이명), 저작물의 제호,
합리적으로 가능한 한도에서 이용허락자가 저작물과 연관되는
것을 명기한 통일자원식별부호(통일자원식별부호가 저작물에
대한 저작권표시나 이용허락에 관한 정보와 관련되지 않는
경우에는 제외), (2차적 저작물의 경우에는) 2차적 저작물에
저작물을 이용하였다는 것(예컨대, ‘원저작자의 저작물을
한국어로 번역한 것임’ 또는 ‘원저작자의 저작물에 기초한
각본임’) 등을 표시함으로써, 귀하가 이용하는 매체와 수단에
적합하게 원저작자 및 원저작물에 관한 사항을 표시하여야
합니다. 이러한 표시는 합리적인 모든 방법에 의하여
가능하지만, 2차적 저작물, 편집저작물, 데이터베이스의
경우에는, 최소한 다른 저작자가 표시되는 곳에 표시되고 적어도
다른 저작자가 표시되는 만큼 눈에 띄는 방법으로 표시되어야
합니다.
귀하는 저작자의 명예훼손에 해당할 정도로 저작물의 내용, 형식
및 제호의 동일성을 변경하여서는 안 됩니다.
5. 보증의 부인 및 책임의 제한
당사자간에 서면에 의하여 달리 합의되지 않는 한, 이용허락자는
저작물을 있는 그대로 제공하며 일체의 보증이나 담보책임을
부담하지 않습니다.
법이 달리 정하는 경우를 제외하고, 이용허락자는, 본
이용허락이나 저작물의 이용으로부터 야기되는 손해에 대하여
책임을 부담하지 않습니다.
6. 이용허락의 종료
본 이용허락 및 이에 의하여 부여되는 권리는 귀하가 본
이용허락의 조건을 위반하는 경우에 자동적으로 종료됩니다.
그러나 본 이용허락에 의하여 귀하로부터 2차적 저작물,
편집저작물, 데이터베이스를 수령한 개인이나 단체에 대해서는,
본 이용허락을 완전히 준수하는 한, 이용허락이 종료되지
않습니다. 제1조, 제2조, 제5조 내지 제8조는 본 이용허락이
종료한 후에도 유효합니다.
이용허락의 종료에 관한 이러한 제한이 적용되는 것을
제외하고는, 본 이용허락에 의하여 허여되는 허락은 저작물의
존속기간동안 유효합니다. 그러나 이용허락자는 언제든지 본
이용허락과 다른 조건으로 저작물에 대하여 이용허락하거나
저작물의 배포를 중단시킬 수 있는 권리를 가집니다. 단
이용허락자가 이와 같은 권리를 행사하여도 본 이용허락(또는 본
이용허락의 조건에 따라 허여되었거나 허여될 것이 요구되는
기타의 이용허락)이 철회되는 것은 아니며, 본 이용허락은, 본
이용허락의 종료규정에 의하여 종료되지 않는 한, 계속하여
완전히 유효합니다.
7. 기타
귀하가 저작물, 편집저작물, 데이터베이스를 배포 또는 전송하는
경우에는 언제든지, 이용허락자는, 배포 또는 전송받는 자에게,
본 이용허락에 의하여 귀하에게 허여된 이용허락과 동일한
조건에 따라, 저작물에 대한 이용허락을 허여합니다.
귀하가 2차적 저작물을 배포 또는 전송하는 경우에는 언제든지,
이용허락자는, 배포 또는 전송받는 자에게, 본 이용허락에
의하여 귀하에게 허여된 이용허락과 동일한 조건에 따라,
원저작물에 대한 이용허락을 허여합니다.
본 이용허락의 어떠한 규정이 관련법에 의하여 무효이거나
집행할 수 없게 되는 경우, 이에 의하여 본 이용허락에서 무효나
집행할 수 없게 된 조건 외의 다른 조건의 유효성이나
집행가능성이 영향을 받지 않으며, 무효 및 집행할 수 없게 된
규정은, 이용허락 당사자에 의한 별도의 조치 없이, 유효 및
집행 가능한 것으로 하기 위하여 필요한 최소한의 한도에서
개정된 것으로 해석됩니다.
당사자의 서면에 의한 의사표시가 없는 한, 본 이용허락의 조건
또는 규정의 적용을 포기하거나, 위반행위에 대한 권리 주장을
하지 않기로 동의하였다고 간주되지 않습니다.
본 이용허락은 이에 의하여 이용허락된 저작물에 관하여
당사자간에 이루어진 모든 합의를 나타냅니다. 본 이용허락에
명시되지 않은 저작물에 관해서는 아무런 양해나 합의나 설명이
이루어진 것이 아닙니다. 이용허락자는 귀하가 어떠한
추가조항의 적용을 통지하여도 이에 구속받지 않습니다. 본
이용허락은 이용허락자와 귀하 상호간에 서면에 의한 합의에
의하지 않고서는 수정될 수 없습니다.
본 이용허락은 한국어에 의하여 제공되며, 본 이용허락의
영문판은 한국어판을 해석하는 자료가 되는 것에 불과하며
한국어판과 영문판이 일치하지 않는 경우에는 한국어판이
우선합니다.
8. 준거법
본 이용허락은 한국법에 의하여 규율되며 이에 근거하여
해석됩니다.
‘크리에이티브 커먼즈(Creative Commons)’ 및 ‘크리에이티브
커먼즈 코리아(Creative Commons Korea)’는 본 이용허락의
당사자가 아니며 저작물에 대하여 어떠한 보증도 하지 않습니다.
‘크리에이티브 커먼즈’ 및 ‘크리에이티브 커먼즈 코리아’는
이용허락과 관련하여 발생하는 어떠한 손해에 대해서도 귀하나
기타의 모든 당사자들에게 책임을 부담하지 않습니다. 그러나
‘크리에이티브 커먼즈’ 및 ‘크리에이티브 커먼즈 코리아’가
스스로를 이용허락자라고 명시한 경우에는 이용허락자로서의
권리 및 의무를 가집니다.
저작물이 일반이용허락(CCPL)에 따라 이용허락 되었다는 것을
일반 공중에게 표시하기 위한 목적을 제외하고는, 어느
당사자도, ‘크리에이티브 커먼즈’ 및 ‘크리에이티브 커먼즈
코리아’의 서면에 의한 사전 허락이 없이는, ‘크리에이티브
커먼즈’ 및 ‘크리에이티브 커먼즈 코리아’라는 상표나 이와
관련되는 상표, 로고를 이용할 수 없습니다. 허락을 받아 이러한
상표 등을 이용하는 경우, 웹사이트에서 공표되거나 기타 요청에
따라서 제공되는 ‘크리에이티브 커먼즈’ 및 ‘크리에이티브
커먼즈 코리아’의 상표이용지침을 준수하여야 합니다.
‘크리에이티브 커먼즈’ 및 ‘크리에이티브 커먼즈 코리아’는
https://creativecommons.org
및
http://creativecommons.or.kr
에서 접속할 수 있습니다.

winkNLP 2.4.0. https://github.com/winkjs/wink-nlp/tree/c2fa2f1554a64de12dd76421cb6199ded1b6b062
                           The MIT License

Copyright (c) 2017-25  GRAYPE Systems Private Limited

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

wink-eng-lite-web-model 1.8.1. https://github.com/winkjs/wink-eng-lite-web-model/tree/449d7c8e5ad157de09ff28b156d10fc9f2460d8e
                           The MIT License

Copyright (c) 2017-20  GRAYPE Systems Private Limited

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Universal Dependencies annotations for role ranking

The separate [role trainer](../scripts/train-roles.mjs) extracts part-of-speech context and maps dependency annotations to five roles. It trains an averaged perceptron on the training partitions, quantizes its weights and evaluates the development and test partitions separately. The shipped [role data](../src/v4/roleData.ts) consists of those weights. Source sentences and original annotations are absent from the plugin. The annotation sources use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with the original acknowledgments and prior changes recorded at the following revisions.

* [UD_Korean-Kaist](https://github.com/UniversalDependencies/UD_Korean-Kaist/blob/74e5160f7665478efca4f779560c6b6cb7e3c16f/README.md) derives from the KAIST Tree-Tagging Corpus. Credit goes to Jayeol Chun, Na-Rae Han, Jena D. Hwang and Jinho D. Choi, with Key-Sun Choi credited for the original treebank. See [Chun et al., LREC 2018](https://aclanthology.org/L18-1347/).
* [UD_Korean-GSD](https://github.com/UniversalDependencies/UD_Korean-GSD/blob/e2f8773ea4c778157621e977155c8cf9c2298fc5/README.md) credits Ryan McDonald, Joakim Nivre, Daniel Zeman and the Korean treebank authors above. Original contributors include Adam LaMontagne, Milan Souček, Timo Järvinen and Alessandra Radici. See [McDonald et al., ACL 2013](https://aclanthology.org/P13-2017/) and [Chun et al., LREC 2018](https://aclanthology.org/L18-1347/). The source distinguishes rights in the annotations from rights in the underlying text.
* [UD_English-EWT](https://github.com/UniversalDependencies/UD_English-EWT/blob/491be069d36e378f67c29f183699eea88308ea42/README.md) credits its treebank contributors and identifies the annotations as © 2013–2021 The Board of Trustees of The Leland Stanford Junior University. The original [English Web Treebank](https://catalog.ldc.upenn.edu/LDC2012T13) has separate text rights.
*/
export { createKorean, createEnglish } from '../../../build/linguistic/engines.js';
