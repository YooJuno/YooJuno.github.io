---
title: "visual-slam"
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
summary: "KITTI 스테레오 영상으로 카메라 궤적과 2D 지도를 만들고, Málaga와 TUM에서 Visual Relocalization을 평가했다."
---

OpenCV와 SciPy로 스테레오·RGB-D용 Visual SLAM을 구현했다. KITTI 07의 695 m 주행 영상으로 카메라 궤적을 추정하고 2D Occupancy Grid를 만들었다.

## Feature Tracking

![KITTI 07의 현재 프레임에 이전 특징점은 청록색, 현재 특징점은 빨간색으로 표시한 ORB 매칭](./kitti07-vslam-features.gif)

- 한 화면에서 **청록색 고리**는 직전 프레임의 좌표, **빨간 점**은 현재 프레임의 좌표다. 선 하나가 같은 특징점의 두 위치를 잇는다.
- `accepted`는 자세 추정에 사용한 inlier 수, `shown`은 화면에 표시한 매칭 수다. 픽셀 이동이 큰 매칭을 프레임당 최대 15쌍 표시했다.
- KITTI 07의 101.02–113.91초 구간에서 125프레임을 모두 추적했다. 프레임 간격과 inlier 수의 중앙값은 각각 104 ms, 720개다. [13초 MP4](/content/videos/blog/visual-slam/kitti07-vslam-features.mp4?v=tracks) · [프레임별 기록](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/feature-trace.csv)

### Visual Odometry

1. **Stereo Depth** · 정렬된 좌우 영상에서 StereoSGBM으로 disparity를 계산한다. 깊이는 `초점거리 × baseline ÷ disparity`다. KITTI의 baseline은 0.537 m이며 좌우 일관성 검사를 통과한 3.5–60 m 구간을 사용했다. RGB-D 데이터는 영상 좌표에 정렬된 센서 깊이를 읽는다.
2. **ORB Matching** · 왼쪽 영상에서 ORB 특징점과 descriptor를 추출한다. Hamming distance로 직전 프레임과 현재 프레임을 매칭한다. 이전 픽셀과 깊이에서 3D 좌표를 복원해 **이전 프레임의 3D 점 ↔ 현재 프레임의 2D 픽셀** 쌍을 만든다.
3. **Pose Estimation** · PnP-RANSAC으로 두 프레임의 상대 회전과 이동을 추정한다. 현재 깊이가 있으면 3D 점을 옮겼을 때의 예상 깊이와 비교한다. 화면에 충분히 퍼진 inlier로 자세를 다시 맞추고, 상대 자세를 누적해 궤적을 구한다. 추적이 끊기면 최근 키프레임 매칭과 양방향 Lucas–Kanade optical flow로 복구를 시도한다. [ORB·PnP 구현](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/features.py) · [Visual Odometry 구현](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/mapping.py)

## Loop Closure

같은 장소를 다시 관측하면 두 키프레임의 상대 자세를 Pose Graph에 추가해 누적 오차를 줄인다. 그래프의 노드는 키프레임 자세이고, 엣지는 키프레임 사이의 상대 자세다.

1. **Keyframe Selection** · 직전 키프레임에서 3 m 이동, 9° 회전, 0.9초 경과 중 하나를 충족하면 추가한다.
2. **Loop Detection** · 시간차 20초 이상, 누적 주행거리 차이 60 m 이상인 키프레임 중 ORB histogram 유사도가 높은 후보를 최대 8개 검사한다. 양방향 PnP에서 각각 inlier 48개 이상, reprojection error 중앙값 1.6 px 이하를 요구한다. 두 변환을 합성한 뒤 이동과 회전 잔차가 각각 0.7 m, 3° 이내이면 loop edge를 추가한다.
3. **Pose Graph Optimization** · 첫 자세를 고정하고, 인접 엣지와 loop edge로 회전과 이동의 초기값을 구한다. SciPy에서 `soft_l1` loss를 적용해 자세를 최적화한다. 키프레임 사이의 보정량은 시간으로 보간한다. [Pose Graph 구현](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/pose_graph.py)

![KITTI 07의 첫 통과와 약 110초 뒤 재방문 영상 및 궤적 보정](./kitti07-loop-closure.gif)

