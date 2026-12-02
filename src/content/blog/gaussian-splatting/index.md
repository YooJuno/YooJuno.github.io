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
summary: "다시점 촬영과 카메라 자세부터 가우시안 투영, 알파 합성, 깊이·메시 추출까지. 입력 센서와 결과물, 후속 연구를 정리한다."
---

**3D Gaussian Splatting**(3DGS)은 여러 위치에서 촬영한 이미지로 3D 장면을 학습하고, 학습에 사용하지 않은 카메라 위치에서 화면을 그리는 방법이다. 장면을 크기와 방향이 있는 3D 가우시안의 집합으로 저장한다. 뷰어에서는 카메라를 옮길 때마다 가우시안을 새로 투영한다. [Kerbl 외, SIGGRAPH 2023][3dgs-paper] · [저자 시연과 장면 비교][3dgs]

## 입력 데이터

- **RGB 이미지**. 카메라 한 대로 촬영한 사진이나 영상 프레임을 사용한다. 장면의 같은 특징점이 여러 프레임에 들어오도록 시야를 겹치고, 카메라를 옆으로도 이동해 시차를 확보한다. 예를 들어 책장을 복원한다면 정면에서 가까워지는 경로에 좌우 사선 촬영을 더하면 선반 앞쪽과 안쪽을 함께 관측할 수 있다.
- **카메라 내부 파라미터**. 초점거리와 주점은 3D 좌표를 픽셀 좌표로 바꾸는 데 쓰인다. 렌즈 왜곡이 있는 영상은 보정하거나 해당 왜곡을 지원하는 카메라 모델로 처리한다.
- **프레임별 카메라 자세**. 각 이미지의 촬영 위치와 방향을 같은 좌표계에 맞춘다. 원 구현은 COLMAP의 Structure from Motion(SfM)으로 이미지 간 특징점을 대응시키고, 카메라 자세와 희소 3D 점을 함께 추정한다. 희소 점은 가우시안 중심의 초기값이다. [COLMAP의 희소 복원 과정][colmap] · [3DGS 공식 입력 형식][3dgs-input]

<figure class="post-figure">

![서로 다른 카메라 중심에서 나온 두 광선이 특징점에서 교차한다. 같은 위치에서 카메라만 회전하면 관측 광선 위에 여러 깊이 후보가 남는다.](./camera-parallax.png)

<figcaption>삼각측량의 깊이 기준은 관측 위치의 차이다. 제자리 회전으로 촬영 범위가 넓어져도 특징점의 깊이는 한 광선 위의 여러 후보로 남는다.</figcaption>
</figure>

### 추가 센서

| 데이터 | 3DGS에서의 역할 |
| --- | --- |
| **LiDAR 점군·RGB-D 깊이** | 가우시안 초기 위치를 잡거나, 예측 깊이와 실제 측정 깊이의 차이를 학습에 반영한다. 깊이 기준으로 장면의 스케일을 미터 단위에 맞출 수 있다. |
| **IMU·오도메트리** | IMU의 각속도·가속도를 영상이나 LiDAR와 융합해 센서 궤적을 추정한다. 학습에는 이미지 촬영 시각의 카메라 자세를 입력한다. |
| **멀티 카메라** | 관측 방향을 넓힌다. 각 카메라의 내부 파라미터와 장착 위치·방향을 반영해 모든 프레임을 같은 장면 좌표계에 둔다. |

단안 SfM의 상대 스케일을 미터 단위로 바꾸려면 거리 기준이 필요하다. LiDAR 깊이를 픽셀에 대응시킬 때는 카메라–LiDAR 좌표 변환과 타임스탬프를 맞춰야 한다. 어긋난 점을 학습에 넣으면 배경 점이 물체 표면을 제약해 경계가 밀리거나 이중으로 보일 수 있다. [FAST-LIVO2 센서 융합][fast-livo2] · [GS-SDF 데이터 예제][gs-sdf-code]

## 가우시안의 구조

