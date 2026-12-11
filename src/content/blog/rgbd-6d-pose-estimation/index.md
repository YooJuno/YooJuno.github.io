---
title: "RGB-D 기반 6D 물체 자세 추정과 로봇 파지 좌표 변환"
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
summary: "RGB-D 물체 분할, 6D 자세 추정, Hand–eye 보정을 거쳐 로봇 기준 TCP 좌표를 계산하고 실측 데이터로 오차를 검증."
---

카메라가 관측한 물체의 3차원 위치와 방향을 구하는 작업을 **6D 물체 자세 추정**(6D Object Pose Estimation)이라고 한다. 로봇의 파지 목표를 계산하려면 이 자세를 로봇 베이스 좌표로 옮기고, 물체 기준으로 지정한 공구의 위치와 방향을 적용한다.

깊이에서 점군을 만드는 단계부터 물체 마스크, CAD 기반 자세 추정, Hand–eye 보정, TCP 변환까지 순서대로 살펴본다. 각 단계의 출력은 Perception Studio의 3D Machine Vision 개발 빌드에서 PhoCaL 시퀀스 7을 재생해 확인했다.

[![RGB와 깊이 캡처에서 픽셀 마스크, 카메라 기준 6D 자세, 로봇 기준 TCP 목표로 이어지는 네 단계](/content/images/blog/rgbd-6d-pose-estimation/rgbd-to-tcp.webp)](/content/images/blog/rgbd-6d-pose-estimation/rgbd-to-tcp.webp)

## 깊이 픽셀을 점군으로 바꾸기

깊이 영상의 `(u, v)`에는 픽셀의 카메라 **Z축 깊이**가 들어 있다. 시퀀스 7에서는 mm로 저장된 값을 m로 바꾼 뒤, 내부 행렬 `K`로 픽셀을 3D에 역투영했다. 초점 거리 `fx`, `fy`는 픽셀이 얼마나 넓게 퍼지는지, 주점 `cx`, `cy`는 광축이 영상에 닿는 위치를 정한다.

```text
Z = depth_mm / 1000
X = (u - cx) × Z / fx
Y = (v - cy) × Z / fy
```

[![PhoCaL 80번 프레임의 깊이 영상과 같은 픽셀들을 카메라 X–Z 평면에 역투영한 실측 점군](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp)](/content/images/blog/rgbd-6d-pose-estimation/depth-to-camera.webp)

왼쪽의 십자는 실제로 클릭한 픽셀이다. 오른쪽 십자는 같은 측정점을 카메라 좌표에 그린 위치다. RGB에 찍은 마스크를 깊이에 적용하려면 두 영상에서 같은 픽셀이 같은 시선을 가리켜야 한다. 해상도가 같아도 보정이나 정합이 어긋나면 물체 바깥의 깊이가 섞인다.

## 물체 마스크와 CAD로 입력 범위 정하기

**SAM 2.1**에는 영상과 물체 위의 클릭 한 점을 넣었다. 한 점에서 전체 상자, 상자 일부, 인쇄 무늬처럼 범위가 다른 후보가 나올 수 있다. 80번 프레임에서 Meta 모델의 최고 점수 후보는 상자 앞면의 작은 무늬를 잡았다. 앱에서는 후보 마스크 안의 깊이로 3D 크기를 구하고, CAD 지름 **175 mm**에 가까운 후보를 앞에 놓았다.

[![같은 클릭에서 Meta 모델의 최고 점수 마스크는 작은 인쇄 무늬를, CAD 지름으로 정렬한 마스크는 상자 전체를 감싼다](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp)](/content/images/blog/rgbd-6d-pose-estimation/point-mask-candidates.webp)

