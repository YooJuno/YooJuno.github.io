---
title: "Isaac ROS"
slug: "isaac-ros"
date: "2026-12-02"
createdAt: "2026-12-02T10:43:25+09:00"
category: "시스템 통합"
tags:
  - Isaac ROS
  - ROS 2
  - Jetson
  - CUDA
  - Visual SLAM
  - Nav2
summary: "Isaac ROS의 GPU 버퍼 전송, Jetson 지원 조합, 스테레오 카메라와 Nav2 연동."
---

Isaac ROS는 NVIDIA가 제공하는 GPU 가속 ROS 2 패키지 모음이다. 카메라의 왜곡을 보정하고, 영상에서 이동량이나 깊이를 추정하고, 깊이 영상으로 장애물 지도를 만드는 노드를 필요한 만큼 연결해 쓴다. 예를 들어 휠 오도메트리와 Nav2가 이미 있는 로봇이라면, 스테레오 깊이와 nvblox를 추가해 카메라로 관측한 장애물을 기존 로컬 코스트맵에 반영할 수 있다. [Isaac ROS 패키지][packages] · [nvblox 개요][nvblox]

## 패키지 구성

| 패키지 | 주요 입력 | 주요 출력 |
| --- | --- | --- |
| [`isaac_ros_image_proc`][image] | 카메라 영상과 `CameraInfo` | 왜곡 보정 영상 |
| [`isaac_ros_stereo_image_proc`][stereo] | 보정한 좌우 영상과 캘리브레이션 | 시차, 깊이 |
| [`isaac_ros_cuvslam`][cuvslam] | 동기화된 카메라 영상과 `CameraInfo`, 모드에 따라 IMU | 시각 오도메트리와 SLAM 자세 |
| [`isaac_ros_nvblox`][nvblox] | 깊이 영상, `CameraInfo`, 카메라 자세 | 3D 지도와 2D 거리 슬라이스 |
| [`isaac_ros_tensor_rt`][tensor] | 전처리한 입력 텐서 | TensorRT 모델의 출력 텐서 |

5.1 문서에서 cuVSLAM 패키지 이름은 `isaac_ros_cuvslam`이다. 소스 저장소와 `visual_slam/tracking/odometry` 토픽에는 여전히 `visual_slam` 이름이 쓰인다. TensorRT 노드는 모델 추론을 담당한다. 객체 검출에 쓸 때는 모델 출력 텐서를 바운딩 박스와 클래스 점수로 해석하는 후처리도 연결한다. [cuVSLAM API][cuvslam] · [TensorRT ROS 노드][tensor]

## GPU 버퍼와 ROS 2 전송

1080p RGB8 카메라 두 대가 각각 초당 30장을 보내면 영상 픽셀만 초당 약 **373 MB**다. `1920 × 1080 × 3 × 30 × 2`로 계산한 값이다. 카메라 보정, 깊이 계산, 지도를 각 노드에 맡길 때 영상 전체를 경계마다 복사하면 그만큼 메모리 대역폭을 다시 쓴다. 연속된 GPU 노드끼리 같은 버퍼를 참조하면 이 비용을 줄일 수 있다. [ROS 2 버퍼 개념][buffers]

- **4.x의 NITROS**는 표준 ROS 메시지와 `NitrosImage` 같은 GPU 버퍼 타입 사이에 어댑터를 두고, 연결된 노드끼리 지원 포맷을 협상한다. [NITROS 개념][nitros]
- **5.x의 `rosidl::Buffer`**는 ROS 2 Lyrical의 표준 메시지에서 지원되는 배열 필드의 저장소로 CUDA 버퍼를 쓸 수 있게 한다. 토픽 타입은 `sensor_msgs/msg/Image`로 유지할 수 있다. 같은 호스트·GPU·사용자에서 양쪽 노드가 CUDA 버퍼 백엔드와 VMM 공유를 지원하면 프로세스를 나눠도 GPU 페이로드를 공유할 수 있다. 조건이 맞지 않는 연결은 CPU 전송으로 돌아간다. 토픽 목록에서는 메시지 타입만 보이므로, GPU 경로를 확인할 때는 각 노드의 버퍼 설정도 확인한다. [CUDA 버퍼 공유 조건][cuda] · [5.0 전환 안내][migration]

