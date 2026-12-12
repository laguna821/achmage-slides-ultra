# 기본 배경 제작 기록

2.0에서는 네 테마가 각각 하나의 사진이나 재질 이미지를 사용한다. 아래 원본은 GPT Image 내장 도구로 한 장씩 새로 생성했다. 같은 해상도로 WebP 0.93을 사용해 저장했다. 표시할 문구, 학교 표식, 도형 라벨은 이미지에 들어 있지 않다. 한림은 가상의 건축 장면이다.

| 테마 | 내장 배경 | 강도 | 표지 워시 | 본문 워시 |
|---|---|---:|---:|---:|
| Signature | 호수와 산안개 · `src/assets/scenes/signature.webp` | 95% | 30% | 55% |
| Hallym | 유리와 콘크리트 · `src/assets/scenes/hallym.webp` | 90% | 40% | 60% |
| Energy Spectrum | 광학 유리 · `src/assets/scenes/spectrum.webp` | 100% | 15% | 50% |
| Energy Bloom | 투명한 주홍색 곡면 · `src/assets/scenes/bloom.webp` | 95% | 20% | 55% |

## 같은 원본의 다섯 가지 쓰임

Raw5의 등록 이미지 처리 기법을 가져왔다. 테마마다 이미지 한 장을 CSS 변수에 바인딩한다. 배치와 글자 측정은 텍스트와 표, SVG가 담당한다. 사진은 계산된 지면 뒤에서만 그린다. 프리셋 선택에 따라 글자와 바탕색이 함께 바뀐다.

- **Blend** 표지와 간지는 제목이 있는 왼쪽을 페이지 색으로 보호한다. 오른쪽에 원본의 깊이를 남긴다.
- **Wash** 긴 글은 전면을 덮는 사진에 페이지 색을 섞고, 글이 시작되는 쪽에 한 겹 더 입힌다.
- **Tone** 질문, 대조, 결론은 사진의 위치와 채도를 바꿔 일반 본문과 구분한다.
- **Material** 카드 바깥의 사진을 더 진하게 두고, 짧은 목록의 강조 카드에 같은 사진을 방향 마스크로 넣는다.
- **Data** 표, 차트, 코드와 도식도 같은 배경을 쓴다. 글자와 선이 있는 면을 한 번 더 보호한다.

이미지 강도는 사진 자체의 불투명도다. 두 워시는 색을 더 입히는 정도다. 본문은 기본 보호막 위에 추가 워시를 올리므로 0에서도 기본 대비를 남긴다. 프리셋에 따라 세 값을 따로 기억한다. 명암 강제 선택과 배경 켜기는 모든 프리셋에 적용한다. 복원하면 현재 프리셋 사진과 세 값이 초기화되고 자동 명암을 쓴다.

## 생성에 사용한 전체 프롬프트

### signature

Use case: productivity-visual. A single new fine-art background plate for a sophisticated Korean 1920 × 1080 editorial presentation. Full bleed, landscape 16:9 widescreen, natural cropping. The left 58% and central region are atmospheric negative space, calm, low contrast, and completely clear for type added later. The distinctive detail lives along the right side from 65% to the edge, with exquisite material and light and off-frame continuation, legible even as a thin edge crop. No typography anywhere, letters, signage, icons, logos, symbols, people, watermarks, ornamental repeating patterns, borders, UI, or mockup. Quiet documentary landscape photograph at first light, looking across a vast calm mountain reservoir in Korea from high above. A dark teal pine-covered promontory descends obliquely from the far right into still slate blue water. Thin silvery mist clings to the treeline at the waterline, ripples catch one soft blade of dawn light. The left fades to almost featureless cool pale blue fog and water. Profound silence, layered atmosphere, precise fine film grain. Restrained archival color and a beautiful asymmetrical composition. No buildings, boats, or sun disc.

### hallym

Use case: productivity-visual. A single new fine-art background plate for a sophisticated Korean 1920 × 1080 editorial presentation. Full bleed, landscape 16:9 widescreen, natural cropping. The left 58% and central region are atmospheric negative space, calm, low contrast, and completely clear for type added later. The distinctive detail lives along the right side from 65% to the edge, with exquisite material and light and off-frame continuation, legible even as a thin edge crop. No typography anywhere, letters, signage, icons, logos, symbols, people, watermarks, ornamental repeating patterns, borders, UI, or mockup. Architectural photograph, cropped intimate detail looking obliquely up through a Korean modernist university library atrium. A crisp cantilevered slab of warm off-white board-formed concrete, deep ultramarine glass inset beneath it, one beautiful thin strip of reflected turquoise daylight grazing a bevel, strong geometry and real construction details on the far right. The left is almost featureless vast pale blue sky, soft cool shadow. Institutional gravity but bright and optimistic, premium architectural journal shot using a tilt-shift lens. No identifiable campus, brand or crest, no generic facade grid, no flags.

### spectrum

Use case: productivity-visual. A single new fine-art background plate for a sophisticated Korean 1920 × 1080 editorial presentation. Full bleed, landscape 16:9 widescreen, natural cropping. The left 58% and central region are atmospheric negative space, calm, low contrast, and completely clear for type added later. The distinctive detail lives along the right side from 65% to the edge, with exquisite material and light and off-frame continuation, legible even as a thin edge crop. No typography anywhere, letters, signage, icons, logos, symbols, people, watermarks, ornamental repeating patterns, borders, UI, or mockup. A macro optical photograph with experimental computational art direction. A single extraordinary massive, sharply sliced piece of fluted translucent optical glass sweeps in from the lower right, turning with palpable speed into a taut curving fold near the upper right, its polished edge catching electricity-blue and one almost white cyan glint. Light refracts through the material creating an unexpected violet caustic pool in deep midnight indigo. Cool ink blue on the left. Exquisite, sculptural, potential energy held in stillness. Rich but limited cool colors, no loop, no neon tubes, no rainbow, no waves of thin lines, no floating small objects.

### bloom

Use case: productivity-visual. A single new fine-art background plate for a sophisticated Korean 1920 × 1080 editorial presentation. Full bleed, landscape 16:9 widescreen, natural cropping. The left 58% and central region are atmospheric negative space, calm, low contrast, and completely clear for type added later. The distinctive detail lives along the right side from 65% to the edge, with exquisite material and light and off-frame continuation, legible even as a thin edge crop. No typography anywhere, letters, signage, icons, logos, symbols, people, watermarks, ornamental repeating patterns, borders, UI, or mockup. An extreme close-up photographic light study of a single gravity-defying folded sheet of translucent, finely frosted vermilion resin curling in from the upper right. The steep curved lip catches a narrow line of golden peach sunlight. Intense raspberry-red and orange light seem to travel through the fold, scattering a delicate glowing pink caustic onto a warm ivory ground. Unusual severe asymmetrical crop, like a premium experimental exhibition photograph of a kinetic material suspended at the instant before release. Left is a warm barely blushed creamy white. Bold and tactile, uncluttered. No actual petals, flowers, ribbons, spheres, or symmetry.
