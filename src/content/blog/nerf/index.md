---
title: "NeRF (Neural Radiance Field)"
slug: "nerf"
date: "2026-12-02"
createdAt: "2026-12-02T10:17:34+09:00"
category: "Reconstruction"
tags:
  - NeRF
  - Novel View Synthesis
  - Volume Rendering
  - Camera Pose
summary: "여러 시점의 사진에서 밀도와 색을 학습하고 새 시점의 화면을 합성하는 과정. 볼륨 렌더링, 실제 촬영 예시와 후속 연구, Nerfstudio 실행 예시."
---

**NeRF**(Neural Radiance Field)는 여러 위치에서 찍은 사진으로 장면의 **밀도와 색을 나타내는 함수**를 학습한다. 새 위치에서 화면을 그릴 때 픽셀마다 장면으로 광선을 보내고, 그 광선 위에서 만난 밀도와 색을 합성한다. 2020년 원 논문은 장면 하나를 다층 신경망 하나로 표현했다. [Mildenhall 외, ECCV 2020][nerf-paper] · [저자 시연][nerf-demo]

## 입력 데이터

| 항목 | 역할 |
| --- | --- |
| **RGB 이미지** | 학습에서 맞출 픽셀 색. 같은 표면을 여러 위치에서 촬영 |
| **카메라 내부 파라미터** | 초점거리와 주점을 이용해 각 픽셀에 해당하는 광선의 방향 계산 |
| **이미지별 카메라 자세** | 광선의 시작점과 방향을 공통 장면 좌표계로 변환 |
| **깊이·오도메트리** | 선택 입력. 지원하는 구현에서 깊이를 제약하거나 카메라 자세를 추정하는 데 사용 |

- **촬영**. 대상 주변을 이동하며 앞·측면·높이가 다른 시점을 확보한다. 좁은 직선 경로에서 비슷한 사진을 많이 찍으면 그 방향의 관측이 촘촘해진다. 측면과 뒤쪽의 복원에는 해당 표면이 실제로 보이는 사진이 필요하다.
- **자세 추정**. 일반 사진은 COLMAP의 SfM으로 프레임별 위치와 방향을 구한다. 합성 데이터에서는 렌더링에 사용한 카메라 자세를 불러온다. 촬영한 영상만 있다면 프레임 추출과 자세 추정부터 진행한다.
- **평가 시점**. 일부 카메라를 학습에서 빼고 원본과 렌더링을 비교한다. 학습 프레임 바로 사이에서 보간하는 시험과 경로에서 벗어난 시점을 시험하면 촬영 범위의 한계를 더 잘 드러낼 수 있다. [원 논문 데이터셋·평가 §6][nerf-results] · [Nerfstudio 데이터 준비][data] · [SfM 글][sfm-blog]

## 장면을 나타내는 함수

| 입력·출력 | 의미 |
| --- | --- |
| **위치 `x = (x, y, z)`** | 장면 안에서 질의할 좌표 |
| **방향 `d`** | 위치를 관측하는 방향. 같은 위치의 색이 각도에 따라 달라지도록 사용 |
| **체적 밀도 `σ(x)`** | 광선이 그 위치 부근을 통과하면서 얼마나 가려지는지 결정 |
| **색 `c(x, d)`** | 해당 위치와 관측 방향의 RGB 성분 |

원본 NeRF는 3D 위치를 신경망에 넣어 밀도와 특징 벡터를 만든다. 특징 벡터에 관측 방향을 결합해 색을 출력한다. **밀도는 위치에 따라**, **색은 위치와 방향에 따라** 달라진다. 이 구조를 통해 반짝이는 물체를 볼 때 하이라이트의 위치와 세기가 시점에 따라 변할 수 있다. [원 논문 §3 및 부록 A][nerf-field]

**위치 인코딩(Positional Encoding)**. 공간 좌표와 방향에 여러 주파수의 사인·코사인 값을 계산해서 신경망에 넣는다. 원 논문의 비교에서는 이 인코딩을 빼면 가는 경계와 세밀한 텍스처가 더 흐리게 표현됐다. [원 논문 §5.1과 그림 4][nerf-training]

