---
title: "cuVSLAM"
slug: "cuvslam"
date: "2026-12-31"
createdAt: "2026-12-31T17:07:20+09:00"
category: "Perception"
tags:
  - Visual SLAM
  - cuVSLAM
  - CUDA
  - Isaac ROS
  - Jetson
summary: "스테레오 특징점 추적과 비동기 지도 보정. KITTI 오도메트리·SLAM 비교와 Isaac ROS의 입출력."
---

[Korovko 외, 2025 · cuVSLAM 논문](https://arxiv.org/abs/2506.04359) · [NVIDIA 공개 라이브러리](https://github.com/nvidia-isaac/cuVSLAM)

**cuVSLAM**은 영상이 들어올 때마다 로컬 지도에서 자세를 구한다. 계산량이 큰 지도 보정은 키프레임 단위로 분리해 다음 영상의 추적을 이어간다.

<dl class="algorithm-io">
<dt>분류</dt><dd>CUDA 가속 특징점 기반 <a href="/blog/visual-slam/">Visual SLAM</a></dd>
<dt>입력</dt><dd>영상, 카메라 보정값, 촬영 시각. 센서 구성에 따라 IMU 또는 깊이 영상 추가</dd>
<dt>출력</dt><dd>프레임별 오도메트리. SLAM 모드에서는 랜드마크 지도와 보정된 궤적</dd>
</dl>

## 스테레오 추적

<figure class="post-figure">

![같은 복도를 촬영한 왼쪽과 오른쪽 카메라 영상. 가까운 로봇과 뒤쪽 선반의 시차가 다르다.](./stereo-camera-inputs.webp)

<figcaption>가까운 로봇의 모서리는 뒤쪽 선반보다 좌우 영상 사이에서 더 크게 이동한다. <a href="https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_dnn_stereo_depth/tree/v5.1-0/resources/examples">NVIDIA 스테레오 예제</a> · 좌우 원본 축소·배치 · <a href="/content/images/blog/media-licenses/isaac-ros-stereo.txt">Apache 2.0</a></figcaption>
</figure>

왼쪽 영상에서 **시간에 따른 이동**을 추적하고, 좌우 영상의 **시차**로 새 특징점의 깊이를 구한다. 두 연산을 매 프레임 같은 빈도로 실행할 필요는 없다.

1. **특징점 선택** — 영상을 격자로 나누고 각 칸에서 Shi–Tomasi 점수가 높은 점을 선택한다. 무늬가 많은 한쪽에 특징이 몰리는 현상을 줄인다.
2. **프레임 간 추적** — 저해상도에서 고해상도 순으로 Lucas–Kanade를 적용한다. 추적한 패치의 정규화 상호상관이 낮은 대응을 걸러낸다.
3. **자세 추정** — 추적한 픽셀과 로컬 지도의 3D 랜드마크를 연결한다. 이 3D–2D 대응으로 PnP를 풀어 현재 자세를 구한다.
4. **키프레임 추가** — 추적에 성공한 점이 부족해지면 새 특징을 선택한다. 좌우 영상 사이에서 같은 점을 찾아 삼각측량하고 로컬 지도에 추가한다.

키프레임이 들어오면 희소 번들 조정이 주변 자세와 랜드마크 위치를 함께 갱신한다. 각 3D 점을 다시 영상에 투영한 위치와 관측 픽셀 사이의 오차를 줄이는 과정이다. [논문 2.1–2.2절](https://arxiv.org/pdf/2506.04359#page=3)

### 카메라 가림 실험

Carter에 스테레오 카메라 네 쌍을 장착하고 주행 중 일부를 20–60초씩 가렸다. 그림에는 각 쌍의 왼쪽 영상만 표시했다.

<figure class="post-figure">

![Carter 로봇의 네 방향 카메라 영상과 각 영상을 촬영한 위치를 표시한 궤적](./carter-occlusion.jpg)

<figcaption>궤적의 ③과 세 번째 줄을 함께 보면 왼쪽과 뒤쪽이 가려져도 앞쪽과 오른쪽 시야가 남는다. 실험 내내 최소 한 쌍은 가리지 않았다. <a href="https://arxiv.org/pdf/2506.04359#page=11">Korovko 외, 그림 8</a></figcaption>
</figure>

## 루프 클로저

- 과거 키프레임의 위치를 KD 트리에서 검색한다. 현재 추정 위치에서 일정 반경 안의 후보를 고른다.
- 시야에 들어올 수 있는 랜드마크를 선별하고, 저장한 영상 패치를 현재 영상까지 추적한다.
- 추적에 성공한 관측으로 상대 자세를 구한다. 이 제약과 키프레임 사이의 오도메트리를 함께 사용해 포즈 그래프를 최적화한다.

재방문 후보를 찾는 첫 조건이 공간 거리다. 위치 오차가 검색 반경보다 커지면 같은 곳에 돌아와도 후보에서 빠질 수 있다. [논문 7–8쪽](https://arxiv.org/pdf/2506.04359#page=7)

<figure class="post-figure post-figure--diagram">

![동일한 경로 두 곳에서 스테레오 카메라 한 쌍과 네 쌍으로 검출한 루프 위치](./loop-events.png)

<figcaption>빨간 점은 스테레오 네 쌍, 초록 점은 한 쌍으로 검출한 루프다. 왼쪽 경로의 위쪽 직선 구간에서는 네 쌍을 사용했을 때만 재방문을 검출했다. <a href="https://arxiv.org/pdf/2506.04359#page=12">Korovko 외, 그림 9</a></figcaption>
</figure>

## 논문 실험

**KITTI 00–10 · 스테레오** — [표 2와 부록 A.1.1](https://arxiv.org/pdf/2506.04359#page=9). 두 행은 같은 센서 구성에서 지도 보정 유무를 비교한 결과다.

<div class="post-compact-table">

| 모드 | 상대 이동 오차 | 상대 회전 오차 | 위치 RMSE |
| --- | ---: | ---: | ---: |
| 오도메트리 | 0.33% | 1.14° | 3.00 m |
| SLAM | 0.27% | 0.93° | 1.98 m |

</div>

궤적과 축척을 정렬한 뒤의 위치 RMSE가 1.02 m 줄었다. 표 2는 궤적을 구간별로 나누지 않았다. KITTI의 100–800 m 구간별 평가는 논문 그림 10에 따로 실렸다.

**처리 지연** — [표 1](https://arxiv.org/pdf/2506.04359#page=8)에서 768×480 스테레오 영상 한 쌍의 추적 함수 실행 시간은 RTX 4090에서 0.4 ms, Jetson AGX Orin 64 GB의 MAXN 모드에서 1.8 ms였다. 영상 획득과 후처리는 측정에서 빠졌다. Orin Nano에서 ROS 2 메시지를 수신하고 자세를 발행하기까지의 지연은 별도 측정이 필요하다.

<figure class="post-figure post-figure--diagram">

![Jetson Orin Nano에서 스테레오 카메라 수에 따른 CPU와 GPU 사용률 및 추적 시간](./orin-nano.png)

<figcaption>Jetson Orin Nano와 RealSense의 640×360, 30 FPS 입력. 빨간 선은 평균 추적 시간이다. 오른쪽부터 스테레오 한 쌍은 6.2 ms, 두 쌍은 9.4 ms, 세 쌍은 13.7 ms다. <a href="https://arxiv.org/pdf/2506.04359#page=21">Korovko 외, 그림 14</a></figcaption>
</figure>

## Isaac ROS Visual SLAM

[Isaac ROS 5.1](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html)의 실행 패키지는 `isaac_ros_cuvslam`이다. 아래 토픽은 `visual_slam/` 기준이다.

- **입력** — `image_{i}`와 `camera_info_{i}`. 스테레오 관성 모드에서는 `imu`도 받는다.
- **연속 위치** — `tracking/odometry`에서 시작 좌표계 기준의 위치와 회전을 읽는다. `tracking/vo_path`는 오도메트리의 누적 궤적이다.
- **지도 보정** — `enable_localization_n_mapping`을 켜면 SLAM을 사용한다. `tracking/slam_path`로 보정된 궤적을 확인한다. 기본 TF 구성에서 `odom → base_link`는 연속 움직임을, `map → odom`은 전역 보정을 나타낸다.

### Galileo 녹화

![복도에서 추정한 이동 경로를 nvblox 거리 지도에 겹친 그림. 원이 시작점, 마름모가 끝점이다.](./galileo-replay.webp)

[Galileo 재생 기록](/blog/isaac-ros/#녹화에서-확인한-범위)에서는 전방 좌우 적외선 영상으로 자세 904개를 얻었다. 30.47초 동안 XY 평면에서 누적한 거리는 4.25 m다. 이 실행은 IMU 융합과 루프 클로저를 껐다. 선은 cuVSLAM의 스테레오 오도메트리이고, 배경은 네 대의 깊이 영상을 nvblox에 넣어 만든 거리 지도다.