| 속성 | 의미 |
| --- | --- |
| **중심 `μ`** | 가우시안이 놓인 3D 위치 |
| **축별 크기 `s` · 회전 `q`** | 세 축으로 퍼지는 폭과 방향. 벽을 따라 넓고 벽에 수직인 방향으로 얇게 배치 가능 |
| **불투명도 `o`** | 픽셀에 대한 가우시안의 최대 색 기여를 정하는 값 |
| **색 계수** | 기본 색과 보는 방향에 따른 색 변화. 원 구현은 구면조화함수(SH) 계수로 저장 |

회전 행렬 `R`과 축별 크기를 담은 대각 행렬 `S`를 곱해 공분산 `Σ = R S Sᵀ Rᵀ`를 얻는다. 가우시안의 기여는 중심에서 멀어질수록 연속적으로 줄어든다. 축별 폭과 방향을 조정하면 벽·모서리의 모양에 맞출 수 있다. [원 논문 §4][3dgs-representation]

<figure class="post-figure">

![차량 측면의 렌더링, 환기구 확대, 크기를 줄여 드러낸 납작하고 길쭉한 가우시안 배열.](./learned-gaussians.png)

<figcaption>왼쪽은 렌더링, 가운데는 환기구 확대, 오른쪽은 가우시안 크기를 줄여 개별 모양을 드러낸 시각화. <a href="https://arxiv.org/html/2308.04079#S4.F3">Kerbl 외, 2023, 그림 3</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

## 학습과 렌더링

1. **초기화**. SfM 희소 점에 가우시안을 놓고 주변 점 간격을 이용해 초기 크기를 정한다. 깊이 센서를 활용하는 구현은 정합한 점군을 초기 기하로 사용할 수 있다.
2. **투영**. 가우시안 중심과 3D 공분산을 카메라에 투영해 화면의 2D 타원으로 근사한다. 타원을 덮는 픽셀마다 가우시안 함수값과 불투명도를 곱해 알파 `α`를 계산한다. GPU 렌더러는 화면을 타일로 나누고, 각 타일에 걸치는 가우시안을 카메라 깊이 순으로 처리한다.
3. **알파 합성**. 가까운 타원부터 픽셀에 색을 더한다. 앞 가우시안이 빛을 많이 가릴수록 뒤쪽 가우시안과 배경의 색 기여는 작아진다.
4. **파라미터 갱신**. 학습 이미지와 같은 카메라 자세로 렌더링한 뒤 원본 사진과 비교한다. 원 논문은 픽셀 색 차이 `L1`과 이미지 구조 차이 `D-SSIM`을 0.8 대 0.2로 섞는다. 이 오차의 기울기로 위치·크기·회전·불투명도·색을 갱신한다.
5. **가우시안 수 조정**. 투영 위치에 대한 손실의 기울기가 큰 곳에서는 작은 가우시안을 복제하고, 큰 가우시안은 여러 개로 분할한다. 불투명도가 지나치게 낮은 가우시안은 제거한다. [원 논문 §4–6 및 부록 B·C][3dgs-paper] · [공식 학습 코드][3dgs-train]

<figure class="post-figure">

![갈색 앞 가우시안과 녹색 뒤 가우시안. 합성 결과에서는 뒤쪽 가우시안의 일부가 앞쪽에 가려진다.](./alpha-compositing.png)

<figcaption>한 픽셀의 앞 타원 알파가 0.6, 뒤 타원 알파가 0.5일 때 색 기여는 앞 0.6, 뒤 (1 − 0.6) × 0.5 = 0.2, 배경 0.2다.</figcaption>
</figure>

학습이 끝난 뒤에는 가우시안 속성을 고정하고 새 카메라에 2·3단계만 적용한다. 관측한 방향과 비슷한 시점에서는 사진처럼 보일 수 있다. 촬영 범위 바깥이나 가려져 있던 면에서는 빈 곳이나 떠 있는 가우시안이 드러날 수 있다. [원 논문 결과와 한계 §7][3dgs-results]

## 결과물