## 볼륨 렌더링

<figure class="post-figure">

![NeRF 원 논문의 도식. 광선 위 샘플의 위치와 방향을 신경망에 넣어 색과 밀도를 얻고, 색을 합성해 촬영 영상과 비교한다.](./nerf-rendering.webp)

<figcaption>광선의 샘플 좌표와 방향이 왼쪽에서 들어온다. 가운데는 신경망이 예측한 밀도·색과 광선에 따른 밀도의 변화, 오른쪽은 합성한 픽셀과 실제 픽셀의 차이를 보여준다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=2">Mildenhall 외, Communications of the ACM, 그림 2</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

1. **광선 계산**. 픽셀 좌표와 카메라 파라미터에서 광선 방향을 구하고, 카메라 자세로 장면 좌표계에 옮긴다. 카메라 중심 `o`에서 방향 `d`로 뻗는 광선은 `r(t) = o + t·d`다.
2. **표본 추출**. 광선의 가까운 경계와 먼 경계 사이에서 점을 뽑아 신경망에 넣는다. 점마다 색 `cᵢ`와 밀도 `σᵢ`가 나온다.
3. **투과율과 색 합성**. 샘플 구간 길이 `Δᵢ`와 밀도를 곱해 그 구간의 불투명도를 계산한다. 앞쪽에서 가려지고 남은 비율이 투과율 `Tᵢ`다. 각 샘플의 색에 `Tᵢ × αᵢ`를 곱해 더한다. [원 논문 §4][nerf-render]

```text
αᵢ = 1 − exp(−σᵢ × Δᵢ)
Tᵢ = exp(−Σ 앞쪽 샘플의 σⱼ × Δⱼ)
wᵢ = Tᵢ × αᵢ
픽셀 색 = Σ(wᵢ × cᵢ) + 배경에 남은 비율 × 배경색
```

예를 들어 밀도 `σ = 4 m⁻¹`인 구간을 `0.10 m`만큼 통과하면 불투명도는 약 0.33이다. 같은 밀도에서 `0.20 m`를 통과하면 약 0.55가 된다. 구간 길이와 밀도를 함께 계산해야, 샘플 간격이 달라져도 가려지는 정도를 일관되게 표현할 수 있다. [원 논문 §4][nerf-render]

## 학습과 새 시점 합성

- **광선 배치**. 학습 이미지에서 픽셀을 뽑아 여러 광선을 한 배치로 렌더링한다.
- **RGB 손실**. 합성한 픽셀 색과 촬영 이미지의 픽셀 색 사이의 제곱 오차를 줄인다. 렌더링 연산을 미분할 수 있어 오차에서 신경망 가중치까지 역전파한다. 여러 카메라에서 같은 곳을 관측하면 하나의 3D 장면 함수가 그 이미지들을 함께 설명해야 한다.
- **계층적 샘플링**. 원 논문은 광선마다 먼저 64개 위치에서 가중치를 계산했다. 그 가중치에 따라 128개 위치를 추가로 뽑았다. 두 표본을 합쳐 미세 모델에서 다시 렌더링한다. 표면에 기여할 가능성이 큰 구간을 더 촘촘하게 보는 방식이다.
- **추론**. 학습한 신경망을 고정하고 새 카메라의 광선을 렌더링한다. 새 시점 한 장이나, 카메라 경로를 따라 이동하는 영상을 만들 수 있다. [원 논문 §5 및 부록 A][nerf-training]

## 결과와 품질 확인

| 결과 | 확인할 내용 |
| --- | --- |
| **RGB 렌더링** | 학습에서 뺀 시점의 원본과 비교. 가는 선, 물체 경계, 표면의 반사가 유지되는지 확인 |
| **깊이 영상** | 광선 위 가중치가 실린 깊이를 집계. 앞뒤 표면이 둘 다 기여하면 평균 깊이가 실제 표면 사이에 생길 수 있음 |
| **3D 점군·메시** | 여러 시점의 깊이를 융합하거나 학습 표현에서 표면을 추출. 실측 LiDAR 등과 정렬해 거리나 표면 정확도 확인 |
| **학습 모델** | 장면 함수와 파라미터를 체크포인트로 저장. 같은 모델에 다른 카메라 경로를 적용할 수 있음 |

