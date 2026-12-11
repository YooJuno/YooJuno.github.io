---
title: "RGB-D 6D 물체 자세 추정"
slug: "rgbd-6d-pose-estimation"
date: "2026-12-11"
createdAt: "2026-12-11T11:28:21+09:00"
category: "Perception"
tags:
  - RGB-D
  - 6D Pose
  - Hand–eye Calibration
  - FoundationPose
  - SAM 2.1
summary: "RGB-D와 CAD로 물체의 위치·회전을 구하고, 로봇 베이스 기준 파지점 오차를 비교한 실험."
---

같은 상자를 두 시점에서 추정했더니 물체 원점은 **0.61 mm** 차이였고, 회전은 **120.15°** 차이였다. 자세가 틀어진 프레임에서는 로봇이 집어야 할 위치도 크게 달라졌다. Perception Studio에서 PhoCaL 녹화 데이터를 재생해 깊이 픽셀부터 파지 목표까지 계산하고, 오차가 어디서 커졌는지 확인했다.

## 깊이 픽셀의 3D 역투영

RGB 영상에서 고른 픽셀에 깊이를 연결하려면 두 영상이 같은 픽셀 좌표계에 정렬돼 있어야 한다. 광축 방향 깊이 `Z`와 카메라 내부 파라미터를 사용해 픽셀 `(u, v)`를 카메라 좌표 `(X, Y, Z)`로 바꾼다.

```text
Z = depth_mm / 1000
X = (u - cx) × Z / fx
Y = (v - cy) × Z / fy
```