| 결과 | 생성 방식과 용도 |
| --- | --- |
| **가우시안 장면** | 위치·크기·회전·불투명도·색 계수를 `.ply` 등에 저장. SuperSplat 같은 전용 뷰어에서 카메라를 움직이며 확인 |
| **RGB 이미지·영상** | 새 카메라 자세마다 화면을 렌더링. 카메라 이동 경로를 입력하면 연속 프레임을 영상으로 저장 |
| **깊이 영상** | 깊이 출력을 지원하는 렌더러에서 픽셀에 기여한 가우시안의 깊이를 집계. RGB와 같은 시점으로 출력 가능 |
| **3D 메시** | 여러 시점의 깊이를 융합하거나 표면 복원용 모델에서 정점과 삼각형 면을 추출. 단면 확인이나 표면 거리 측정에 사용 |

- **PLY 속성**. 원 구현의 가우시안 PLY에는 중심 좌표와 함께 `opacity`, `scale_*`, `rot_*`, `f_dc_*`, `f_rest_*`가 들어간다. 일반 점군 뷰어에서는 가우시안 중심만 점으로 표시될 수 있다. [3DGS PLY 저장 코드][3dgs-ply] · [PlayCanvas 지원 포맷][viewer]
- **깊이 집계**. gsplat의 기대 깊이(`ED`)는 알파 합성 가중치를 써서 카메라 좌표계의 깊이를 평균한다. 한 픽셀에 2 m와 4 m 가우시안이 같은 비율로 기여하면 3 m가 나온다. 실제로 비어 있는 공간에도 평균 깊이가 생길 수 있다. [gsplat 깊이 출력 정의][gsplat]
- **메시 추출**. 2DGS는 여러 시점에서 렌더링한 깊이를 3D 격자의 절단 부호 거리장(TSDF)에 융합한다. 거리값이 0인 경계를 삼각형 면으로 추출한다. 입력 깊이가 흔들리면 표면도 이중으로 생기거나 갈라질 수 있다. [2DGS 논문 §6.1][2dgs-paper]

### 품질 평가

- **화면 품질**. 학습에서 제외한 시점의 실제 사진과 렌더링을 비교한다. PSNR은 픽셀 차이, SSIM은 이미지 구조, LPIPS는 특징 공간에서의 시각 차이를 본다. 인접 프레임과 촬영 경로에서 떨어진 시점을 구분하면 어느 정도의 카메라 이동에서 디테일이 무너지는지 확인하기 쉽다. [원 논문의 평가 §7.2][3dgs-evaluation]
- **표면 정확도**. 같은 좌표계에 정렬한 LiDAR 스캔이나 기준 메시와 비교한다. 깊이 오차와 메시 F-score를 쓸 수 있다. F-score에는 몇 cm 이내를 일치로 인정했는지 함께 적어야 수치의 의미가 분명해진다. [AffineGS 메시 평가, 표 4][affine-paper]
- **렌더링과 깊이의 차이**. NBGS 논문의 iPhone 영상 4개 비교에서 NBGS와 Mip-Splatting의 PSNR은 모두 28.08 dB였다. 참조 LiDAR 대비 깊이 정확도 `δ₁.₂₅`는 각각 72.5%와 71.4%였다. `δ₁.₂₅`는 예측값과 실측값의 큰 쪽이 작은 쪽의 1.25배 미만인 픽셀 비율이다. [NBGS 표 5][nbgs-results]

## 후속 연구

