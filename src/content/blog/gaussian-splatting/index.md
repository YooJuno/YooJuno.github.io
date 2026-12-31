---
title: "3D Gaussian Splatting"
slug: "gaussian-splatting"
date: "2026-12-02"
createdAt: "2026-12-02T09:15:49+09:00"
category: "Reconstruction"
tags:
  - Gaussian Splatting
  - 3D Reconstruction
  - Camera
  - LiDAR
summary: "3D 가우시안의 공분산과 화면 투영, 알파 합성, 학습 중 복제와 분할. 렌더링한 색과 깊이의 평가 기준."
updated: "2026-12-31"
---

**3D Gaussian Splatting**은 [SfM으로 복원한 카메라 자세와 3D 점](/blog/structure-from-motion/)을 바탕으로 장면을 가우시안의 집합으로 표현한다. 각 가우시안의 위치, 크기, 회전, 불투명도와 색을 학습하고 화면에 투영해 새로운 시점의 영상을 렌더링한다. [원 논문과 데모][3dgs]

<figure class="post-figure">

![차량 측면의 렌더링, 환기구 확대, 크기를 줄여 드러낸 납작하고 길쭉한 가우시안 배열.](./learned-gaussians.png)

<figcaption>왼쪽은 렌더링, 가운데는 환기구 확대, 오른쪽은 가우시안 크기를 줄여 개별 모양을 드러낸 시각화. <a href="https://arxiv.org/html/2308.04079#S4.F3">Kerbl 외, 2023, 그림 3</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<div id="점-하나가-화면에서-차지하는-면적" class="post-heading-anchor" aria-hidden="true"></div>

## 가우시안의 모양과 투영

환기구의 가로 날개처럼 폭이 좁고 긴 구조에서는 가로축을 따라 길게 늘어난 가우시안이 날개의 경계와 빈틈을 동시에 보존한다.

회전 행렬 `R`과 세 축의 크기를 담은 대각 행렬 `S`로 공분산 `Σ = R S Sᵀ Rᵀ`를 구성한다. 축별 크기가 다르면 카메라의 관측 방향에 따라 화면에 투영되는 타원의 장축과 단축이 달라진다. [가우시안 표현][3dgs-representation]

처음에는 [COLMAP][colmap]에서 얻은 희소 점들이 중심이 된다. 학습이 진행되면 중심 자체도 움직인다. 보는 각도에 따라 달라지는 색은 구면조화함수(SH) 계수로 저장한다. 이 때문에 [학습 결과의 PLY 파일][3dgs-ply]을 일반 점군 뷰어에서 열면 중심만 보여서 원래 렌더링과 전혀 다른 모양이 나올 수 있다.

<figure class="post-figure">

![원본과 비등방성 가우시안, 등방성 가우시안으로 복원한 잎과 자동차 바퀴](./anisotropy.jpg)

<figcaption>세 장씩 원본, 축별 크기를 학습한 결과, 모든 축의 크기를 같게 둔 결과다. 등방성으로 제한하면 나뭇잎 사이의 틈과 바퀴의 구멍이 흐려진다. <a href="https://arxiv.org/pdf/2308.04079#page=11">Kerbl 외, 2023, 그림 10</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<div id="한-픽셀에-두-타원이-겹치면" class="post-heading-anchor" aria-hidden="true"></div>

## 알파 합성

[NeRF](/blog/nerf/)에서는 카메라에서 뻗어 나간 광선을 따라 여러 위치의 색과 밀도를 구했다. 3DGS는 반대 방향에서 계산을 시작한다. 먼저 가우시안들을 화면으로 투영하고, 픽셀마다 어떤 타원이 겹치는지 찾는다. 화면을 작은 타일로 나누고 타일에 들어온 후보들을 깊이 순으로 정렬하면 각 픽셀에서 볼 대상을 줄일 수 있다. [원 논문 렌더링 과정][3dgs-paper]

한 픽셀에서 앞쪽 가우시안의 불투명도를 0.6, 뒤쪽의 불투명도를 0.5로 두면 각 색의 기여도는 다음과 같다.

<figure class="post-figure">

![갈색 앞 가우시안과 녹색 뒤 가우시안. 합성 결과에서는 뒤쪽 가우시안의 일부가 앞쪽에 가려진다.](./alpha-compositing.png)

<figcaption>한 픽셀의 앞 타원 알파가 0.6, 뒤 타원 알파가 0.5일 때 색 기여는 앞 0.6, 뒤 (1 − 0.6) × 0.5 = 0.2, 배경 0.2다.</figcaption>
</figure>

앞쪽에서 이미 60%를 채웠으므로 뒤쪽에는 40%가 남는다. 뒤 타원은 그중 절반을 채운다. 앞의 갈색이 60%, 뒤의 초록색이 20%, 배경이 20%다. 두 타원의 순서를 바꾸면 초록색 50%, 갈색 30%, 배경 20%가 된다. 같은 점 두 개를 가지고도 어느 쪽을 먼저 그리는지에 따라 색이 달라진다.

<div id="사진에-맞춰-모양을-바꾸는-과정" class="post-heading-anchor" aria-hidden="true"></div>

## 복제와 분할

학습 영상의 카메라 자세에서 렌더링한 색과 실제 픽셀을 비교한다. 원 논문의 손실 함수는 `0.8 × L1 + 0.2 × D-SSIM`이다.

오차가 줄어드는 방향으로 위치와 모양, 색과 불투명도를 조금씩 바꾼다. 가우시안 개수도 달라진다. 화면상 위치를 조금만 움직여도 학습 오차가 크게 변하는 곳에서 작은 가우시안은 복제하고, 너무 큰 가우시안은 더 작은 여러 개로 나눈다. 기여가 거의 없는 가우시안은 제거한다. [공식 학습 코드][3dgs-train]

