---
title: "Visual SLAM"
slug: "visual-slam"
date: "2026-11-29"
updated: "2026-11-30"
category: "Perception"
tags:
  - RGB-D
  - Visual Odometry
  - SLAM
  - Loop Closure
  - Localization
summary: "KITTI 02의 5.07 km 주행으로 Feature Tracking, Loop Closure, 2D Occupancy Grid, Visual Relocalization을 검증한 C++ 구현."
---

C++17로 스테레오·RGB-D Visual SLAM을 구현했다. **KITTI 02의 5.07 km 주행**을 따라 Feature Tracking, Loop Closure, 2D Occupancy Grid, Visual Relocalization을 설명한다. 기준 자세가 공개된 KITTI 00–10 중 기준 궤적의 누적 거리가 가장 긴 기록으로, 483.28초 동안 스테레오 4,661쌍을 촬영했다. [KITTI Odometry](https://www.cvlibs.net/datasets/kitti/eval_odometry.php) · [C++ 소스](https://github.com/YooJuno/visual-slam/tree/main/cpp)

**Front End**는 영상으로 상대 자세를 구하고 재방문을 검증한다. **Back End**는 그 제약으로 궤적을 보정한다. 짝수 번호 2,331쌍의 depth로 지도를 만들고, 홀수 번호의 왼쪽 영상을 같은 저장 지도에 질의했다. [SLAM 구조, Cadena et al. Fig. 2](https://rpg.ifi.uzh.ch/docs/TRO16_cadena.pdf)

## Front End

### Feature Tracking

현재 영상 한 장 위에 **이전 위치는 청록색 고리**, **현재 위치는 빨간 점**으로 표시했다. 선 하나가 두 프레임에서 매칭된 특징점 한 쌍을 잇는다.

<figure class="post-figure">

![KITTI 02의 현재 프레임에 이전 특징점은 작은 청록색 고리, 현재 특징점은 작은 빨간 점으로 표시한 C++ ORB 매칭](./kitti02-vslam-features.gif)

<figcaption>KITTI 02의 338.50–347.21초 구간을 9초 GIF로 표시했다. Accepted는 PnP inlier 수이고, Shown은 화면에 그린 매칭 수다. 이동이 크고 영상에 고르게 퍼진 매칭을 최대 15쌍 표시한다.</figcaption>
</figure>

이 구간의 43프레임을 모두 추적했다. 프레임당 중앙값은 PnP inlier 683개, 화면에 표시한 매칭 15쌍이었다. [MP4](/content/videos/blog/visual-slam/kitti02-vslam-features.mp4) · [프레임별 기록](https://github.com/YooJuno/visual-slam/blob/main/docs/results/cpp/kitti02/feature-trace.csv)

### Stereo Depth

- **KITTI 스테레오** · 같은 시각의 rectified 좌우 영상에 StereoSGBM을 적용한다. 왼쪽에서 오른쪽으로 찾은 disparity와 역방향 결과의 합이 1.25 px 이하인 픽셀을 남긴다.
- **깊이와 스케일** · `Z = fx × baseline / disparity`. KITTI 02의 `fx`는 약 719 px, baseline은 0.537 m다. 깊이 20 m와 40 m에 해당하는 disparity는 약 19.3 px와 9.7 px다. 멀어질수록 같은 disparity 오차가 더 큰 깊이 오차로 이어진다. KITTI에서는 3.5–60 m 구간을 사용했다. [Stereo 입력 코드](https://github.com/YooJuno/visual-slam/blob/main/cpp/src/dataset.cpp)

### ORB Matching

1. 이전 프레임과 현재 프레임에서 ORB keypoint와 descriptor를 구한다. Descriptor는 256-bit 이진 값이라 Hamming distance로 빠르게 비교할 수 있다.
2. 매칭마다 가장 가까운 후보 두 개를 찾는다. 최선 후보의 거리가 72 미만이고 차선 후보 거리의 0.78배 미만일 때 채택한다. 여러 점이 같은 이전 keypoint에 대응하면 거리가 가장 작은 쌍을 남긴다.
3. 이전 영상에서 깊이가 유효한 keypoint를 3D로 복원한다. 예를 들어 왜곡이 보정된 픽셀 `(u, v)`의 카메라 좌표는 `X=(u−cx)Z/fx`, `Y=(v−cy)Z/fy`, `Z=depth(u,v)`다. 깊이 경계에서 이웃 픽셀과 깊이 차가 크게 나는 점은 제외한다.

### Visual Odometry

이전 프레임의 3D 점과 현재 프레임의 2D 픽셀로 PnP-RANSAC을 푼다. 예를 들어 벽 모서리의 3D 위치를 이전 깊이에서 복원했다면, 그 점을 현재 영상의 관측 위치에 투영하는 회전과 이동을 구할 수 있다. 여러 매칭을 함께 사용해 6DoF pose를 추정한다. [OpenCV PnP](https://docs.opencv.org/4.x/d5/d1f/calib3d_solvePnP.html)

| 단계 | 구현 |
| --- | --- |
| PnP-RANSAC | EPNP, 최대 120회, reprojection error 임계값 2.8 px |
| Depth Check | 현재 깊이가 있으면 변환한 3D 점의 예상 깊이와 비교. 허용 오차는 `0.10 + 0.04 × Z + k × Z²` m이며 KITTI에서 `k=0.001` 사용 |
| Inlier Geometry | 기본 inlier 16개 이상, 비율 24% 이상, 2D convex hull 면적이 전체 영상의 0.8% 이상 |
| Pose Refinement | 남은 inlier로 Levenberg–Marquardt를 적용. 예상 픽셀과 측정 픽셀의 거리로 품질 기록 |
| Recovery | 앞 프레임 매칭이 실패하면 최근 키프레임을 시도. 마지막 추적 프레임과 0.45초 이내이면 양방향 Lucas–Kanade optical flow도 시도 |

- **좌표계** · `T_AB`는 B의 점을 A로 옮긴다. PnP 결과 `T_QR`는 이전 카메라 R의 점을 현재 카메라 Q로 옮긴다. 지도 위치는 역변환을 써서 `T_MQ = T_MR × inverse(T_QR)`로 계산한다. 첫 추적 프레임을 지도 원점으로 고정한다.
- **Drift** · 프레임 간 자세 오차가 누적된다. 작은 yaw 오차도 긴 직선 주행 뒤에는 큰 횡방향 위치 오차가 된다. 같은 장소를 다시 본 프레임에서 별도의 상대 자세를 측정하면 긴 구간에 쌓인 오차를 보정할 수 있다. [Tracking·Pose Estimation 코드](https://github.com/YooJuno/visual-slam/blob/main/cpp/src/tracking.cpp)

### Keyframe Selection

KITTI에서는 마지막 키프레임에서 3 m 이동, 9° 회전, 0.9초 경과 중 하나를 충족하면 새 키프레임을 저장한다. 각 키프레임은 자세, 유효 깊이에서 복원한 3D landmark와 descriptor, 영상 전체 ORB signature를 갖는다. Pose Graph에서는 키프레임 자세가 노드이고, 키프레임 사이의 상대 변환이 edge다.

### Loop Detection and Verification

Feature Tracking은 가까운 시점의 특징점을 이어 붙인다. Loop Detection은 더 오래된 키프레임에서 같은 장소를 찾는다. 이 구현은 `track()`으로 전체 프레임을 처리한 뒤 `collect_edges()`에서 그래프에 쓸 상대 자세를 구한다. 인접 edge는 가까운 키프레임을 다시 매칭해 구하며, 바로 앞 키프레임과의 매칭에 실패하면 raw odometry의 상대 자세를 낮은 가중치로 사용한다. [Edge 생성 코드](https://github.com/YooJuno/visual-slam/blob/main/cpp/src/graph.cpp#L15)

#### Place Recognition

1. **Retrieval** · ORB descriptor의 고정된 bit를 8-bit 단위 12개로 묶고, 각 그룹의 256-bin histogram을 합친다. 여러 키프레임에서 흔하게 나타나는 bin은 가중치를 낮춘다. KITTI에서는 20초 이상, 경로 거리 60 m 이상 떨어진 과거 키프레임 중 유사도가 높은 후보 최대 8개를 검증한다.
2. **Geometric Verification** · 후보마다 과거 3D → 현재 2D PnP와 현재 3D → 과거 2D PnP를 각각 푼다. 방향당 inlier 48개 이상, 비율 40% 이상, 2D 영역 5.5% 이상, reprojection error 중앙값 1.6 px 이하다.
3. **Cycle Consistency** · 두 방향의 변환을 합성했을 때 항등 변환에서 벗어난 이동이 0.7 m, 회전이 3° 이하여야 한다. 영상으로 구한 재방문 간 상대 이동 10 m, 상대 회전 30° 이내 조건도 적용한다. 반복되는 창문이나 비슷한 복도는 유사도만으로는 구분하기 어려워 기하 검증이 중요하다.

검증을 통과한 쌍은 두 키프레임의 ID와 상대 회전·이동을 담은 loop edge로 저장한다. 이 측정이 Back End로 넘어간다.

## Back End

키프레임 자세를 노드로 두고, 두 자세 사이의 상대 변환을 edge로 연결한다. 그림에서 아래 왼쪽에서 중앙으로 바로 이어지는 선이 중간 자세를 건너뛰는 제약이다. 재방문 검증으로 이 제약이 추가되면 Back End는 인접 edge까지 함께 풀어 두 시점 사이의 여러 자세를 조정한다.

<figure class="post-figure post-figure--diagram">

![삼각형으로 표시한 네 자세와 인접 edge 세 개, 처음과 세 번째 자세를 직접 잇는 loop edge](./lee-myung-pose-graph.png)

<figcaption>Pose Graph 개념도. X는 자세, Z는 측정한 상대 변환, Λ는 잔차의 가중치를 정하는 information matrix다. <a href="https://doi.org/10.3390/s140712467">Lee &amp; Myung, 2014, Fig. 1</a> · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a></figcaption>
</figure>

### Pose Graph Optimization

- **초기화** · 상대 회전 제약으로 모든 키프레임 회전을 희소 선형계에서 구한다. SVD로 각 행렬을 유효한 회전행렬로 되돌린다. 그 회전으로 상대 이동을 지도 축에 맞춘 뒤 위치를 계산한다.
- **최적화** · 예측 상대 자세 `inverse(T_MR) × T_MQ`가 각 edge의 측정과 가까워지도록 Ceres에서 키프레임 자세를 함께 푼다. 첫 자세는 고정한다. 회전은 quaternion manifold를 사용하고, edge의 큰 잔차에는 Soft-L1 loss를 적용한다.
- **일반 프레임** · 키프레임의 보정 변환을 시간으로 보간한다. 회전은 SLERP, 이동은 선형 보간으로 적용한다. 최적화 변수는 키프레임의 자세이고, 3D landmark는 각 키프레임 카메라 좌표와 측정 깊이를 유지한다. [Pose Graph 코드](https://github.com/YooJuno/visual-slam/blob/main/cpp/src/graph.cpp) · [Ceres Pose Graph 예제](https://github.com/ceres-solver/ceres-solver/tree/master/examples/slam/pose_graph_3d)

<div id="kitti-07-loop-closure" class="post-heading-anchor" aria-hidden="true"></div>

## Loop Closure

KITTI 02에서 이미 지나간 도로를 다시 찾았다. GIF 위에서 두 시점의 영상, 아래에서 궤적 보정 전후의 두 위치를 비교할 수 있다.

<figure class="post-figure">

![KITTI 02에서 검증된 재방문 영상 쌍과 Loop Closure 적용 전후 카메라 위치](./kitti02-cpp-revisit.gif)

<figcaption>왼쪽은 이전 통과, 오른쪽은 재방문이다. 아래의 갈색 파선 양끝은 인접 edge만 사용한 두 위치, 청록색 점은 loop edge를 반영한 두 위치다.</figcaption>
</figure>

1. **Place Recognition** · 441.59초 영상에서 104.52초의 키프레임을 재방문 후보로 찾았다. 두 관측의 시간 차이는 337.07초였다. [Loop Detection and Verification](#loop-detection-and-verification)
2. **Geometric Verification** · 양방향 PnP에서 각각 inlier 618개 이상을 얻었다. 카메라 위치 사이 거리는 0.72 m로 추정했다. 두 자세 사이의 변환을 loop edge로 기록했다.
3. **Graph Correction** · Ceres가 인접 edge와 검증된 loop edge를 함께 사용해 1,139개 키프레임의 자세를 보정했다. [Pose Graph Optimization](#pose-graph-optimization)

<figure class="post-figure">

![KITTI 02의 약 5 km 전체 궤적, 누적 점유 격자, Loop Closure 잔차](./kitti02-cpp-loop.png)

<figcaption>갈색은 인접 edge만 사용한 궤적, 청록색은 Loop Closure를 적용한 궤적, 파선은 KITTI 기준이다. 오른쪽 2D 지도에 검증된 재방문 위치를 표시했다.</figcaption>
</figure>

| KITTI 02 · 5.07 km | 추적 프레임 | Loop Edges | 위치 APE RMSE |
| --- | ---: | ---: | ---: |
| Raw Odometry | 2,331/2,331 | — | 35.38 m |
| 인접 edge로만 최적화 | 2,331/2,331 | 0 | 47.09 m |
| Loop Closure 포함 | 2,331/2,331 | 22 | **12.62 m** |

두 실행은 같은 raw odometry에서 시작했다. Loop edge의 이동 잔차 중앙값은 개별 재방문 측정과 그래프의 상대 자세를 비교한 값으로, 34.18 m에서 2.7 mm로 줄었다. 표의 APE RMSE는 전체 궤적을 KITTI 기준과 강체 정렬한 뒤 비교한 값이다. [평가 수치와 재방문 쌍](https://github.com/YooJuno/visual-slam/tree/main/docs/results/cpp/kitti02)

## 2D Occupancy Grid

보정된 카메라 자세로 depth를 공통 좌표에 놓고, 바닥 위에서 내려다본 2D 격자에 누적한다. 경로의 앞뒤에서 본 같은 물체가 같은 셀에 들어가도록 Loop Closure로 보정한 키프레임 자세를 사용한다.

### Ground Plane Estimation

KITTI 02의 **187.49초** 키프레임을 예로 들었다. 스테레오 depth를 3D로 역투영하면 도로와 차체가 서로 다른 높이에 놓인다. 키프레임에서 추정한 바닥 평면을 기준으로 높이를 재고 바닥과 장애물 후보를 구분한다.

<figure class="post-figure">

![KITTI 02 키프레임의 스테레오 깊이와 같은 영상 위에 표시한 청록색 바닥 샘플, 주황색 장애물 샘플](./kitti02-grid-pipeline-ground.png)

<figcaption>위는 스테레오 depth다. 아래 영상에는 C++가 분류한 바닥 샘플 1,137개를 청록색, 장애물 샘플 2,352개를 주황색으로 표시했다. <a href="https://github.com/YooJuno/visual-slam/blob/main/docs/results/cpp/kitti02/grid-example.csv">픽셀별 분류 기록</a></figcaption>
</figure>

1. **Back-Projection** · depth를 가로·세로 7픽셀 간격으로 읽는다. 각 유효 픽셀을 intrinsics로 3D에 역투영하고, 보정된 자세 `T_MK`로 지도에 놓는다. `P_map = R_MK × P_camera + t_MK`다.
2. **Grid Frame** · 첫 키프레임의 바닥 평면을 구한다. 바닥 법선은 격자의 위쪽 축, 카메라 전방을 평면에 투영한 방향은 X축, 그에 수직인 왼쪽 방향은 Y축이다. KITTI 02의 첫 바닥과 카메라 사이 높이는 약 1.59 m였다.
3. **Local Ground Plane** · 각 키프레임에서 영상 아래쪽의 가까운 3D 점으로 RANSAC 평면을 찾고, inlier로 다시 맞춘다. 카메라 기준 위쪽과 법선 차이가 20° 이내인 후보를 사용한다. 이 평면에서 높이를 재면 오르막이나 내리막에서도 바닥을 따라갈 수 있다. 개별 평면을 찾기 어려우면 첫 평면을 쓰며, 카메라 높이를 알고 있을 때는 `--camera-height`로 직접 지정할 수 있다.
4. **Height Filter** · 카메라와 수평 거리 24 m 이내에서 높이 −0.19 m 이상 0.35 m 미만은 바닥으로, 0.35–2.2 m는 장애물 후보로 분류했다. 관측 거리와 높이 범위 밖의 점은 누적에서 제외한다.

### Ray Casting and Grid Update

Ray Casting은 카메라 위치와 관측 위치를 잇는 선이 지나는 셀을 찾는 작업이다. 아래 도식에서 빨간 선을 따라 파란 셀이 이어진다.

<figure class="post-figure post-figure--diagram">

![로봇과 장애물을 잇는 빨간 선, 선이 통과하는 파란 셀, 노란 장애물 셀](./wu-ray-casting.jpg)

<figcaption>공개 스테레오 매핑 논문의 셀 순회 도식. 파란색은 광선이 지난 셀, 노란색은 장애물 셀이다. <a href="https://doi.org/10.3390/app12094420">Wu et al., 2022, Fig. 4</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

- **셀 좌표** · 격자에서 각 축의 셀 번호는 `floor((좌표 − 격자 원점) / 해상도)`다. 예를 들어 187.49초 영상의 픽셀 `(952, 210)`은 격자 좌표 약 `(700.25 m, −323.00 m)`, 높이 1.13 m다. 0.50 m 격자의 `(1445, 529)` 셀에 장애물 관측을 남겼다.
- **Free ray** · 카메라의 수평 위치와 관측한 바닥점의 셀을 잇는다. 선이 지나는 셀마다 해당 키프레임의 free 관측을 한 번 기록한다.
- **Occupied hit** · 장애물 점의 수평 좌표가 들어간 셀에 해당 키프레임의 hit를 한 번 기록한다. 같은 키프레임에서 free와 hit가 겹친 셀에는 hit만 남긴다. 점이 빽빽한 프레임도 한 셀에서 한 번만 표를 낸다.
- **누적 점수** · `score = 3 × hit − free`. `score ≤ −2`면 **free**, `hit ≥ 2`이고 `score ≥ 2`면 **occupied**, 나머지는 **unknown**이다.

같은 키프레임의 셀 관측을 왼쪽, 여러 시점의 관측을 누적한 결과를 오른쪽에 그렸다.

<figure class="post-figure">

![키프레임 한 장의 바닥 ray와 장애물 hit를 표시한 격자, 같은 영역을 여러 키프레임에서 누적한 최종 격자](./kitti02-grid-pipeline-evidence.png)

<figcaption>파란 마름모는 예시 키프레임의 카메라 위치다. 왼쪽은 청록색 free 관측과 주황색 hit다. 오른쪽 누적 지도에서 흰색은 free, 짙은 남색은 occupied, 회색은 unknown이다.</figcaption>
</figure>

| 여러 키프레임의 관측 | 점수 | 최종 셀 |
| --- | ---: | --- |
| free 1회 | −1 | Unknown |
| free 3회 | −3 | Free |
| hit 1회 | +3 | Unknown |
| hit 2회, free 1회 | +5 | Occupied |
| hit 2회, free 5회 | +1 | Unknown |

### Resolution and Export

유효한 바닥·장애물 관측이 있는 KITTI 02 키프레임 1,136개로 1.00 m와 0.50 m 격자를 만들었다. 셀의 한 변을 절반으로 줄이면 같은 면적에서 셀 수가 약 4배가 된다. 작은 셀에서는 같은 물체의 hit가 여러 셀로 나뉠 수 있다.

<figure class="post-figure">

![KITTI 02의 1.00 m 및 0.50 m 점유 격자와 동일 도로 구간의 확대 비교](./kitti02-grid-resolution.png)

<figcaption>위는 전체 주행의 격자다. 아래는 위 지도에서 주황색 테두리로 표시한 같은 36×24 m 구간을 확대했다. 흰색은 free, 짙은 남색은 occupied, 회색은 unknown이다.</figcaption>
</figure>

| 해상도 | 크기 | Free | Occupied | Unknown |
| --- | ---: | ---: | ---: | ---: |
| 1.00 m/셀 | 949×604 | 46,467 | 20,984 | 505,745 |
| 0.50 m/셀 | 1,895×1,206 | 197,511 | 46,220 | 2,041,639 |

PGM에는 free 254, occupied 0, unknown 205를 쓴다. YAML의 `resolution`은 셀 크기, `origin`은 격자 왼쪽 아래 좌표다. 0.50 m 지도의 원점은 `(−22.5 m, −587.5 m)`였다. 지도 Y축은 위로 증가하고 이미지 행 번호는 아래로 증가하므로 PGM을 저장할 때 Y축을 뒤집는다. [C++ 격자 코드](https://github.com/YooJuno/visual-slam/blob/main/cpp/src/grid.cpp) · [0.50 m PGM·YAML](https://github.com/YooJuno/visual-slam/tree/main/docs/results/cpp/kitti02) · [1.00 m PGM·YAML](https://github.com/YooJuno/visual-slam/tree/main/docs/results/cpp/kitti02/grid-1m)

## Visual Relocalization

1. **Map Reload** · 저장한 `feature_map.yml.gz`에서 키프레임의 지도 자세, 3D landmark, descriptor, ORB signature를 읽는다.
2. **Keyframe Retrieval** · 입력 이미지 전체의 ORB signature로 후보 최대 16개를 고른다. RGB-D에서 얻은 지도 landmark가 있으면 RGB 영상 한 장만으로도 PnP를 풀 수 있다.
3. **Geometric Verification** · 키프레임의 3D landmark와 입력 영상의 2D 픽셀로 PnP를 푼다. `inliers / (1 + median reprojection error)`가 높은 후보를 사용하고 충분히 좋은 결과가 나오면 검색을 조기 종료한다.
4. **6DoF Pose** · 후보 키프레임의 지도 자세와 PnP 상대 자세를 합성한다. 매 프레임은 독립적으로 검색한다. 검증을 통과한 후보가 없으면 실패를 기록한다. [Relocalization 코드](https://github.com/YooJuno/visual-slam/blob/main/cpp/src/main.cpp)

**KITTI 02 RGB-only 평가** · 위 격자를 만들 때 사용한 feature map을 다시 열었다. 전체 주행에서 홀수 번호 왼쪽 영상 233장을 골라 독립적으로 질의했다. **233/233장**에서 자세를 구했고, 지도에 맞춘 강체 정렬을 적용한 위치 오차는 중앙값 **10.45 m**, RMSE **12.70 m**였다. [질의별 결과](https://github.com/YooJuno/visual-slam/blob/main/docs/results/cpp/kitti02/queries.csv)

<figure class="post-figure">

![KITTI 02의 186.76초 질의 영상과 같은 2D Occupancy Grid 위에 표시한 RGB 질의의 추정 위치](./kitti02-cpp-relocalization.png)

<figcaption>청록색 선은 지도를 만들 때의 추정 궤적, 주황색 점은 질의에서 추정한 위치다. 빨간 마름모는 위에 보이는 186.76초 영상의 위치를 가리킨다.</figcaption>
</figure>

## Dataset Results

다른 센서와 환경에서 실행한 결과다.

### RealSense D435i

DLR의 **Minimal Texture Dataset**에서 D435i 컬러 영상, 16-bit 정렬 depth, `CameraInfo`를 읽었다. RGB와 depth를 같은 타임스탬프로 짝지었고, 30 Hz 기록에서 3쌍마다 한 쌍을 뽑았다. 공개 Vicon 기준 궤적은 사후 평가에 사용했다. [DLR 데이터셋](https://www.dlr.de/en/rm/research/publications-and-downloads/datasets/minimal-texture-dataset-for-rgb-d-slam) · [파일과 포맷](https://huggingface.co/datasets/vslamlab/minimal)

반복 무늬에서는 서로 다른 위치에서도 비슷한 ORB descriptor가 나올 수 있다. 짧은 시간 간격의 영상에는 Lucas–Kanade optical flow로 다음 위치를 찾아 추적을 이어갔다.

<figure class="post-figure">

![D435i 실제 영상의 6초 C++ Feature Tracking 영상](./d435i-cpp-features.gif)

<figcaption>forward_backward_01의 41.43–47.33초 구간. 60프레임 중 49프레임에 Lucas–Kanade fallback을 사용했다. <a href="https://github.com/YooJuno/visual-slam/blob/main/docs/media/d435i-cpp-features.mp4">MP4</a> · <a href="https://github.com/YooJuno/visual-slam/blob/main/docs/results/cpp/d435i-forward/feature-trace.csv">프레임별 기록</a></figcaption>
</figure>

같은 시퀀스의 33.52초와 55.34초 재관측을 연결했다. 보정된 자세로 정렬 depth를 합쳐 3D Point Cloud를 만들었다.

<figure class="post-figure">

![D435i의 컬러와 정렬 깊이, C++ 추정 궤적과 Vicon 기준 궤적, 보정 자세로 합성한 3D 점군](./d435i-cpp-run.png)

<figcaption>위는 D435i 컬러 영상과 같은 픽셀에 정렬한 depth다. 아래는 Vicon과 비교한 카메라 궤적과 C++로 합성한 3D Point Cloud다.</figcaption>
</figure>

| D435i 시퀀스 | 기록 길이 | 추적 프레임 | Loop Edges | 위치 APE RMSE |
| --- | ---: | ---: | ---: | ---: |
| `forward_backward_01` | 66.1초 | 661/661 | 1 | 34.93 → **13.70 cm** |
| `triangle_02` | 78.8초 | 415/788 | 0 | **75.23 cm** |

- `triangle_02`는 특징점이 적은 단색 삼각형 장면이다. 373프레임에서 자세를 얻지 못했고, APE는 추적에 성공한 415프레임으로 계산했다. [저텍스처 결과 그림](https://github.com/YooJuno/visual-slam/blob/main/docs/media/d435i-cpp-triangle.png) · [D435i 실험 수치](https://github.com/YooJuno/visual-slam/tree/main/docs/results/cpp)

### Other RGB-D Sequences

| 데이터셋 | 추적 프레임 | Loop Edges | 결과 |
| --- | ---: | ---: | --- |
| TUM Long Office · Asus Xtion | 498/498 | 12 | 위치 APE RMSE 26.34 → 3.64 cm |
| Málaga 03 · 도로 스테레오 | 412/412 | 0 | 25 cm 해상도, 798×514셀 |
| TartanAir Night · 전방 카메라 | 30/83 | 0 | 어두운 시뮬레이션 구간 |
| TartanAir Night · 우측 카메라 | 15/83 | 0 | 같은 구간의 다른 시점 |

TUM은 기준 자세와 짝지을 수 있는 497프레임을 평가했다. TartanAir는 전방과 우측을 각각 실행했다. [C++ 실험 기록](https://github.com/YooJuno/visual-slam/tree/main/docs/results/cpp) · [Málaga C++ 지도](https://github.com/YooJuno/visual-slam/blob/main/docs/media/malaga03-cpp-occupancy.png)

## 실행 방법과 출처

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j2
build/visual_slam stereo data/kitti-source/dataset/sequences/02 data/kitti02-native --depth-stride 2
build/visual_slam map data/kitti02-native runs/kitti02-cpp --trace --grid-example-s 187.2776
build/visual_slam grid data/kitti02-native runs/kitti02-cpp/feature_map.yml.gz \
  runs/kitti02-grid-1m --grid-resolution 1
build/visual_slam localize data/kitti02-native runs/kitti02-cpp/feature_map.yml.gz \
  runs/kitti02-query --stride 20 --offset 1 --rgb-only
```

- 입력 준비, D435i 변환, Loop Closure 비교, 저장 지도 재실행은 README에 정리했다. [C++ 실행 명령](https://github.com/YooJuno/visual-slam#c-실행)
- **KITTI** · Andreas Geiger, Philip Lenz, Raquel Urtasun 및 KITTI 팀의 스테레오 영상과 기준 궤적을 사용했다. [KITTI Odometry](https://www.cvlibs.net/datasets/kitti/eval_odometry.php) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
- **RGB-D** · DLR Minimal Texture Dataset, TUM RGB-D, Málaga Urban, TartanAir V2를 사용했다. [DLR CC BY 4.0](https://huggingface.co/datasets/vslamlab/minimal) · [TUM](https://cvg.cit.tum.de/data/datasets/rgbd-dataset) · [Málaga](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/) · [TartanAir](https://tartanair.org/)