- KITTI 07의 0.935초와 111.107초 키프레임에서 양방향 PnP가 각각 inlier 226개 이상을 확보했다. 두 카메라 위치의 거리 추정값은 2.39 m, 기준값은 2.36 m였다. [궤적 비교](https://github.com/YooJuno/visual-slam/blob/main/docs/media/kitti07-loop-closure.png) · [Loop Closure 기록](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/loop-closures.json)

| 시퀀스 | 주행 거리 | Loop Edges | Raw Odometry | 인접 엣지만 | Loop Closure 적용 |
| --- | ---: | ---: | ---: | ---: | ---: |
| KITTI 06 | 1.23 km | 23 | 7.95 m | 2.40 m | **2.11 m** |
| KITTI 07 | 695 m | 3 | 9.23 m | 11.01 m | **3.04 m** |

- **평가 지표** · 두 시퀀스 모두 1,101프레임을 추적했다. 같은 raw odometry를 사용하고 loop edge 추가 여부만 바꿨다. 추정 궤적을 기준 궤적에 3D 강체 정렬한 뒤 위치 APE RMSE를 계산했다. 정렬 시 스케일을 고정했다. [KITTI 06 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/kitti06) · [KITTI 07 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/kitti07)

## 2D Occupancy Grid

![KITTI 07의 스테레오 깊이, 바닥과 장애물 샘플, 단일 키프레임 관측, 누적 점유지도](./kitti07-grid-pipeline.png)

그림 1–3은 KITTI 07의 107.47초 키프레임이다. 그림 4는 같은 영역에 243개 키프레임의 관측을 누적한 결과다. 파란 마름모는 선택한 키프레임의 카메라 위치다.

1. **Back-Projection** · 깊이 영상에서 가로·세로 7픽셀 간격으로 유효 깊이를 뽑는다. 카메라 intrinsics로 3D 좌표를 구하고 보정된 자세를 적용해 지도 좌표로 옮긴다.
2. **Ground Plane Estimation** · 첫 키프레임의 바닥 평면으로 격자 좌표계를 정한다. 이후 키프레임마다 바닥 평면을 추정해 경사를 반영한다. 카메라와 수평 거리 24 m 이내에서 바닥 기준 −0.19 m 이상 0.35 m 미만은 바닥으로, 0.35–2.2 m는 장애물 후보로 분류한다.
3. **Ray Casting** · 격자에서 카메라 위치와 바닥 관측점을 잇고 지나가는 셀에 free 관측을 기록한다. 장애물은 투영된 셀에 occupied 관측을 남긴다. 한 키프레임에서 같은 셀에 두 관측이 겹치면 occupied를 기록한다.
4. **Grid Update** · 셀 점수는 `3 × occupied 관측 수 − free 관측 수`다. −2 이하는 **free**(흰색), +2 이상이면서 두 키프레임 이상에서 장애물을 관측한 셀은 **occupied**(짙은색), 나머지는 **unknown**(회색)으로 저장한다. 해상도는 0.5 m/셀이고 크기는 KITTI 06이 1,017×100셀, 07이 500×487셀이다. [Occupancy Grid 구현](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/grid.py)

PGM에는 셀 상태, YAML에는 해상도와 원점을 기록한다. 같은 보정 자세를 3D point cloud(`map.ply`)와 feature map(`feature_map.npz`)에도 사용한다. [KITTI 07 PGM](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/occupancy.pgm) · [KITTI 07 YAML](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/occupancy.yaml) · [전체 지도](https://github.com/YooJuno/visual-slam/blob/main/docs/media/kitti07-loop-closure.png)

## Visual Relocalization

1. **Keyframe Retrieval** · 입력 영상 전체의 ORB histogram을 feature map에 저장한 키프레임과 비교해 후보를 고른다. 깊이가 없는 ORB 특징점도 검색에 사용한다.
2. **Geometric Verification** · 후보의 3D landmark와 입력 영상의 2D 특징점을 매칭하고 PnP로 상대 자세를 검증한다. 이를 키프레임의 지도 좌표계 자세와 합쳐 입력 카메라의 6DoF pose를 구한다. [Visual Relocalization 구현](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/relocalization.py)

![Málaga 점유지도에서 두 가지 ORB 검색 방식의 위치 추정 결과 비교](./road-relocalization.png)

- **Málaga** · 회전교차로와 접근 도로 약 270 m에서 412프레임을 추적해 25 cm 해상도의 격자를 만들었다. 후보 검색에 전체 영상의 ORB를 사용하자 자세 추정 성공 수는 **21/52 → 52/52**, 처리 시간 중앙값은 **112 → 19 ms**였다. 두 번째 묶음은 **21/51 → 51/51**이었다. 지도와 평가는 같은 주행의 서로 다른 프레임을 사용했다. [도로 지도 GIF](https://github.com/YooJuno/visual-slam/blob/main/docs/media/road-occupancy.gif) · [프레임별 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/malaga03/retrieval)
- **TUM Desk2** · 별도 촬영한 107장 중 81장에서 자세를 추정했다. 기준 자세가 있는 106장 중 위치 10 cm·회전 10° 이내인 프레임은 **75 → 76장**이었다. [별도 촬영 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/desk2-retrieval)

<details>
<summary>실내·다방향 카메라 결과</summary>

| 데이터셋 | 추적 프레임 | APE RMSE (최적화 전 → 후) | 자세 추정 성공 | 10 cm·10° 이내 |
| --- | ---: | ---: | ---: | ---: |
| TUM Desk · Kinect | 143/143 | 5.54 → 3.00 cm | 47/48 | 47/48 |
| TUM Long Office · Asus Xtion | 510/510 | 19.85 → 9.59 cm | 75/75 | 0/75 |
| TartanAir Night · 전방 | 18/83 | 1.82 → 2.68 cm | 11/17 | 11/17 |
| TartanAir Night · 우측 | 18/83 | 1.04 → 0.72 cm | 8/17 | 8/17 |

TartanAir Night의 APE는 자세를 추정한 18프레임에서 계산했다. [TUM Desk GIF](https://github.com/YooJuno/visual-slam/blob/main/docs/media/desk-relocalization.gif) · [실행별 JSON·CSV](https://github.com/YooJuno/visual-slam/tree/main/docs/results)

</details>

## 실행 방법과 출처

- **실행** · KITTI 영상 다운로드 → Stereo Depth 변환 → `--loop-mode off`와 `global` 비교 → `--grid`로 지도 저장. [README 실행 명령](https://github.com/YooJuno/visual-slam#kitti-장거리-도로와-루프-클로징)
- **KITTI** · Andreas Geiger, Philip Lenz, Raquel Urtasun 및 KITTI 팀의 영상과 기준 궤적을 사용했다. [KITTI 데이터와 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
- **추가 데이터** · [Málaga Urban](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/) · [TUM RGB-D](https://cvg.cit.tum.de/data/datasets/rgbd-dataset) · [TartanAir V2](https://tartanair.org/)