<figure class="post-figure post-figure--diagram">

![작은 가우시안의 복제와 큰 가우시안의 분할 과정](./split-clone.png)

<figcaption>위쪽은 작은 가우시안을 복제해 비어 있는 영역을 채운다. 아래쪽은 경계 밖까지 퍼진 큰 가우시안을 분할해 윤곽에 맞춘다. <a href="https://arxiv.org/pdf/2308.04079#page=6">Kerbl 외, 2023, 그림 4</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

아래 실험은 가우시안 수를 늘리는 두 연산 중 하나씩을 제외한 결과다. [Mip-Splatting 웹 뷰어][mip-viewer]에서는 카메라를 이동하며 가는 구조물의 윤곽을 확인할 수 있다.

<figure class="post-figure post-figure--diagram">

![분할을 생략한 결과와 복제를 생략한 결과, 두 연산을 모두 적용한 자전거 렌더링](./bicycle.jpg)

<figcaption>같은 장면을 5,000회 학습했다. 분할을 생략한 첫 행에서는 수풀의 색이 핸들 주변까지 번진다. 복제를 생략한 둘째 행에서는 앞바퀴의 일부가 끊긴다. 마지막 행은 두 연산을 모두 적용한 결과다. <a href="https://arxiv.org/pdf/2308.04079#page=10">Kerbl 외, 2023, 그림 8</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<div id="사진처럼-보이는-벽은-실제로-몇-m-앞일까" class="post-heading-anchor" aria-hidden="true"></div>

## 기대 깊이와 표면 오차

앞뒤 두 타원이 카메라로부터 각각 2 m와 4 m 깊이에 있다고 하자. [gsplat의 기대 깊이][gsplat]는 픽셀 기여도를 가중치로 삼아 깊이를 평균한다. 앞서 구한 0.6과 0.2를 넣어 보면 다음과 같다.

```text
기대 깊이 = (0.6 × 2 + 0.2 × 4) / (0.6 + 0.2)
          = 2.5 m
```

실제로 2.5 m 지점에는 아무것도 없을 수 있다. 로봇 앞에 장애물이 있는지 판단하려고 이 깊이를 그대로 쓴다면 첫 표면보다 50 cm 뒤로 잡는 셈이다.

[NBGS 논문 표 5][nbgs-results]에서도 화면의 색과 깊이를 따로 평가한 결과를 볼 수 있다. iPhone으로 촬영한 네 영상에서 두 방법의 평균 PSNR은 소수 둘째 자리까지 같았다. 같은 영상의 라이다 깊이와 비교하면 차이가 났다.

<div class="post-compact-table">

| 방법 | PSNR | Abs Rel | δ₁.₂₅ |
| --- | ---: | ---: | ---: |
| Mip-Splatting | 28.08 dB | 0.253 | 71.4% |
| NBGS | 28.08 dB | 0.214 | 72.5% |

</div>

Abs Rel은 깊이의 평균 절대 상대 오차다. δ₁.₂₅는 예측 깊이와 기준 깊이 중 큰 값이 작은 값의 1.25배 미만인 픽셀의 비율이다. PSNR이 같은 두 결과에서 깊이 오차는 0.039 차이가 난다.

표면 자체가 필요할 때는 [2DGS][2dgs-paper]처럼 여러 시점에서 구한 깊이를 3D 격자에 융합해 메시를 추출하거나, [GS-SDF][gs-sdf]처럼 영상에 맞춰 놓은 라이다 점으로 학습 중에 표면 위치를 제약하는 방법도 있다.

<div id="공식-코드로-비교하기" class="post-heading-anchor" aria-hidden="true"></div>

## 학습과 평가

공식 구현의 환경을 설치하고, `scene/images/`에 이미지, `scene/sparse/0/`에 COLMAP 희소 모델을 둔다. `--eval`로 일부 이미지를 학습에서 제외한다. `render.py`로 그 시점의 화면을 만들고 `metrics.py`로 원본 이미지와 비교한다. [공식 평가 절차][3dgs-eval-code]

```bash
python train.py -s ./scene -m ./output/scene --eval
python render.py -m ./output/scene
python metrics.py -m ./output/scene
```

위 절차는 학습에서 제외한 사진을 얼마나 비슷하게 그렸는지 평가한다. 표면을 비교하려면 센서 좌표계와 스케일을 먼저 맞춘 뒤 같은 위치의 라이다 점과 비교해야 한다. [직접 촬영한 사진 준비][3dgs-input] · [공개 모델과 실행 환경][3dgs-code]

[3dgs]: https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/
[3dgs-paper]: https://arxiv.org/html/2308.04079
[3dgs-representation]: https://arxiv.org/html/2308.04079#S4
[3dgs-code]: https://github.com/graphdeco-inria/gaussian-splatting
[3dgs-input]: https://github.com/graphdeco-inria/gaussian-splatting#processing-your-own-scenes
[3dgs-eval-code]: https://github.com/graphdeco-inria/gaussian-splatting#evaluation
[3dgs-train]: https://github.com/graphdeco-inria/gaussian-splatting/blob/main/train.py
[3dgs-ply]: https://github.com/graphdeco-inria/gaussian-splatting/blob/main/scene/gaussian_model.py
[colmap]: https://colmap.github.io/tutorial.html#structure-from-motion
[gsplat]: https://docs.gsplat.studio/main/apis/rasterization.html
[2dgs-paper]: https://arxiv.org/html/2403.17888#S6.SS1
[gs-sdf]: https://arxiv.org/abs/2503.10170
[mip-viewer]: https://niujinshuchong.github.io/mip-splatting/#real-time-interactive-viewer
[nbgs-results]: https://arxiv.org/html/2611.36925v1