## 스테레오 카메라와 Nav2

카메라 한 쌍을 기준으로 보면 **cuVSLAM은 카메라가 어디서 찍었는지, 스테레오 깊이는 카메라에서 물체까지 얼마나 떨어졌는지** 구한다. nvblox는 두 결과를 써서 장애물을 일관된 좌표계에 쌓는다. [cuVSLAM 좌표계][frames] · [nvblox 입력과 출력][nvblox-topics]

![보정한 좌우 영상을 cuVSLAM과 스테레오 깊이 노드에 보낸다. 촬영 시점의 카메라 자세와 깊이 영상 및 CameraInfo를 nvblox에 넣고, 거리 슬라이스를 Nav2 코스트맵에 연결한다.](./stereo-nav-pipeline.png)

1. **왜곡 보정 및 깊이 계산.** 캘리브레이션으로 좌우 영상을 정렬한다. 좌우 영상에서 대응점의 가로 픽셀 차이를 구하고, 두 카메라의 주점 차이를 보정하면 시차 `d`가 된다. 초점거리가 `f`(px), 카메라 사이 거리가 `B`(m)이면 깊이는 `Z = f × B / d`(m)다. `DisparityNode`가 시차를 계산하고 `DisparityToDepthNode`가 이를 깊이 영상으로 바꾼다. [스테레오 처리 API][stereo] · [ROS 시차 메시지][disparity]
2. **촬영 시점의 자세.** 이 예에서는 같은 좌우 영상으로 cuVSLAM의 오도메트리를 얻는다. nvblox가 깊이를 적분하려면 깊이 영상 타임스탬프의 카메라 TF와 해당 영상에 맞는 `CameraInfo`가 필요하다. 이미 `robot_localization` 등에서 `odom → base_link`를 발행한다면 해당 TF의 발행 주체를 하나로 두고, 필요할 때 cuVSLAM 출력을 융합 입력으로 쓴다. [cuVSLAM 좌표계와 파라미터][frames] · [nvblox 입력][nvblox-topics] · [REP-105][rep105]
3. **로컬 코스트맵 갱신.** nvblox는 3D 지도에서 설정한 높이 구간의 장애물을 모아 2D 거리장(ESDF)을 계산한다. 각 위치에서 가장 가까운 장애물까지의 부호 있는 거리를 담아 2D 슬라이스로 발행한다. `nvblox_nav2` 플러그인이 이 값을 Nav2 코스트맵의 비용으로 반영한다. [nvblox 높이 설정][nvblox-config] · [nvblox와 Nav2][nvblox-nav2]

## Jetson 지원 조합

5.1.0은 2026년 11월 16일 릴리스다. 사용하는 JetPack과 ROS 2 배포판을 함께 확인한 뒤 해당 릴리스의 Quickstart를 따라가면 패키지명과 런치 인자가 맞는다. [릴리스 노트][release]

| Isaac ROS | Jetson · JetPack | ROS 2 |
| --- | --- | --- |
| [5.1][support51] | Orin·Thor · 7.2 계열 (7.2.1 지원) | Lyrical |
| [4.6][support46] | Orin·Thor · 7.2 | Jazzy |
| [3.2][support32] | Orin · 6.1 또는 6.2 | Humble |

Jetson 호스트에서는 `cat /etc/nv_tegra_release`로 L4T 버전을 확인할 수 있다. Isaac ROS 환경을 활성화한 터미널에서는 `echo "$ROS_DISTRO"`로 ROS 2 배포판을 확인한다. 5.1에서 Ubuntu 24.04 환경을 구성할 때 NVIDIA Buildfarm은 Lyrical 패키지를 제공한다. [5.1 시스템 요구사항][support51] · [NVIDIA Buildfarm][buildfarm]

## 초기 검증과 성능 측정

