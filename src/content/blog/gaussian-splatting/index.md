---
title: "3DGS (3D Gaussian Splatting)"
slug: "gaussian-splatting"
date: "2026-12-02"
createdAt: "2026-12-02T09:15:49+09:00"
category: "Reconstruction"
tags:
  - Gaussian Splatting
  - 3D Reconstruction
  - Camera
  - LiDAR
summary: "점 사이의 빈틈을 어떻게 채우는지 환기구 사진으로 살펴본다. 두 타원이 겹친 픽셀의 색과 깊이를 계산하면 표면 위치가 달라지는 이유가 보인다."
updated: "2026-12-20"
---

여러 각도에서 찍은 사진으로 [카메라 위치와 3D 점](/blog/structure-from-motion/)을 복원하고 나면, 카메라를 사진 두 장 사이에 놓고 그곳에서 보일 풍경을 그려 볼 수 있다. 그런데 복원한 점을 그대로 화면에 찍으면 점 사이가 비어 있다. 얇은 잎 하나도 군데군데 구멍이 난 채로 보인다.

**3D Gaussian Splatting**(3DGS)는 각 점에 크기와 방향, 색, 불투명도를 부여한다. 멀리서 보면 수많은 점이 겹쳐 사진처럼 보이고, 가까이 들여다보면 표면을 따라 길거나 납작하게 놓인 타원체들이 보인다. 아래는 [원 논문][3dgs]에서 환기구의 가로 날개를 확대한 그림이다.

<figure class="post-figure">

![차량 측면의 렌더링, 환기구 확대, 크기를 줄여 드러낸 납작하고 길쭉한 가우시안 배열.](./learned-gaussians.png)

<figcaption>왼쪽은 렌더링, 가운데는 환기구 확대, 오른쪽은 가우시안 크기를 줄여 개별 모양을 드러낸 시각화. <a href="https://arxiv.org/html/2308.04079#S4.F3">Kerbl 외, 2023, 그림 3</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

오른쪽 그림은 각각이 보이도록 크기를 줄인 모습이다. 얇고 긴 날개 부분을 따라 비슷한 방향으로 길게 늘어난 요소들이 모여 있다. 왜 하나의 점에 방향까지 필요할까?

## 점 하나가 화면에서 차지하는 면적

환기구 모서리에 커다란 원을 그리면 위아래 틈까지 가린다. 작은 원을 촘촘히 찍으면 틈은 살릴 수 있지만 그만큼 많은 원이 필요하다. 가로로 긴 타원을 쓰면 날개 하나를 적은 수로 덮을 수 있다. 옆에서 볼 때는 그 타원의 가로폭도 달라져야 한다.

그래서 3차원 공간에서 세 축의 폭과 방향을 정한 뒤, 카메라 위치에 맞춰 화면에 투영한다. 중심에서 멀어질수록 영향이 부드럽게 줄어드는 분포가 **가우시안**이다. 회전 행렬 `R`과 세 축의 크기를 담은 대각 행렬 `S`로 공분산 `Σ = R S Sᵀ Rᵀ`를 표현하면, 폭과 방향을 따로 조절할 수 있다. [가우시안 표현][3dgs-representation]

처음에는 [COLMAP][colmap]에서 얻은 희소 점들이 중심이 된다. 학습이 진행되면 중심 자체도 움직인다. 보는 각도에 따라 달라지는 색은 구면조화함수(SH) 계수로 저장한다. 이 때문에 [학습 결과의 PLY 파일][3dgs-ply]을 일반 점군 뷰어에서 열면 중심만 보여서 원래 렌더링과 전혀 다른 모양이 나올 수 있다.

## 한 픽셀에 두 타원이 겹치면

[NeRF](/blog/nerf/)에서는 카메라에서 뻗어 나간 광선을 따라 여러 위치의 색과 밀도를 구했다. 3DGS는 반대 방향에서 계산을 시작한다. 먼저 가우시안들을 화면으로 투영하고, 픽셀마다 어떤 타원이 겹치는지 찾는다. 화면을 작은 타일로 나누고 타일에 들어온 후보들을 깊이 순으로 정렬하면 각 픽셀에서 볼 대상을 줄일 수 있다. [원 논문 렌더링 과정][3dgs-paper]

이제 같은 픽셀에 걸친 두 타원만 보자. 앞 타원의 중심에 가까워서 이 픽셀의 불투명도가 0.6이고, 뒤 타원은 0.5라고 하자.