### 원 논문의 합성 장면

물리 기반 렌더러로 만든 물체 8개를 사용했다. 각 장면에서 카메라 자세가 알려진 `800 × 800` 이미지 100장으로 학습하고, 별도의 200장으로 평가했다. 얇은 밧줄과 금속 격자처럼 작고 반복되는 구조를 보면 렌더링이 얼마나 세부를 유지하는지 비교할 수 있다. [원 논문 §6.1][nerf-results]

<figure class="post-figure">

![Ship, Lego, Microphone, Materials 합성 장면에서 원본 테스트 영상과 NeRF, LLFF, SRN, Neural Volumes 결과를 비교한 그림.](./nerf-synthetic-results.webp)

<figcaption>왼쪽은 물체 전체, 오른쪽은 같은 테스트 시점의 확대 비교다. 확대 열은 기준 렌더링, NeRF, LLFF, SRN, Neural Volumes 순이다. 배의 밧줄과 마이크 철망에서 차이를 볼 수 있다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=5">Mildenhall 외, Communications of the ACM, 그림 5</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

### 실제 촬영 장면

실사 쪽은 카메라가 주로 앞을 향한 상태에서 촬영한 영상이다. 아래 그림은 학습에 사용하지 않은 시점에서 식물 잎, 공룡 모형의 갈비뼈, 난간이 얼마나 일관되게 그려지는지 비교한다. [원 논문 §6.1–6.2][nerf-results]

<figure class="post-figure">

![실제로 촬영한 Fern, T-Rex, Orchid 장면. 실제 테스트 사진과 NeRF, LLFF, SRN의 확대 결과를 나란히 비교한다.](./nerf-real-results.webp)

<figcaption>확대 열은 실제 테스트 사진, NeRF, LLFF, SRN 순이다. Fern에서는 잎 사이 배경, T-Rex에서는 갈비뼈와 뒤쪽 난간의 분리를 비교할 수 있다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=6">Mildenhall 외, Communications of the ACM, 그림 6</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

원 논문 표 1에서 NeRF의 평균 PSNR은 위 합성 데이터에서 **31.01 dB**, 전방 지향 실사 데이터에서 **26.50 dB**였다. 실사에서 NeRF는 LLFF보다 PSNR이 높았고, LPIPS는 LLFF가 더 낮았다. 장면 종류와 평가 지표에 따라 읽어야 할 차이가 달라진다. [원 논문 표 1][nerf-table]

### 실패 형태

- **시점 범위**. 촬영하지 않은 뒷면이나 가려진 구역은 영상 손실에서 직접 관측되지 않는다. 그쪽에서 보면 빈 공간, 두꺼워진 표면, 떠 있는 밀도가 드러날 수 있다.
- **자세 오차**. 같은 모서리가 서로 다른 3D 위치에 놓이도록 카메라 자세가 어긋나면 경계가 번지고, 위치에 따라 이중으로 나타날 수 있다. 샘플 수를 늘리기 전에 프레임의 상대 자세와 렌즈 보정을 확인한다.
- **동적 장면**. 촬영 중 사람이나 물체가 움직이면 하나의 정적 장면 함수로는 여러 관측을 동시에 설명하기 어렵다. 마스크로 해당 관측을 제외하거나 동작을 모델링하는 방법을 사용한다.
- **평가 기준**. PSNR·SSIM·LPIPS는 화면을 비교하는 지표다. 구조물의 깊이·폭을 확인하려면 깊이 오차나 기준 점군과의 표면 거리도 비교한다. [원 논문 §6][nerf-results] · [Nerfstudio 형상 내보내기][export]

## 후속 연구