첫 테스트는 공식 cuVSLAM Quickstart의 rosbag을 재생해 오도메트리가 나오는지 확인하는 편이 쉽다. 실제 센서로 바꾸면 좌우 영상의 타임스탬프, `CameraInfo`의 해상도와 프레임, 카메라 장착 TF부터 확인한다. 이후 깊이와 거리 슬라이스까지 한 단계씩 연결하면 결과가 비는 구간을 찾기 쉽다. [cuVSLAM Quickstart][quickstart] · [실제 센서 검증 가이드][validation]

아래는 노드 네임스페이스를 추가하지 않은 cuVSLAM 예제에서 사용할 수 있는 확인 명령이다. `topic hz`의 출력은 해당 구독자가 받은 메시지의 초당 수신 빈도다. [cuVSLAM 발행 토픽][topics] · [ROS 2 topic hz 구현][topic-cli]

```bash
ros2 topic list -t
ros2 topic info -v /visual_slam/tracking/odometry
ros2 topic hz /visual_slam/tracking/odometry
```

NVIDIA의 5.1 **1080p Stereo Disparity Graph** 측정값은 AGX Thor T5000에서 **156 FPS**, AGX Orin에서 **117 FPS**다. 입력을 30 Hz로 고정한 별도 지연 측정에서는 각각 **6.3 ms**, **10 ms**였다. 처리량과 지연은 같은 표 안에서도 입력 조건이 다르다. 카메라 캡처부터 코스트맵 갱신까지의 지연이 필요하면 로봇의 각 단계에 같은 시간 기준으로 측정 지점을 두고, 동일한 rosbag에서 지연 분포와 누락 프레임 수를 함께 비교한다. [NVIDIA 성능 표 및 측정 방법][bench]

관련 글 · [ROS 2 통신과 CLI](/blog/ros2-communication-cli/) · [Jetson CUDA 전력 모드별 벤치마크](/blog/jetson-cuda-power-benchmark/) · [Nav2 구성과 실행 흐름](/blog/nav2-navigation-study/)

[packages]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/index.html
[image]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/isaac_ros_image_proc/index.html
[stereo]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/isaac_ros_stereo_image_proc/index.html
[cuvslam]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html
[frames]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html#coordinate-frames
[quickstart]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html#quickstart
[topics]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html#ros-topics-published
[validation]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/visual_slam/cuvslam/validating_cuvslam_setup.html
[nvblox]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/index.html
[nvblox-topics]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/isaac_ros_nvblox/api/topics_and_services.html
[nvblox-config]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/isaac_ros_nvblox/api/parameters.html
[nvblox-nav2]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/isaac_ros_nvblox/index.html
[tensor]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_inference/isaac_ros_tensor_rt/index.html
[buffers]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/rosidl_buffer/index.html
[cuda]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/rosidl_buffer/cuda_buffer_backend.html#communication-and-fallback
[migration]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/rosidl_buffer/nitros_migration.html
[nitros]: https://nvidia-isaac-ros.github.io/v/release-4.6/concepts/nitros/index.html
[disparity]: https://github.com/ros2/common_interfaces/blob/lyrical/stereo_msgs/msg/DisparityImage.msg
[rep105]: https://www.ros.org/reps/rep-0105.html
[release]: https://nvidia-isaac-ros.github.io/v/release-5.1/releases/index.html#isaac-ros-5-1-0-november-16-2026
[support51]: https://nvidia-isaac-ros.github.io/v/release-5.1/getting_started/index.html#system-requirements
[support46]: https://nvidia-isaac-ros.github.io/v/release-4.6/getting_started/index.html#system-requirements
[support32]: https://nvidia-isaac-ros.github.io/v/release-3.2/getting_started/index.html#system-requirements
[buildfarm]: https://nvidia-isaac-ros.github.io/v/release-5.1/getting_started/isaac_ros_buildfarm_cdn.html
[topic-cli]: https://github.com/ros2/ros2cli/blob/lyrical/ros2topic/ros2topic/verb/hz.py
[bench]: https://nvidia-isaac-ros.github.io/v/release-5.1/performance/index.html#methodology