<figure class="post-figure">

![갈색 앞 가우시안과 녹색 뒤 가우시안. 합성 결과에서는 뒤쪽 가우시안의 일부가 앞쪽에 가려진다.](./alpha-compositing.png)

<figcaption>한 픽셀의 앞 타원 알파가 0.6, 뒤 타원 알파가 0.5일 때 색 기여는 앞 0.6, 뒤 (1 − 0.6) × 0.5 = 0.2, 배경 0.2다.</figcaption>
</figure>

앞쪽에서 이미 60%를 채웠으므로 뒤쪽에는 40%가 남는다. 뒤 타원은 그중 절반을 채운다. 앞의 갈색이 60%, 뒤의 초록색이 20%, 배경이 20%다. 두 타원의 순서를 바꾸면 초록색 50%, 갈색 30%, 배경 20%가 된다. 같은 점 두 개를 가지고도 어느 쪽을 먼저 그리는지에 따라 색이 달라진다.

## 사진에 맞춰 모양을 바꾸는 과정

처음 뿌려 둔 가우시안으로 원본 사진과 같은 시점에서 한 장을 그린다. 예를 들어 환기구의 검은 틈이 회색으로 메워졌다면, 해당 픽셀의 색 차이와 주변 구조 차이가 학습 오차에 들어간다. 원 논문은 픽셀별 절대 차이 `L1`과 구조 차이 `D-SSIM`을 0.8 대 0.2로 합쳤다.

오차가 줄어드는 방향으로 위치와 모양, 색과 불투명도를 조금씩 바꾼다. 가우시안 개수도 달라진다. 화면상 위치를 조금만 움직여도 학습 오차가 크게 변하는 곳에서 작은 가우시안은 복제하고, 너무 큰 가우시안은 더 작은 여러 개로 나눈다. 기여가 거의 없는 가우시안은 제거한다. [공식 학습 코드][3dgs-train]

학습이 끝나면 같은 장면을 다른 시점에서 여러 번 그릴 수 있다. 직접 보려면 [Mip-Splatting의 웹 뷰어][mip-viewer]에서 카메라를 옆으로 움직인 다음 가는 무늬가 있는 곳을 확대해 보면 된다.

## 사진처럼 보이는 벽은 실제로 몇 m 앞일까

앞뒤 두 타원이 카메라로부터 각각 2 m와 4 m 깊이에 있다고 하자. [gsplat의 기대 깊이][gsplat]는 픽셀 기여도를 가중치로 삼아 깊이를 평균한다. 앞서 구한 0.6과 0.2를 넣어 보면 다음과 같다.

```text
기대 깊이 = (0.6 × 2 + 0.2 × 4) / (0.6 + 0.2)
          = 2.5 m
```

실제로 2.5 m 지점에는 아무것도 없을 수 있다. 로봇 앞에 장애물이 있는지 판단하려고 이 깊이를 그대로 쓴다면 첫 표면보다 50 cm 뒤로 잡는 셈이다.

[NBGS 논문 표 5][nbgs-results]에서도 화면의 색과 깊이를 따로 평가한 결과를 볼 수 있다. iPhone으로 촬영한 네 영상에서 두 방법의 평균 PSNR은 소수 둘째 자리까지 같았다. 같은 영상의 라이다 깊이와 비교하면 차이가 났다.

| 방법 | 영상 PSNR | 깊이 평균 상대 절대 오차 | 깊이 정확도 δ₁.₂₅ |
| --- | ---: | ---: | ---: |
| Mip-Splatting | 28.08 dB | 0.253 | 71.4% |
| NBGS | 28.08 dB | 0.214 | 72.5% |

마지막 열은 예측 깊이와 기준 깊이 중 큰 값이 작은 값의 1.25배 미만인 픽셀의 비율이다. 영상을 얼마나 비슷하게 그렸는지 확인하는 지표와 표면 위치를 얼마나 잘 맞췄는지 보는 지표는 이렇게 따로 읽어야 한다.

표면 자체가 필요할 때는 [2DGS][2dgs-paper]처럼 여러 시점에서 구한 깊이를 3D 격자에 융합해 메시를 추출하거나, [GS-SDF][gs-sdf]처럼 영상에 맞춰 놓은 라이다 점으로 학습 중에 표면 위치를 제약하는 방법도 있다.

## 공식 코드로 비교하기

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