- **Mip-Splatting · CVPR 2024**. 카메라 거리나 초점거리가 학습 때와 달라지면 가느다란 구조에 번짐이나 계단 현상이 생긴다. 입력에서 관측 가능한 해상도로 가우시안 크기를 제약하고, 렌더링 시 픽셀 면적을 반영하는 필터를 적용한다. [확대·축소 비교와 웹 뷰어][mip]
- **2D Gaussian Splatting · SIGGRAPH 2024**. 표면에 놓인 평면 가우시안과 광선의 교차를 계산한다. 깊이가 퍼지는 정도와 주변 법선의 일관성을 제약해 메시를 추출하기 쉬운 표현을 학습한다. [렌더링·메시 비교][2dgs]
- **GS-SDF · IROS 2025**. 정렬한 영상과 LiDAR 점군을 입력한다. LiDAR 관측으로 표면까지의 부호 있는 거리(SDF)를 학습하고, 추정한 표면으로 가우시안의 위치를 제약한다. [논문][gs-sdf] · [FAST-LIVO2 입력 예제와 구현][gs-sdf-code]
- **AffineGS · NeurIPS 2026**. 단안 이미지에서 예측한 역깊이의 스케일과 오프셋을 위치별로 보정하고, 보정한 깊이를 3DGS 표면 학습에 넣는다. [깊이·법선·메시 비교][affine]
- **NBGS · 2026년 11월 프리프린트**. 카메라 이동 폭이 작아 삼각측량 결과가 불확실한 영상을 다룬다. 관측 깊이의 중앙값으로 장면 스케일을 정하고, 각 희소 역깊이를 확률 분포로 모델링한다. [논문과 벤치마크][nbgs]

## 실행 예시와 공개 자료

공식 구현의 환경을 설치하고, `scene/images/`에 이미지, `scene/sparse/0/`에 COLMAP 희소 모델을 둔다. `--eval`로 일부 이미지를 학습에서 제외한다. `render.py`로 그 시점의 화면을 만들고 `metrics.py`로 원본 이미지와 비교한다. [공식 평가 절차][3dgs-eval-code]

```bash
python train.py -s ./scene -m ./output/scene --eval
python render.py -m ./output/scene
python metrics.py -m ./output/scene
```

- **공개 모델**. 저자가 배포한 학습 모델과 테스트 결과. [Graphdeco-Inria 저장소][3dgs-code]
- **웹 뷰어**. 브라우저에서 자전거·정원 장면의 카메라 위치를 바꿔 볼 수 있다. [Mip-Splatting 시연][mip-viewer]
- **직접 촬영한 데이터**. 사진과 동영상을 COLMAP 입력으로 준비하는 절차. [Nerfstudio 입력 안내][nerfstudio]

[3dgs]: https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/
[3dgs-paper]: https://arxiv.org/html/2308.04079
[3dgs-representation]: https://arxiv.org/html/2308.04079#S4
[3dgs-evaluation]: https://arxiv.org/html/2308.04079#S7.SS2
[3dgs-results]: https://arxiv.org/html/2308.04079#S7
[3dgs-code]: https://github.com/graphdeco-inria/gaussian-splatting
[3dgs-input]: https://github.com/graphdeco-inria/gaussian-splatting#processing-your-own-scenes
[3dgs-eval-code]: https://github.com/graphdeco-inria/gaussian-splatting#evaluation
[3dgs-train]: https://github.com/graphdeco-inria/gaussian-splatting/blob/main/train.py
[3dgs-ply]: https://github.com/graphdeco-inria/gaussian-splatting/blob/main/scene/gaussian_model.py
[colmap]: https://colmap.github.io/tutorial.html#structure-from-motion
[nerfstudio]: https://docs.nerf.studio/quickstart/custom_dataset.html
[fast-livo2]: https://arxiv.org/abs/2408.14035
[gs-sdf-code]: https://github.com/hku-mars/GS-SDF
[viewer]: https://developer.playcanvas.com/user-manual/gaussian-splatting/viewing/
[gsplat]: https://docs.gsplat.studio/main/apis/rasterization.html
[2dgs]: https://surfsplatting.github.io/
[2dgs-paper]: https://arxiv.org/html/2403.17888#S6.SS1
[gs-sdf]: https://arxiv.org/abs/2503.10170
[mip]: https://niujinshuchong.github.io/mip-splatting/
[mip-viewer]: https://niujinshuchong.github.io/mip-splatting/#real-time-interactive-viewer
[affine]: https://eldentse.github.io/AffineGS/
[affine-paper]: https://arxiv.org/html/2611.07709v1
[nbgs]: https://arxiv.org/abs/2611.36925
[nbgs-results]: https://arxiv.org/html/2611.36925v1
