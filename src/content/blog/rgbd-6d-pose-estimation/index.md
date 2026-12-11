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
summary: "RGB-D 영상의 물체 영역 선택부터 6D 자세 추정, 로봇 좌표 변환, 파지 오차 검증까지."
---

로봇이 물체를 집으려면 물체의 위치와 놓인 방향을 알아야 한다. 기준 좌표계에서 본 위치 3축과 회전 3축을 합쳐 **6D 자세**라고 한다.

예제는 공개 데이터셋 PhoCaL의 시퀀스 7에서 로봇 손목 카메라로 촬영한 과자 상자다. Perception Studio에서 프레임 80을 열어 파지 목표를 계산했다. 검증에는 같은 상자를 여러 위치에서 촬영한 프레임을 사용했다.

**물체 영역 선택 → 카메라 기준 자세 추정 → 로봇 기준 파지 목표 → 오차 검증**

## 물체 영역 선택

RGB 영상에서 상자 위의 한 점을 클릭하면 SAM 2.1이 여러 마스크를 제안한다. 각 마스크가 상자 전체를 담았는지 판단하기 위해 마스크 안의 픽셀을 카메라 좌표의 3D 점으로 바꾼다. [SAM 2 공식 저장소](https://github.com/facebookresearch/sam2)

정렬된 RGB-D 영상에서는 RGB에서 고른 픽셀과 같은 좌표에서 깊이를 읽을 수 있다. 광축 방향 깊이 `Z`와 카메라 내부 파라미터로 픽셀 `(u, v)`를 역투영한다. 아래 식의 `(X, Y, Z)` 단위는 m다.

```text
Z = depth_mm / 1000
X = (u - cx) × Z / fx
Y = (v - cy) × Z / fy
```

[![프레임 80의 깊이 영상과 카메라 X–Z 평면에 역투영한 점군. 두 패널의 십자 표시는 같은 점이다.](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)

*프레임 80에서 클릭한 픽셀 (432, 170). 깊이 558 mm.*

이렇게 얻은 후보별 점군의 3D 크기를 CAD와 비교한다. 프레임 80에서 SAM 점수가 가장 높은 마스크는 상자 표면의 무늬만 잡았다. 이 마스크의 3D 크기는 약 26 mm다. 실제 상자 CAD의 지름은 175 mm여서, 약 180 mm로 측정된 상자 전체 마스크를 골랐다.

[![같은 클릭에서 나온 SAM 최고 점수 마스크와 CAD 크기로 선택한 상자 전체 마스크](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)

## 카메라 기준 자세 추정

FoundationPose에 선택한 마스크, RGB-D 영상, 카메라 내부 행렬, 상자 CAD를 입력한다. 깊이로 초기 위치를 잡은 뒤 CAD를 여러 방향으로 놓아 자세 후보를 만든다. RefineNet이 각 후보의 렌더링을 관측 영상과 비교해 자세를 보정하고, ScoreNet이 보정된 후보의 순위를 매긴다. 가장 높은 순위의 후보가 카메라 기준 물체 자세 `T_C_O`다. [FoundationPose 논문](https://openaccess.thecvf.com/content/CVPR2024/papers/Wen_FoundationPose_Unified_6D_Pose_Estimation_and_Tracking_of_Novel_Objects_CVPR_2024_paper.pdf#page=5)

## 로봇 기준 파지 목표

`T_A_B`는 B 좌표를 A 좌표로 옮기는 변환이다. 손목이 움직이면 카메라의 베이스 기준 자세도 바뀐다. 촬영 시점의 손목 자세 `T_B_W`와 고정된 Hand–eye 보정값 `T_W_C`를 곱해 카메라의 베이스 기준 자세 `T_B_C`를 구한다. 이 변환을 앞에서 구한 `T_C_O`에 적용하면 상자의 베이스 기준 자세가 된다.

[![프레임 80에서 로봇 베이스 XY 평면에 투영한 베이스, 손목, 카메라, 물체 원점](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp?v=3)

*B는 베이스, W는 손목, C는 카메라, O는 물체. 점선은 손목과 카메라의 고정 관계.*

마지막으로 상자 기준으로 정한 파지 위치와 방향 `T_O_TCP`를 적용하면 그리퍼 공구 중심점(TCP)의 목표 자세 `T_B_TCP`를 얻는다.

```text
T_B_C   = T_B_W × T_W_C
T_B_O   = T_B_C × T_C_O
T_B_TCP = T_B_O × T_O_TCP
```

## 파지 목표 검증

### 영상에서 자세 비교

같은 상자를 서로 다른 위치에서 촬영한 프레임 0과 80의 자세를 비교했다. 각 영상 위에 추정 자세와 기준 자세로 CAD를 투영했다. 프레임 0에서는 CAD 윤곽이 상자와 대체로 겹쳤다. 화살표가 가리키는 상자의 +Z축은 기준 자세와 크게 달랐다.

[![프레임 0과 80의 흑백 영상 위에 겹친 추정과 기준 CAD 윤곽 및 물체 Z축. 프레임 0에서는 두 축이 서로 다른 방향을 가리킨다.](/content/images/blog/rgbd-6d-pose-estimation/pose-overlay.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/pose-overlay.webp?v=3)

*실선은 추정 자세, 점선은 기준 자세. 화살표는 영상에 투영한 물체의 +Z축.*

### 로봇 좌표에서 파지 오차 비교

이 회전 오차가 파지점에 미치는 영향을 보기 위해 공개 파지 주석에서 구한 오프셋 하나를 두 프레임에 동일하게 적용했다. 선택한 파지점은 상자 원점에서 102.4 mm 떨어져 있다. 추정한 상자 자세의 회전이 어긋나면 파지 오프셋도 함께 돌아가 그리퍼의 목표 위치가 달라진다. [MonoGraspNet 파지 데이터](https://sites.google.com/view/monograsp/dataset)

[![프레임 0과 80의 물체 원점에서 파지점까지 이어지는 벡터. 0번 프레임에서 기준과 추정 벡터가 크게 벌어진다.](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)

*원은 물체 원점, 사각형은 TCP. 베이스 XY 평면에 투영한 결과.*

표의 깊이 일치율은 렌더링한 유효 픽셀 중 관측 깊이와의 차이가 20 mm 미만인 픽셀의 비율이다. TCP 오차는 데이터셋의 파지 주석에 대한 3D 거리와 최소 회전각이다.

| 프레임 | 깊이 일치율 | TCP 위치 오차 | TCP 회전 오차 |
| --- | ---: | ---: | ---: |
| 0 | 95.9% | 175.8 mm | 118.2° |
| 80 | 96.4% | 6.9 mm | 2.0° |

### 시점 간 일관성

물체가 정지해 있으면 카메라 위치가 바뀌어도 로봇 베이스 기준의 물체 자세는 일정해야 한다. 프레임 0과 80의 베이스 기준 물체 원점은 0.61 mm 차이였고, 회전 차이는 120.15°였다. 프레임 80·140·200끼리 비교하면 위치 차이는 최대 1.23 mm, 회전 차이는 최대 0.96°였다. 같은 물체를 여러 시점에서 봤을 때 추정 방향이 크게 어긋난 프레임을 이렇게 찾을 수 있다.

[![네 프레임을 서로 비교한 베이스 기준 회전각과 위치 차이. 0번 프레임이 포함된 쌍에서만 큰 회전 차이가 나타난다.](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=3)

## 실험 입력

PhoCaL 시퀀스 7의 RealSense L515 기록과 `box_koala` CAD를 사용했다. 클릭 위치는 공개 물체 원점을 영상에 투영해 정했다. 기준 파지는 `/box_koala/transforms[579]`다. SpatialHub 0.1.8을 CPU로 실행해 프레임 0과 80에서 각각 252개 자세 후보를 평가했다. [PhoCaL 논문](https://arxiv.org/abs/2205.08811) · [데이터 형식](https://www.campar.in.tum.de/public_datasets/2022_cvpr_wang/README.html) · [시퀀스와 파지 주석](https://sites.google.com/view/monograsp/dataset) · [SpatialHub 런타임](https://spatialhub-ai.github.io/spatialhub/models/foundationpose/)

| 입력 | 시퀀스 7 파일 |
| --- | --- |
| RGB·깊이·내부 행렬 | `l515_rgb_undistorted/`, `l515_depth_undistorted/`, `intrinsics/l515_depth_undistorted.txt` |
| 손목 자세·Hand–eye | `ee_pose/<frame>.txt`, `extrinsics/ee_to_l515.txt` |
| 기준 물체·파지 자세 | `obj_poses/gt_pose-box-koala-refined.txt`, `grasps/grasps_info_base.h5` |
