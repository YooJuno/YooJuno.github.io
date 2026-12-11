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
summary: "RGB-D와 CAD를 이용한 6D 자세 추정, Hand–eye 좌표 변환, 로봇 파지 오차 평가."
---

로봇이 물체를 집으려면 물체의 위치와 놓인 방향을 알아야 한다. 기준 좌표계에서 본 위치 3축과 회전 3축을 합쳐 **6D 자세**라고 한다.

RGB-D 영상과 CAD 모델로 물체의 카메라 기준 자세를 추정한다. 카메라가 로봇 손목에 달린 경우, 촬영 시점의 손목 자세와 Hand–eye 보정값으로 물체 자세를 로봇 베이스 좌표계에 옮긴다. 여기에 물체를 기준으로 정한 파지 위치와 방향을 적용하면 그리퍼의 목표 자세를 구할 수 있다.

## 깊이 픽셀의 3D 역투영

RGB 영상에서 고른 픽셀에 깊이를 연결하려면 두 영상이 같은 픽셀 좌표계에 정렬돼 있어야 한다. 광축 방향 깊이 `Z`와 카메라 내부 파라미터를 사용해 픽셀 `(u, v)`를 카메라 좌표 `(X, Y, Z)`로 바꾼다.

```text
Z = depth_mm / 1000
X = (u - cx) × Z / fx
Y = (v - cy) × Z / fy
```

[![프레임 80의 깊이 영상과 카메라 X–Z 평면에 역투영한 점군. 두 패널의 십자 표시는 같은 점이다.](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)

*PhoCaL 시퀀스 7의 프레임 80. 표시한 픽셀 (432, 170)의 깊이는 558 mm.*

## CAD 크기를 이용한 마스크 선택

한 점을 클릭하면 SAM 2.1이 여러 마스크를 제안한다. PhoCaL 프레임 80에서 모델 점수가 가장 높은 후보는 상자 표면의 작은 무늬를 잡았다. 마스크 안의 깊이 픽셀로 구한 3D 크기는 무늬 후보가 약 26 mm, 상자 전체 후보가 약 180 mm였다. CAD 지름 175 mm에 가까운 상자 전체 마스크를 자세 추정에 사용했다. [SAM 2 공식 저장소](https://github.com/facebookresearch/sam2)

[![같은 클릭에서 나온 SAM 최고 점수 마스크와 CAD 크기로 선택한 상자 전체 마스크](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)

## CAD 기반 6D 자세 추정

FoundationPose는 RGB-D, 마스크, 카메라 내부 행렬, CAD를 입력으로 받아 물체의 카메라 기준 위치와 회전을 추정한다. 깊이에서 초기 위치를 잡고 여러 방향으로 놓인 CAD를 렌더링한다. RefineNet이 각 렌더링과 관측 영상을 비교해 후보 자세를 보정하고, ScoreNet이 보정된 후보의 순위를 매긴다. [FoundationPose 논문](https://openaccess.thecvf.com/content/CVPR2024/papers/Wen_FoundationPose_Unified_6D_Pose_Estimation_and_Tracking_of_Novel_Objects_CVPR_2024_paper.pdf#page=5)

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

Perception Studio에서 PhoCaL 시퀀스 7을 재생해, 같은 상자를 서로 다른 카메라 위치에서 촬영한 프레임 0과 80을 비교했다. 공개 파지 주석에서 구한 오프셋 하나를 두 프레임에 동일하게 적용했다. 이 TCP는 물체 원점에서 102.4 mm 떨어져 있다. 물체 자세의 회전이 어긋나면 이 오프셋도 함께 돌아가므로 파지 위치에 오차가 생긴다. [MonoGraspNet 파지 데이터](https://sites.google.com/view/monograsp/dataset)

[![프레임 0과 80의 물체 원점에서 파지점까지 이어지는 벡터. 0번 프레임에서 기준과 추정 벡터가 크게 벌어진다.](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)

*원은 물체 원점, 사각형은 TCP. 기준 물체 원점을 중심으로 베이스 XY 평면에 투영.*

| 프레임 | 깊이 일치율 | TCP 위치 오차 | TCP 회전 오차 |
| --- | ---: | ---: | ---: |
| 0 | 95.9% | 175.8 mm | 118.2° |
| 80 | 96.4% | 6.9 mm | 2.0° |

깊이 일치율은 렌더링한 유효 픽셀 중 관측 깊이와의 차이가 20 mm 미만인 비율이다. 프레임 0의 CAD 윤곽은 실제 물체와 대부분 겹친다. 앞의 CAD 투영 그림에서 물체의 +Z축을 보면 기준 자세와 방향이 크게 다르다. 표의 TCP 오차는 공개 파지 주석과 비교한 3D 거리와 최소 회전각이다.

## 다중 시점 검증

정지한 물체는 어느 시점에서 촬영해도 로봇 베이스 기준으로 같은 자세가 나와야 한다. 프레임 0과 80의 추정값을 이 좌표계에서 비교했을 때 물체 원점 간 거리는 0.61 mm, 회전 차이는 120.15°였다. 프레임 80·140·200끼리는 위치가 최대 1.23 mm, 회전은 최대 0.96° 차이였다. 시점 간 비교로 추정값의 일관성을 확인하고, 절대 오차는 데이터셋의 기준 자세와 비교해 계산한다.

[![네 프레임을 서로 비교한 베이스 기준 회전각과 위치 차이. 0번 프레임이 포함된 쌍에서만 큰 회전 차이가 나타난다.](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=3)

## 실험 입력

PhoCaL 시퀀스 7의 RealSense L515 기록과 `box_koala` CAD를 사용했다. 클릭 위치는 공개 물체 원점을 영상에 투영해 정했다. 기준 파지는 `/box_koala/transforms[579]`다. SpatialHub 0.1.8을 CPU로 실행해 프레임 0과 80에서 각각 252개 자세 후보를 평가했다. [PhoCaL 논문](https://arxiv.org/abs/2205.08811) · [데이터 형식](https://www.campar.in.tum.de/public_datasets/2022_cvpr_wang/README.html) · [시퀀스와 파지 주석](https://sites.google.com/view/monograsp/dataset) · [SpatialHub 런타임](https://spatialhub-ai.github.io/spatialhub/models/foundationpose/)

| 입력 | 시퀀스 7 파일 |
| --- | --- |
| RGB·깊이·내부 행렬 | `l515_rgb_undistorted/`, `l515_depth_undistorted/`, `intrinsics/l515_depth_undistorted.txt` |
| 손목 자세·Hand–eye | `ee_pose/<frame>.txt`, `extrinsics/ee_to_l515.txt` |
| 기준 물체·파지 자세 | `obj_poses/gt_pose-box-koala-refined.txt`, `grasps/grasps_info_base.h5` |