Meta 원본 PyTorch 실행기와 양자화 ONNX 실행기를 같은 네 이미지·같은 픽셀에서 비교했다. 80번 프레임에서 CAD 크기로 고른 두 마스크의 IoU는 **98.9%**. IoU는 두 마스크의 교집합을 합집합으로 나눈 값이다. 여기서는 두 실행 결과의 겹침을 뜻한다. Apple Silicon CPU에서 새 프로세스와 모델 로딩을 포함한 시간 중앙값은 **Meta PyTorch 2.96초, ONNX 1.21초**였다. [Meta SAM 2 구현](https://github.com/facebookresearch/sam2) · [비교에 사용한 ONNX 모델](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX/tree/814a066640debee5a91e70aa401fb8e17e030503)

## 카메라 기준 6D 자세와 Hand–eye 변환

**6D 자세**는 물체의 위치 3축과 방향 3축이다. 이번 경우 FoundationPose에 RGB, 깊이, 선택한 마스크, 내부 행렬과 CAD를 넣어 카메라가 본 물체 자세 `T_camera_object`를 추정했다. macOS에서는 SpatialHub 0.1.8의 ONNX Runtime CPU 구현을 사용했다. [FoundationPose 원논문 구현](https://github.com/NVlabs/FoundationPose) · [SpatialHub 실행기](https://spatialhub-ai.github.io/spatialhub/models/foundationpose/)

[![TCP에서 물체, 카메라, 손목을 거쳐 로봇 베이스로 좌표를 옮기는 네 변환의 순서](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp)](/content/images/blog/rgbd-6d-pose-estimation/handeye-chain.webp)

`T_A_B`는 **B의 좌표를 A에서 본 좌표로** 바꾸는 4×4 행렬이다. 식을 오른쪽부터 읽으면 공구 중심점(TCP)을 물체, 카메라, 손목, 로봇 베이스 순서로 옮긴다. 여기서 `tool`은 녹화에 쓰인 손목 프레임, `TCP`는 지정한 파지 자세의 공구 중심 프레임이다.

```python
T_base_camera = T_base_tool @ T_tool_camera
T_base_object = T_base_camera @ T_camera_object
T_base_tcp = T_base_object @ T_object_tcp
```

Hand–eye 보정값 `T_tool_camera`는 같은 장착 상태에서 고정된다. `T_base_tool`은 카메라가 붙은 손목이 움직이므로 프레임마다 바뀐다. 두 행렬을 먼저 곱하면 촬영 당시 카메라의 베이스 기준 위치와 방향이 나온다.

[![Perception Studio에서 측정 점군과 CAD를 겹쳐 보고 베이스 기준 파지 목표의 TCP 축을 표시한 화면](/content/images/blog/rgbd-6d-pose-estimation/studio-tcp.webp)](/content/images/blog/rgbd-6d-pose-estimation/studio-tcp.webp)

실험의 `T_object_tcp`는 MonoGraspNet이 공개한 파지 후보 하나를 물체 기준으로 바꿔 두 프레임에 공통으로 적용한 값이다. 평가 대상은 **같은 파지를 추정 물체 자세에 붙였을 때의 좌표 오차**다. 그림 속 TCP 축은 선택한 파지 후보의 위치와 방향을 표시한다. [MonoGraspNet 파지 주석 구조](https://sites.google.com/view/monograsp/dataset)

## TCP 위치와 회전 오차 평가

두 프레임에 같은 ONNX 마스크 방식과 FoundationPose를 적용했다. 계산한 TCP와 공개 파지 주석의 **원점 사이 거리**를 위치 오차로, 두 방향을 맞추는 데 필요한 **최소 회전각**을 회전 오차로 계산했다. 검토 기준은 이 실험에서 정한 20 mm·15°다.

| 프레임 | 깊이 일치율 | TCP 위치 오차 | TCP 회전 오차 |
| --- | ---: | ---: | ---: |
| 0 | 95.9% | 175.8 mm | 118.2° |
| 80 | 96.4% | 6.9 mm | 2.0° |

[![0번 프레임의 TCP 오차 175.8 mm와 118.2도, 80번 프레임의 6.9 mm와 2.0도를 검토 기준과 비교한 막대그래프](/content/images/blog/rgbd-6d-pose-estimation/tcp-reference-errors.webp)](/content/images/blog/rgbd-6d-pose-estimation/tcp-reference-errors.webp)

0번 프레임은 깊이 일치율이 95.9%여도 물체 방향이 크게 틀렸다. 회전 오차는 공구 방향뿐 아니라 **물체 중심에서 떨어진 파지점의 위치**도 바꾼다. 80번을 Meta 원본 마스크로 다시 실행했을 때도 TCP 오차는 6.9 mm·2.0°였다.

## 여러 시점에서 물체 자세 대조하기

고정된 물체를 다른 위치에서 촬영하면 `T_camera_object`는 달라진다. 촬영 시점의 손목 자세와 Hand–eye를 적용한 뒤에는 같은 베이스에서 두 물체 자세를 비교할 수 있다. 쌍별 위치·회전 차이는 추정한 자세끼리 계산했다.

[![0번 프레임이 다른 세 프레임과 약 120도 차이 나고 80·140·200번 프레임은 위치 1.23 mm·회전 0.96도 이내에서 일치하는 비교 행렬](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp)](/content/images/blog/rgbd-6d-pose-estimation/view-consistency-matrix.webp)

80·140·200번 프레임은 서로 **최대 1.23 mm·0.96°** 차이였다. 0번 프레임은 위치 차이가 모두 1.5 mm 이내였지만, 회전은 세 프레임 모두와 약 120° 달랐다. 위치와 방향을 따로 비교하니 같은 물체를 거의 같은 곳에서 찾은 경우에도 자세 불일치를 드러낼 수 있었다. 시점 간 비교는 재현성을 보여주고, 절대 정확도는 앞 절처럼 외부 기준과 대조해 판단한다.

## 실습 데이터와 재현 순서

실습에 사용한 **PhoCaL**은 반사체·투명체·대칭 물체가 섞인 장면의 6D 자세 추정을 평가하는 데이터셋이다. 8개 범주의 물체 모델 60종과 24개 시퀀스로 구성된다. 연구팀은 로봇 손목에 장착한 카메라를 움직이며 RGB·깊이·편광과 손목 자세를 기록했다. 위 실험은 시퀀스 7의 RealSense L515 RGB와 깊이를 사용했다. [PhoCaL 논문](https://arxiv.org/abs/2205.08811) · [공식 데이터 설명](https://www.campar.in.tum.de/public_datasets/2022_cvpr_wang/README.html)

| 시퀀스 7 파일 | 사용한 값 |
| --- | --- |
| `l515_rgb_undistorted/`와 `l515_depth_undistorted/` | 같은 프레임 번호의 정합된 RGB와 16비트 깊이 영상 |
| `intrinsics/l515_depth_undistorted.txt` | 초점 거리와 주점이 들어 있는 카메라 내부 행렬 `K` |
| `ee_pose/<frame>.txt` | 촬영 시점의 베이스 기준 손목 자세 `T_base_tool` |
| `extrinsics/ee_to_l515.txt` | 카메라 좌표를 손목 좌표로 보내는 보정값 `T_tool_camera` |
| `obj_poses/gt_pose-box-koala-refined.txt` | Koala 상자의 베이스 기준 물체 자세 주석 |
| `grasps/grasps_info_base.h5` | 확장 자료의 베이스 기준 파지 자세. 실험은 `box_koala`의 579번 인덱스(0부터 시작)를 사용 |

1. MonoGraspNet의 PhoCaL 시퀀스 7 확장 아카이브에서 0·80·140·200번 프레임의 RGB와 깊이, 손목 자세 및 보정값을 가져온다. [시퀀스 7과 파지 주석 다운로드](https://sites.google.com/view/monograsp/dataset)
2. 같은 물체를 클릭하기 위해 공개 물체 위치를 영상에 투영한 좌표를 참고했다. 80번 프레임에서는 `(432, 170)`을 클릭하고 `box_koala` CAD 크기로 마스크 후보를 고른다.
3. 각 `T_camera_object`를 베이스 좌표로 옮겨 먼저 시점 간 위치와 방향을 비교한다. TCP까지 검증할 때는 모든 프레임에 같은 물체 기준 파지 오프셋 `T_object_tcp`를 적용한다.
