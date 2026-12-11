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
summary: "RGB-D 물체 자세 추정, Hand–eye 좌표 변환, TCP 오차 검증."
---

**6D 물체 자세**는 기준 좌표계에서 본 물체의 위치 3축과 회전 3축이다. RGB-D 영상과 CAD로 카메라 기준 자세를 추정하고, Hand–eye 보정을 거쳐 로봇 베이스 기준 파지 목표를 계산했다. 실험은 Perception Studio의 개발 빌드와 PhoCaL 녹화 자료를 사용했다.

[![RGB와 깊이에서 마스크와 카메라 기준 6D 자세를 구해 로봇 기준 TCP로 변환하는 흐름](/content/images/blog/rgbd-6d-pose-estimation/rgbd-to-tcp.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/rgbd-to-tcp.webp?v=2)

## RGB-D 역투영

정합된 RGB와 깊이 영상에서는 같은 픽셀이 같은 시선을 가리킨다. 깊이값을 m로 바꾼 뒤 초점 거리 `fx`, `fy`와 주점 `cx`, `cy`로 픽셀 `(u, v)`를 역투영한다. `Z`는 카메라 광축 방향 깊이다.

```text
Z = depth_mm / 1000
X = (u - cx) × Z / fx
Y = (v - cy) × Z / fy
```

[![80번 프레임에서 클릭한 깊이 픽셀과 같은 측정점을 나타낸 카메라 X–Z 점군](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp?v=2)

## 물체 분할과 마스크 선택

SAM 2.1의 점 프롬프트는 클릭 한 점에서 여러 범위의 마스크를 만든다. 80번 프레임의 최고 점수 마스크는 상자 표면의 무늬를 잡았다. 마스크 안 깊이로 계산한 3D 크기를 CAD 지름 **175 mm**와 비교해 상자 전체 후보를 골랐다. [Meta SAM 2](https://github.com/facebookresearch/sam2)

[![같은 점에서 생성한 작은 인쇄 무늬 마스크와 CAD 지름에 가까운 상자 전체 마스크](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp?v=2)

CAD 크기로 선택한 80번 프레임의 두 마스크는 **98.9% IoU**로 겹쳤다. 네 프레임의 Apple Silicon CPU 실행 시간 중앙값은 모델 로딩 포함 **Meta PyTorch 2.96초, 양자화 ONNX 1.21초**였다. [ONNX 비교 모델](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX/tree/814a066640debee5a91e70aa401fb8e17e030503)

## 6D 자세와 Hand–eye 변환

FoundationPose는 RGB, 깊이, 마스크, 내부 행렬, CAD를 받아 `T_camera_object`를 추정한다. macOS에서 SpatialHub 0.1.8을 ONNX Runtime CPU로 실행했다. [FoundationPose](https://github.com/NVlabs/FoundationPose) · [SpatialHub](https://spatialhub-ai.github.io/spatialhub/models/foundationpose/)

`T_A_B`는 B 좌표를 A 좌표로 바꾸는 행렬이다. 손목 장착 카메라에서는 촬영 시점의 손목 자세 `T_base_tool`과 고정된 Hand–eye 보정값 `T_tool_camera`를 곱해 카메라의 베이스 기준 자세를 구한다. TCP는 지정한 파지 자세의 공구 중심 프레임이다.

[![TCP에서 물체, 카메라, 손목을 거쳐 로봇 베이스까지 이어지는 좌표 변환](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp?v=2)

```python
T_base_camera = T_base_tool @ T_tool_camera
T_base_object = T_base_camera @ T_camera_object
T_base_tcp = T_base_object @ T_object_tcp
```

[![Perception Studio의 측정 점군, 정렬된 CAD, 계산된 TCP 좌표축](/content/images/blog/rgbd-6d-pose-estimation/studio-tcp.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/studio-tcp.webp?v=2)

## TCP 오차 평가

공개 파지 후보 하나를 물체 기준 오프셋 `T_object_tcp`로 바꿔 두 프레임에 동일하게 적용했다. 파지 주석과 비교해 원점 사이 거리와 최소 회전각을 구했다. 그래프의 점선은 실험 기준 20 mm와 15°를 나타낸다. [MonoGraspNet 파지 주석](https://sites.google.com/view/monograsp/dataset)

| 프레임 | 깊이 일치율 | TCP 위치 오차 | TCP 회전 오차 |
| --- | ---: | ---: | ---: |
| 0 | 95.9% | 175.8 mm | 118.2° |
| 80 | 96.4% | 6.9 mm | 2.0° |

[![두 프레임의 TCP 위치·회전 오차를 실험 기준과 비교한 그래프](/content/images/blog/rgbd-6d-pose-estimation/tcp-reference-errors.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/tcp-reference-errors.webp?v=2)

0번은 깊이 일치율이 높았지만 자세 방향이 크게 틀렸다. 물체 중심에서 떨어진 파지점은 물체가 회전할 때 위치도 바뀐다. 80번을 Meta 원본 마스크로 다시 실행한 오차는 6.9 mm·2.0°였다.

## 다중 시점 일치도

같은 정지 물체를 촬영한 네 프레임의 추정 자세를 로봇 베이스에서 비교했다. 80·140·200번은 서로 **1.23 mm·0.96° 이내**였다. 0번은 세 프레임과 위치가 1.5 mm 이내로 비슷했지만 회전은 약 120° 달랐다. 이 비교는 추정 자세의 시점 간 재현성을 보여준다.

[![네 시점의 위치와 회전 차이를 표시한 행렬. 0번 프레임의 회전이 다른 세 시점과 약 120도 다르다](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=2)](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp?v=2)

## 실습 데이터

PhoCaL 시퀀스 7의 RealSense L515 기록에서 0·80·140·200번 프레임과 `box_koala` CAD를 사용했다. 클릭 좌표는 공개 물체 위치를 영상에 투영한 점을 참고해 정했다. 80번 프레임의 클릭은 `(432, 170)`, 기준 파지는 `box_koala/transforms[579]`다. [PhoCaL 논문](https://arxiv.org/abs/2205.08811) · [시퀀스별 RGB-D와 파지 주석](https://sites.google.com/view/monograsp/dataset)

| 입력 | 시퀀스 7 파일 |
| --- | --- |
| 정합 RGB·깊이·내부 행렬 | `l515_rgb_undistorted/`, `l515_depth_undistorted/`, `intrinsics/l515_depth_undistorted.txt` |
| 손목 자세와 Hand–eye | `ee_pose/<frame>.txt`, `extrinsics/ee_to_l515.txt` |
| 물체·파지 기준 자세 | `obj_poses/gt_pose-box-koala-refined.txt`, `grasps/grasps_info_base.h5` |