[![프레임 80의 깊이 영상과 카메라 X–Z 평면에 역투영한 점군. 두 패널의 십자 표시는 같은 점이다.](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)

*프레임 80의 픽셀 (432, 170). 센서가 기록한 깊이는 558 mm.*

## CAD 크기를 이용한 마스크 선택

한 점을 클릭하면 SAM 2.1이 여러 마스크를 제안한다. 같은 클릭에서 모델 점수가 가장 높은 후보는 상자 표면의 작은 무늬를 잡았다. 두 후보의 유효 깊이를 역투영해 구한 3D 크기는 각각 약 26 mm와 180 mm였다. CAD 지름 175 mm에 가까운 상자 전체 마스크를 자세 추정에 사용했다. [SAM 2 공식 저장소](https://github.com/facebookresearch/sam2)

[![같은 클릭에서 나온 SAM 최고 점수 마스크와 CAD 크기로 선택한 상자 전체 마스크](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)

## CAD 기반 6D 자세 추정

FoundationPose는 RGB-D, 마스크, 내부 행렬, CAD를 입력으로 받아 물체의 카메라 기준 위치와 회전을 추정한다. 깊이에서 초기 위치를 잡고 여러 방향으로 놓인 CAD를 렌더링한다. RefineNet이 각 렌더링과 관측 영상을 비교해 후보 자세를 보정하고, ScoreNet이 보정된 후보의 순위를 매긴다. 이번 두 프레임에서는 SpatialHub 0.1.8의 CPU 실행으로 각각 252개 후보를 평가했다. [FoundationPose 논문](https://openaccess.thecvf.com/content/CVPR2024/papers/Wen_FoundationPose_Unified_6D_Pose_Estimation_and_Tracking_of_Novel_Objects_CVPR_2024_paper.pdf#page=5) · [SpatialHub 런타임](https://spatialhub-ai.github.io/spatialhub/models/foundationpose/)

[![프레임 0과 80의 흑백 영상 위에 겹친 추정과 기준 CAD 윤곽 및 물체 Z축. 프레임 0에서는 두 축이 서로 다른 방향을 가리킨다.](/content/images/blog/rgbd-6d-pose-estimation/pose-overlay.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/pose-overlay.webp?v=3)

*실선은 추정 자세, 점선은 데이터셋 기준 자세. 화살표는 카메라 영상에 투영한 물체의 +Z축.*

## Hand–eye 좌표 변환

`T_A_B`는 B 좌표를 A 좌표로 바꾸는 변환이다. 손목 장착 카메라는 촬영 시점의 손목 자세 `T_B_W`와 고정 보정값 `T_W_C`를 곱해 로봇 베이스 기준으로 옮긴다. 여기에 물체 자세 `T_C_O`와 물체 기준 파지 오프셋 `T_O_TCP`를 차례로 적용하면 로봇이 사용할 TCP(Tool Center Point) 목표 자세가 나온다.

```text
T_B_C   = T_B_W × T_W_C
T_B_O   = T_B_C × T_C_O
T_B_TCP = T_B_O × T_O_TCP
```

[![로봇 베이스 XY 평면에 투영한 베이스, 손목, 카메라, 물체 원점](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp?v=3)

*B는 베이스, W는 손목, C는 카메라, O는 물체. 점선은 손목과 카메라의 고정 변환 구간.*

## 파지점 오차

공개 파지 주석에서 구한 오프셋 하나를 두 프레임에 동일하게 적용했다. 이 TCP는 물체 원점에서 102.4 mm 떨어져 있다. 물체가 회전하면 이 오프셋도 함께 돌아가므로, 원점이 비슷한 위치에 있어도 TCP는 멀어질 수 있다. [MonoGraspNet 파지 데이터](https://sites.google.com/view/monograsp/dataset)

[![프레임 0과 80의 물체 원점에서 파지점까지 이어지는 벡터. 0번 프레임에서 기준과 추정 벡터가 크게 벌어진다.](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)

*원은 물체 원점, 사각형은 TCP. 기준 물체 원점을 중심으로 베이스 XY 평면에 투영.*

| 프레임 | 깊이 일치율 | TCP 위치 오차 | TCP 회전 오차 |
| --- | ---: | ---: | ---: |
| 0 | 95.9% | 175.8 mm | 118.2° |
| 80 | 96.4% | 6.9 mm | 2.0° |

깊이 일치율은 최종 자세로 렌더링한 유효 픽셀 중 관측 깊이와 20 mm 미만으로 일치한 비율이다. 두 프레임의 일치율은 비슷했지만 0번은 CAD 윤곽이 물체에 맞아 보이지만 축 방향이 크게 어긋났다. 표의 TCP 오차는 공개 파지 주석과 비교한 3D 거리와 최소 회전각이다.

## 다중 시점 검증

정지 물체라면 카메라가 움직여도 베이스 기준 자세는 일정해야 한다. 네 프레임에서 구한 자세를 베이스 좌표로 비교하니 80·140·200번은 서로 1.23 mm, 0.96° 이내였다. 0번은 다른 세 시점과 회전이 약 120° 달랐다. 시점 간 비교로 이런 방향 이상치를 찾고, 절대 오차는 별도의 기준 자세와 비교한다.

[![네 프레임을 서로 비교한 베이스 기준 회전각과 위치 차이. 0번 프레임이 포함된 쌍에서만 큰 회전 차이가 나타난다.](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=3)

## 실험 입력

PhoCaL 시퀀스 7의 RealSense L515 기록과 `box_koala` CAD를 사용했다. 클릭 위치는 공개 물체 원점을 영상에 투영해 정했다. 기준 파지는 `/box_koala/transforms[579]`다. [PhoCaL 논문](https://arxiv.org/abs/2205.08811) · [데이터 형식](https://www.campar.in.tum.de/public_datasets/2022_cvpr_wang/README.html) · [시퀀스와 파지 주석](https://sites.google.com/view/monograsp/dataset)

| 입력 | 시퀀스 7 파일 |
| --- | --- |
| RGB·깊이·내부 행렬 | `l515_rgb_undistorted/`, `l515_depth_undistorted/`, `intrinsics/l515_depth_undistorted.txt` |
| 손목 자세·Hand–eye | `ee_pose/<frame>.txt`, `extrinsics/ee_to_l515.txt` |
| 기준 물체·파지 자세 | `obj_poses/gt_pose-box-koala-refined.txt`, `grasps/grasps_info_base.h5` |
