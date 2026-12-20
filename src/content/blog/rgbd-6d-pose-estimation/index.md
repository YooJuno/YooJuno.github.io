---
title: "6D Object Pose Estimation"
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
summary: "상자 윤곽이 거의 겹쳐도 그리퍼 위치가 175.8 mm 빗나간 원인을 PhoCaL의 네 시점에서 확인했다."
updated: "2026-12-20"
---

과자 상자를 찍은 두 장의 사진에 3D 모델을 겹쳐 봤다. 왼쪽도 오른쪽도 상자 테두리가 꽤 잘 맞는다. 그런데 이 자세를 그대로 써서 그리퍼가 갈 위치를 계산하면 왼쪽은 **175.8 mm**, 오른쪽은 **6.9 mm** 빗나간다.

<figure class="post-figure">

[![PhoCaL 프레임 0과 80에서 추정한 상자 윤곽과 기준 윤곽. 왼쪽 사진의 두 화살표는 서로 반대쪽을 향한다.](/content/images/blog/rgbd-6d-pose-estimation/pose-overlay.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/pose-overlay.webp?v=3)

<figcaption>실선은 추정값, 점선은 기준값이다. 상자 중앙에서 뻗은 화살표는 물체 좌표계의 +Z축이다. 왼쪽에서는 실선 화살표만 왼쪽을 가리킨다.</figcaption>
</figure>

두 사진은 [PhoCaL](https://arxiv.org/abs/2205.08811) 시퀀스 7에서 로봇 손목의 카메라가 같은 상자를 다른 위치에서 본 장면이다. Perception Studio에서 두 프레임을 따로 처리한 뒤, 같은 파지점을 적용했다. 여기서 비교한 값은 로봇에 보낼 **목표 자세의 오차**다. 그리퍼를 움직여 집기 성공률을 측정한 실험은 아니다.

## 테두리가 맞아도 파지점이 달라지는 이유

상자 한가운데에 점을 하나 찍고, 그 점에서 10 cm 떨어진 곳에 다른 점을 찍었다고 하자. 첫 번째 점을 중심으로 상자를 바닥에서 120° 돌리면 중심은 제자리에 있지만 두 번째 점은 원래 자리에서 약 17.3 cm 벗어난다. 반지름 10 cm인 원에서 120°에 해당하는 현의 길이 `2 × 10 × sin(60°)`다.

실험에 쓴 [파지 주석](https://sites.google.com/view/monograsp/dataset)에서도 그리퍼의 공구 중심점(TCP)은 상자 원점에서 **102.4 mm** 떨어져 있다. 상자에 고정된 이 점이 회전하면 아래 그림처럼 이동한다.

<figure class="post-figure">

[![로봇 베이스 XY 평면에 표시한 물체 원점과 공구 중심점. 프레임 0은 두 사각형이 멀리 떨어지고 프레임 80은 거의 겹친다.](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/tcp-offset-displacement.webp?v=3)

<figcaption>원은 상자 원점, 사각형은 TCP다. 왼쪽 그림에서 두 원은 가까워도 두 사각형은 멀다. 그림은 베이스의 XY 평면에 투영했고 표의 위치 오차는 3차원에서 계산했다.</figcaption>
</figure>

| 프레임 | 깊이 일치율 | TCP 위치 오차 | TCP 회전 오차 |
| --- | ---: | ---: | ---: |
| 0 | 95.9% | 175.8 mm | 118.2° |
| 80 | 96.4% | 6.9 mm | 2.0° |

깊이 일치율은 CAD를 렌더링한 유효 픽셀 중 관측 깊이와의 차이가 20 mm 미만인 비율이다. 두 프레임의 차이는 0.5%p에 불과하다. 카메라에서 보이는 표면이 비슷하면 이 수치만으로 상자를 어느 방향에서 잡게 될지 구분하기 어렵다.

## 한 번의 클릭에서 상자 전체 찾기

오차가 작았던 80번 프레임으로 계산 순서를 따라가 보자. RGB 영상에서 상자를 한 번 클릭했더니 [SAM 2.1](https://github.com/facebookresearch/sam2)이 여러 영역을 제안했다. 가장 높은 점수를 받은 마스크가 의외로 작았다.

<figure class="post-figure">

[![한 번의 클릭에서 나온 두 마스크. 왼쪽은 과자 상자의 무늬만 감싸고 오른쪽은 상자 전체를 감싼다.](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=3)

<figcaption>왼쪽 윤곽은 상자 가운데 인쇄된 그림을 따라간다. 오른쪽 윤곽은 윗면부터 아랫면까지 이어진다.</figcaption>
</figure>

어느 쪽을 쓸지 정하려고 실제 크기를 비교했다. RGB 영상과 깊이 영상이 정렬돼 있으므로 클릭한 픽셀 `(432, 170)`에서 바로 깊이 **558 mm**를 읽을 수 있다. [카메라 투영식](/blog/lidar-camera-projection/)에서 이번에는 픽셀과 깊이를 알고 있다. 카메라의 주점 `(cx, cy)`와 픽셀 단위 초점거리 `(fx, fy)`를 넣고 X, Y에 대해 풀면 된다.

```text
Z = 558 / 1000 = 0.558 m
X = (432 - cx) × Z / fx
Y = (170 - cy) × Z / fy
```

<figure class="post-figure">

[![왼쪽 깊이 영상의 한 픽셀을 오른쪽 카메라 X–Z 평면의 3차원 점으로 역투영한 결과](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=3)

<figcaption>양쪽의 십자 표시가 같은 점이다. 오른쪽에서는 영상의 세로 좌표 대신 카메라 앞쪽 깊이 Z를 세로축에 그렸다.</figcaption>
</figure>

같은 계산을 마스크 안의 유효한 픽셀에 반복하면 영역마다 점군을 얻는다. 첫 번째 영역의 3D 크기는 약 26 mm, 두 번째는 약 180 mm였다. 상자 CAD의 지름이 175 mm라서 두 번째 마스크를 선택했다.

## 카메라에서 로봇 베이스까지

[FoundationPose](https://nvlabs.github.io/FoundationPose/)에 이 마스크와 RGB-D 영상, 카메라 내부 행렬, 상자 CAD를 넣었다. 깊이로 초기 위치를 정하고 모델을 여러 방향으로 돌려 본다. RefineNet이 각 후보의 렌더링과 실제 영상을 비교해 자세를 고치고, ScoreNet이 후보의 순위를 매긴다. 이때 얻는 값이 카메라에서 본 상자의 위치 3축과 회전 3축, 즉 **6D 자세** `T_C_O`다.

이제 손목에 달린 카메라를 움직여도 같은 기준에서 위치를 비교할 수 있도록 로봇 베이스로 좌표를 옮긴다. `T_A_B`는 B 좌표를 A 좌표로 바꾸는 행렬이다. 아래 식은 오른쪽부터 읽으면 된다.

```text
T_B_TCP = T_B_W × T_W_C × T_C_O × T_O_TCP
```

| 변환 | 이 실험에서 값을 얻은 곳 |
| --- | --- |
| `T_O_TCP` | 상자 원점에서 102.4 mm 떨어진 파지 주석 |
| `T_C_O` | 프레임별로 추정한 상자의 자세 |
| `T_W_C` | 손목과 카메라 사이의 고정된 Hand–eye 보정값 |
| `T_B_W` | 촬영 순간에 기록한 로봇 손목 자세 |

기준 파지와 계산한 파지의 위치 차이는 두 TCP 사이의 거리로, 방향 차이는 두 자세를 일치시키는 최소 회전각으로 구했다. 첫 표의 오차가 이 결과다.

## 기준 자세를 모를 때

여기서는 상자를 그대로 두고 카메라만 옮겼다. 그러면 로봇 베이스에서 본 상자 자세 `T_B_O`는 어느 프레임에서 계산해도 같아야 한다. 실제로 0번과 80번에서 추정한 상자 원점은 0.61 mm밖에 차이 나지 않았다. 두 프레임에서 추정한 방향은 **120.15°** 벌어졌다.

| 비교한 프레임 | 원점 사이 거리 | 회전 차이 |
| --- | ---: | ---: |
| 0 ↔ 80 | 0.61 mm | 120.15° |
| 0 ↔ 140 | 0.93 mm | 119.56° |
| 0 ↔ 200 | 1.48 mm | 120.04° |
| 80 ↔ 140 | 0.36 mm | 0.67° |
| 80 ↔ 200 | 1.23 mm | 0.96° |
| 140 ↔ 200 | 1.03 mm | 0.79° |

0번을 빼면 세 시점의 회전 차이가 모두 1° 이내로 모인다. 이런 경우에는 0번의 물체 축과 파지점을 먼저 다시 본다. 같은 방향으로 잘못 추정한 결과가 여러 번 나올 수도 있으므로 시점 간 일관성만으로 절대 오차를 알 수는 없다.

## 실험 입력

PhoCaL 시퀀스 7의 RealSense L515 기록과 `box_koala` CAD를 사용했다. 클릭 위치는 공개 물체 원점을 영상에 투영해 정했다. 기준 파지는 `/box_koala/transforms[579]`다. SpatialHub 0.1.8을 CPU로 실행해 프레임 0과 80에서 각각 252개 자세 후보를 평가했다. [PhoCaL 논문](https://arxiv.org/abs/2205.08811) · [데이터 형식](https://www.campar.in.tum.de/public_datasets/2022_cvpr_wang/README.html) · [시퀀스와 파지 주석](https://sites.google.com/view/monograsp/dataset) · [SpatialHub 런타임](https://spatialhub-ai.github.io/spatialhub/models/foundationpose/)

| 입력 | 시퀀스 7 파일 |
| --- | --- |
| RGB·깊이·내부 행렬 | `l515_rgb_undistorted/`, `l515_depth_undistorted/`, `intrinsics/l515_depth_undistorted.txt` |
| 손목 자세·Hand–eye | `ee_pose/<frame>.txt`, `extrinsics/ee_to_l515.txt` |
| 기준 물체·파지 자세 | `obj_poses/gt_pose-box-koala-refined.txt`, `grasps/grasps_info_base.h5` |