| 연구 | 다루는 문제와 접근 |
| --- | --- |
| **Mip-NeRF · ICCV 2021** | 픽셀이 장면에서 차지하는 면적을 고려한다. 광선을 원뿔로 보고 구간별 부피에 걸쳐 특징을 집계해 크기가 바뀔 때 앨리어싱을 줄인다. [논문과 시연][mip] |
| **Mip-NeRF 360 · CVPR 2022** | 배경이 먼 실외 장면에서 주변 공간을 유한 범위로 압축하는 좌표 변환과 제안 샘플링을 적용한다. [실내·실외 장면 비교][mip360] |
| **Instant-NGP · SIGGRAPH 2022** | 다중 해상도 해시 테이블에서 특징을 보간해 작은 신경망으로 색·밀도를 계산한다. 입력 표현과 GPU 구현을 개선해 학습과 렌더링을 가속한다. [논문과 구현][ngp] |
| **Zip-NeRF · ICCV 2023** | 해시 격자의 빠른 특징 조회와 픽셀 영역을 고려한 샘플링을 결합한다. 확대와 이동 중 얇은 구조물이 깜박이는 현상에 초점을 맞춘다. [비교 영상][zipnerf] |

3D Gaussian Splatting도 여러 시점의 RGB로 장면을 학습한다. NeRF는 광선 위에서 밀도와 색의 함수를 질의한다. 3DGS는 가우시안을 화면에 투영해 깊이 순으로 합성한다. [3D Gaussian Splatting 글][gs-blog]

## Nerfstudio 실행 예시

Nerfstudio가 설치된 환경에서 이미지 폴더를 준비한다. 예시는 COLMAP으로 카메라 자세를 추정한 뒤 **Nerfacto**로 학습한다. Nerfacto는 실내·실외 촬영 데이터를 위한 Nerfstudio의 NeRF 계열 구현이다. [Nerfstudio 입력 안내][data] · [Nerfacto 구성][nerfacto]

```bash
ns-process-data images --data ./photos --output-dir ./nerf-data
ns-train nerfacto --data ./nerf-data
```

- **입력 확인**. 처리 결과의 `transforms.json`에 프레임별 카메라 자세가 기록된다. Nerfstudio는 OpenGL/Blender 카메라 축을 사용한다. COLMAP에서 추정한 자세를 직접 가져올 때 세계→카메라 변환과 카메라→세계 변환, 축 방향을 확인한다. [좌표계·데이터 형식][conventions]
- **뷰어 확인**. `ns-train`이 띄우는 뷰어에서 촬영 카메라 위치와 새 시점 렌더링을 함께 본다. 원하는 카메라 경로를 저장하고 `ns-render`로 영상을 내보낼 수 있다. [첫 학습과 카메라 경로][nerf-start]
- **공개 예제**. 원 논문 프로젝트의 반사 시연은 카메라 위치를 고정하고 색 계산에 쓰는 관측 방향을 바꾼다. SNeRG 후속 연구의 웹 뷰어에서는 실촬영 장면의 시점을 직접 이동할 수 있다. [원 논문 영상·데이터][nerf-demo] · [SNeRG 실시간 뷰어][snerg] · [Nerfstudio 학습 예제][nerf-start]

[nerf-paper]: https://arxiv.org/abs/2003.08934
[nerf-demo]: https://www.matthewtancik.com/nerf
[nerf-field]: https://arxiv.org/html/2003.08934#S3
[nerf-render]: https://arxiv.org/html/2003.08934#S4
[nerf-training]: https://arxiv.org/html/2003.08934#S5
[nerf-results]: https://arxiv.org/html/2003.08934#S6
[nerf-table]: https://arxiv.org/html/2003.08934#S6.T1
[data]: https://docs.nerf.studio/quickstart/custom_dataset.html
[conventions]: https://docs.nerf.studio/quickstart/data_conventions.html
[nerf-start]: https://docs.nerf.studio/quickstart/first_nerf.html
[export]: https://docs.nerf.studio/quickstart/export_geometry.html
[nerfacto]: https://docs.nerf.studio/nerfology/methods/nerfacto.html
[mip]: https://jonbarron.info/mipnerf/
[mip360]: https://jonbarron.info/mipnerf360/
[ngp]: https://nvlabs.github.io/instant-ngp/
[zipnerf]: https://jonbarron.info/zipnerf/
[snerg]: https://phog.github.io/snerg/
[sfm-blog]: https://yoojuno.github.io/blog/structure-from-motion/
[gs-blog]: https://yoojuno.github.io/blog/gaussian-splatting/
