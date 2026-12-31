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
summary: "Galileo 녹화에서 사람이 오가는 복도의 거리 지도 두 장을 비교했다. 카메라 네 대의 깊이가 Nav2에 닿기까지를 따라간다."
updated: "2026-12-31"
---

복도를 달리던 로봇 앞에 사람이 들어왔다. 잠시 뒤 사람이 옆으로 비켜섰다. 로봇이 다시 앞으로 가려면, 방금 전까지 사람이 서 있던 자리가 비었다는 걸 어떻게 알 수 있을까?

NVIDIA가 공개한 Galileo 녹화를 재생하고 같은 시각의 지도 두 장을 꺼냈다. 왼쪽은 고정된 구조물을 담은 지도, 오른쪽은 움직이는 장애물까지 반영한 지도다.

<figure class="post-figure post-figure--diagram">

![같은 시점과 범위에서 왼쪽 정적 거리 지도와 오른쪽 통합 거리 지도를 비교한 그림. 통합 지도에서는 가운데 통로의 일부가 더 짙다.](./galileo-esdf-comparison.webp)

<figcaption>왼쪽은 정적 ESDF, 오른쪽은 정적·동적 통합 ESDF다. 같은 시점의 두 지도에서 중앙 통로 주변을 같은 범위와 명암으로 잘라 비교했다. 흰색은 관측값이 없는 셀이고, 진할수록 장애물에 가깝다.</figcaption>

</figure>

두 통로가 만나는 지점을 보자. 왼쪽 지도의 밝은 가로 띠가 오른쪽에서는 짙은 회색 원에 가로막혀 끊긴다. 색이 진한 곳일수록 장애물이 가깝다. 전체 지도의 같은 칸을 하나씩 비교하니, 두 지도 모두에 값이 있는 칸 가운데 **1,417곳**에서 오른쪽의 거리가 더 짧았다. 한 칸의 폭은 5 cm다. 사람 하나가 들어오면 그 사람의 발이 닿은 칸뿐 아니라 주변 여러 칸에서도 가장 가까운 장애물까지의 거리가 달라진다.

이 지도를 만드는 데 쓴 Isaac ROS는 NVIDIA가 제공하는 GPU 가속 ROS 2 패키지 모음이다. 여기서는 카메라가 움직인 거리를 구하는 [cuVSLAM](/blog/cuvslam/#isaac-ros-visual-slam)과 주변 장애물까지의 거리를 갱신하는 **nvblox**를 연결했다. 다른 작업에 필요한 패키지는 글 끝의 [용도별 표](#패키지와-용도)와 [저장소별 목록](#저장소별-패키지)에 정리했다.

## 움직이는 카메라로 벽의 위치를 구하는 법

로봇이 벽을 향해 1 m를 전진했다. 처음에는 벽이 3 m 앞에 있었고, 지금은 2 m 앞에 있다. 두 번 모두 로봇의 출발점을 기준으로 바꾸면 벽의 위치는 3 m다. 카메라가 움직인 거리를 모르면 가만히 있는 벽도 가까이 다가온 것처럼 보인다.

이 계산에는 두 가지 값이 필요하다. 하나는 영상을 찍을 때 카메라의 위치와 방향이고, 다른 하나는 각 픽셀에 찍힌 물체의 깊이다.

<figure class="post-figure">

![실내 복도의 이동 로봇을 찍은 스테레오 카메라의 왼쪽과 오른쪽 사진. 로봇과 선반의 위치가 두 사진에서 조금씩 달라진다.](./stereo-camera-inputs.webp)

<figcaption>Isaac ROS의 공식 스테레오 예제에서 쓰는 좌우 입력. 로봇과 멀리 있는 벽의 가로 위치 차이를 비교할 수 있다. 두 원본을 축소해 나란히 배치했다. <a href="https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_dnn_stereo_depth/tree/v5.1-0/resources/examples">NVIDIA Isaac ROS 5.1, 예제 사진</a> · <a href="/content/images/blog/media-licenses/isaac-ros-stereo.txt">Apache 2.0</a></figcaption>
</figure>

좌우 영상에서 가까운 로봇의 모서리와 멀리 있는 벽을 번갈아 보자. 카메라 사이의 간격은 일정한데 가까운 물체일수록 두 영상에서 가로 위치 차이가 크다. 이 차이로 깊이를 구할 수 있다. 한편 연속된 영상에서 같은 특징점이 어디로 옮겨 갔는지를 추적하면 카메라가 어떻게 움직였는지 추정할 수 있다.

Galileo 녹화에서는 전방의 좌우 적외선 영상을 cuVSLAM에 넣어 카메라의 움직임을 구했다. 깊이는 녹화에 이미 들어 있는 RealSense 네 대의 깊이 영상을 썼다. [Galileo 재생 예제](https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/scene_reconstruction/nvblox/tutorials/tutorial_multi_realsense.html#reconstruction-with-dynamic-scene-elements)

<details>
<summary>깊이 영상이 없을 때 좌우 영상으로 구하는 방법</summary>

캘리브레이션으로 좌우 영상을 정렬한다. 좌우 영상에서 대응점의 가로 픽셀 차이를 구하고, 두 카메라의 주점 차이를 보정하면 시차 `d`가 된다. 초점거리가 `f`(px), 카메라 사이 거리가 `B`(m)이면 깊이는 `Z = f × B / d`(m)다. `DisparityNode`가 시차를 계산하고 `DisparityToDepthNode`가 이를 깊이 영상으로 바꾼다. [스테레오 처리 API][stereo] · [ROS 시차 메시지][disparity]

SGM 대신 ESS나 FoundationStereo로 시차를 추정할 수 있다. 모델의 시차 텐서와 `CameraInfo`를 `isaac_ros_dnn_stereo_decoder`에 넣으면 필터링한 `stereo_msgs/msg/DisparityImage`가 나온다. 이후 깊이 변환 노드에서 미터 단위 깊이로 바꿔 nvblox 같은 후속 노드에 연결한다. 모델을 바꿀 때는 입력 해상도, 시차 범위, 실제 프레임 지연도 함께 확인한다. [DNN 스테레오 패키지][dnn-stereo] · [시차 디코더 API][stereo-decoder] · [깊이 변환][stereo]

<figure class="post-figure">

![FoundationStereo가 책상과 도로 등 여러 장면을 처리한 결과. 위 행은 컬러 영상, 가운데는 색으로 표시한 시차, 아래는 복원 점군이다.](./foundationstereo-qualitative.webp)

<figcaption>FoundationStereo의 실제 촬영 장면. 위부터 RGB 영상, 시차 지도, 복원한 3D 점군이다. 원본을 축소해 WebP로 변환했다. <a href="https://arxiv.org/html/2501.09898v2#S0.F1">Bowen Wen 외, FoundationStereo 그림 1</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

</details>

## 깊이 영상에서 거리 지도까지

nvblox는 깊이 영상 한 장을 받을 때마다 `CameraInfo`로 각 픽셀의 3차원 위치를 구하고, 촬영 시각의 카메라 자세로 그 점들을 같은 좌표계에 옮긴다. 네 카메라가 같은 벽을 볼 때 벽이 여러 겹으로 쌓인다면 카메라 장착 위치와 영상의 시각부터 확인할 이유다. [cuVSLAM 좌표계][frames] · [nvblox 입력과 출력][nvblox-topics]

이렇게 쌓인 관측이 시간에 따라 달라지는 곳을 `dynamic` 모드가 움직이는 장애물 후보로 분리한다. 사람이 비키면 뒤에 가려졌던 바닥과 벽이 다시 관측된다. 로봇 앞이 비었다는 단서가 생긴다. 이 방식으로 얻는 정보는 장애물의 위치와 거리다. 그 장애물이 사람인지, 어떤 사람인지는 별도의 인식 문제다.

이제 로봇이 지나갈 높이 범위를 고르고 평면의 각 칸에서 가장 가까운 장애물까지의 거리를 구한다. 장애물 안팎을 부호로 구분하는 이 거리장을 ESDF라고 한다. 처음에 비교한 두 장이 바로 이 결과를 같은 범위로 잘라 낸 것이다. [높이 설정][nvblox-config]

<figure class="post-figure post-figure--diagram">

![Galileo 재생에서 nvblox가 만든 2D 장애물 거리 지도 위에 cuVSLAM의 추정 이동 경로를 겹친 그림.](./galileo-replay.webp)

<figcaption>마지막 통합 ESDF와 cuVSLAM 궤적을 같은 <code>odom</code> 좌표계에 표시했다. 흰 영역에는 관측값이 없고, 관측 영역은 장애물에 가까울수록 진하다. 원은 시작점, 마름모는 종료점이다.</figcaption>

</figure>

전체 지도에 추정 경로를 겹쳐 보니 로봇이 이동한 거리는 약 4.25 m였다. 마지막 정적 지도에서 거리 값이 들어 있는 칸은 12,408개, 통합 지도에서는 13,955개였다. 새로 값이 생긴 **1,547칸**과 앞서 거리가 짧아진 **1,417칸**은 서로 다른 집계다. 전자는 원래 관측값이 없던 곳이고, 후자는 두 지도의 거리를 비교할 수 있던 곳이다.

## 녹화에서 확인한 범위

NVIDIA의 `galileo_people_3_2`에는 30.84초 동안 기록한 RealSense 4대의 RGB-D 영상과 전방 카메라의 스테레오 적외선 영상이 들어 있다. 전방 좌우 영상에는 타임스탬프가 같은 프레임이 913쌍 있다. 이 예제의 cuVSLAM 설정은 스테레오 오도메트리를 사용하며 IMU 융합과 루프 클로저를 끈다. [NVIDIA 재생 예제](https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/scene_reconstruction/nvblox/tutorials/tutorial_multi_realsense.html#reconstruction-with-dynamic-scene-elements) · [5.1 오도메트리 설정](https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_nvblox/blob/v5.1-0/nvblox_examples/nvblox_examples_bringup/launch/perception/vslam.launch.py)

Ubuntu 24.04의 RTX 4060 Laptop GPU(8 GB)에서 Isaac ROS 5.1과 ROS 2 Lyrical로 bag을 0.5배속 재생했다. ROS 토픽을 구독하고 메시 저장 서비스를 호출해 아래 결과를 얻었다.

| 출력 | 측정 결과 |
| --- | --- |
| cuVSLAM 오도메트리 | 30.47초 구간의 자세 904개, XY 평면 누적 이동 거리 4.25 m |
| nvblox 통합 ESDF | 슬라이스 290장. 마지막 슬라이스는 5 cm 해상도, 249 × 216셀, 관측값이 있는 셀 13,955개 |
| nvblox 3D 메시 | 저장한 PLY의 정점 62,404개, 삼각형 86,697개 |

`/visual_slam/tracking/odometry`에서 궤적을, `/nvblox_node/combined_map_slice`에서 통합 거리 지도를 받았다. 아래 명령의 경로는 압축을 푼 bag 디렉터리로 바꾸면 된다.

```bash
ros2 launch nvblox_examples_bringup realsense_example.launch.py \
  mode:=dynamic num_cameras:=4 rosbag:=/path/to/galileo_people_3_2 \
  run_realsense:=False attach_to_container:=False run_rviz:=False \
  rosbag_args:='--delay 8 --rate 0.5'
```

## Nav2가 경로를 다시 고르는 순간

<figure class="post-figure post-figure--diagram">

![RViz 화면에 실내 선반의 3D 메시와 바닥의 2D 코스트맵, 녹색 주행 경로를 겹쳐 표시한다.](./nvblox-nav2-example.webp)

<figcaption>3D 메시, Nav2의 2D 코스트맵, 녹색 주행 경로를 겹쳐 본 RViz 화면. NVIDIA 데모 영상에서 발췌했다. <a href="https://github.com/nvidia-isaac/nvblox/blob/5bd2d73da901ce0ba279c997a4c1f9f632b9309c/docs/images/readme_nav2.gif">NVIDIA nvblox, Nav2 데모</a> · <a href="/content/images/blog/media-licenses/nvblox.txt">Apache 2.0</a></figcaption>
</figure>

위 화면은 NVIDIA의 별도 Nav2 데모다. `nvblox_nav2` 플러그인이 각 칸의 거리를 이동 비용으로 바꾸면, Nav2는 통로에 남은 공간과 로봇 크기를 고려해 지나갈 경로를 고를 수 있다. [코스트맵 플러그인][nvblox-nav2]

그렇다면 처음에 사람이 비켰을 때 로봇은 다시 출발했을까? 이 실험으로 확인한 건 거리 지도가 달라진 데까지다. 녹화를 재생하는 동안에는 로봇에 정지 명령을 보내도 다음 영상에 이미 기록된 장면이 나온다. 멈췄다가 다시 출발하는 동작까지 보려면 명령에 따라 다음 센서 관측이 달라지는 실제 로봇이나 [Isaac Sim](/blog/isaac-sim-lab/)이 필요하다.

## 다른 환경에서 실행할 때

<details>
<summary>실제 카메라, 시뮬레이터와 좌표계 연결</summary>

- **실제 센서**에서는 해당 RealSense·ZED·SIPL 구성의 지원 모델과 Jetson을 먼저 맞춘다. 영상 옆에 같은 해상도와 프레임의 `CameraInfo`가 붙는지, 스테레오 좌우와 IMU의 타임스탬프가 동기화됐는지 확인한다. `isaac_ros_image_proc`에서 영상 왜곡과 크기를 처리하고, `isaac_ros_depth_image_proc`로 깊이 영상과 카메라 모델을 점군으로 바꿀 수 있다. [센서 설정][sensors] · [Image Pipeline][image-pipeline]
- **Isaac Sim**은 ROS 2 Bridge를 통해 가상 카메라와 센서 메시지를 보낸다. 5.1의 Isaac Sim 6.0 구성에는 x86에서 시뮬레이터와 노드를 함께 실행하는 방식과, 시뮬레이터는 x86에서 실행하고 Isaac ROS 노드는 Jetson에서 실행하는 방식이 있다. 기존 그래프에 연결할 때는 센서 토픽 이름, TF, 시뮬레이션 시간 사용을 맞춘다. [공식 실행 환경][system-setup]

시각 SLAM의 소스 저장소는 `isaac_ros_visual_slam`, 실행 패키지는 `isaac_ros_cuvslam`이다. 오도메트리 토픽은 `visual_slam/tracking/odometry`다. [cuVSLAM API][cuvslam]

Buildfarm의 cuVSLAM 예제에서는 `ros-lyrical-isaac-ros-examples`를 추가로 설치한다. 실제 카메라를 쓰는 예제에는 `ros-lyrical-isaac-ros-realsense` 또는 `ros-lyrical-isaac-ros-zed`가 쓰인다. [cuVSLAM 설치와 실행][quickstart]

cuVSLAM의 오도메트리는 프레임 간 이동으로 연속한 자세를 제공한다. 이미 구축한 지도에서의 위치가 필요하면 `isaac_ros_visual_global_localization`이 스테레오 영상으로 저장된 시각 지도상의 자세를 찾는다. `isaac_ros_occupancy_grid_localizer`는 2D LiDAR 관측을 `FlatScan`으로 받아 기존 점유 지도에 맞추고 전역 자세를 구한다. nvblox의 거리 지도는 이와 별도로 주변 장애물과의 거리를 주행 코스트맵에 전달한다. [시각 전역 위치 추정][visual-localizer] · [점유 지도 로컬라이저][grid-localizer] · [RealSense 주행 예제][realsense-nvblox]

이미 `robot_localization` 등이 `odom → base_link`를 발행한다면 cuVSLAM의 출력을 융합 입력으로 연결해 같은 변환을 두 노드가 동시에 발행하지 않도록 한다. [REP-105][rep105]

</details>

<details>
<summary>Isaac ROS와 JetPack, ROS 2 버전 조합</summary>

5.1.0은 2026년 11월 16일 릴리스다. 사용하는 JetPack과 ROS 2 배포판을 함께 확인한 뒤 해당 릴리스의 Quickstart를 따라가면 패키지명과 런치 인자가 맞는다. [릴리스 노트][release]

| Isaac ROS | Jetson · JetPack | ROS 2 |
| --- | --- | --- |
| [5.1][support51] | Orin·Thor · 7.2 계열 (7.2.1 지원) | Lyrical |
| [4.6][support46] | Orin·Thor · 7.2 | Jazzy |
| [3.2][support32] | Orin · 6.1 또는 6.2 | Humble |

5.1의 x86_64 요구사항은 Ubuntu 24.04, Ampere 이상 NVIDIA GPU, VRAM 8 GB 이상, CUDA 13.2 이상, 드라이버 595 이상, 디스크 여유 공간 32 GB 이상이다. DGX Spark는 DGX OS 7.2.3이 지원된다. 시뮬레이터나 카메라 예제의 제약은 각 튜토리얼에 따로 명시되어 있다. [시스템 요구사항][support51]

Jetson 호스트에서는 `cat /etc/nv_tegra_release`로 L4T 버전을 확인할 수 있다. Isaac ROS 환경을 활성화한 터미널에서는 `echo "$ROS_DISTRO"`로 ROS 2 배포판을 확인한다. 5.1에서 Ubuntu 24.04 환경을 구성할 때 NVIDIA Buildfarm은 Lyrical 패키지를 제공한다. [5.1 시스템 요구사항][support51] · [NVIDIA Buildfarm][buildfarm]

</details>

<details>
<summary>오도메트리 토픽과 처리 속도 확인</summary>

공식 설치 절차를 따라 배포판과 GPU 런타임을 맞추고, Isaac ROS 환경을 활성화한다. 첫 테스트는 cuVSLAM Quickstart의 rosbag을 재생해 오도메트리가 나오는지 확인하는 편이 쉽다. 실제 센서로 바꾸면 좌우 영상의 타임스탬프, `CameraInfo`의 해상도와 프레임, 카메라 장착 TF부터 확인한다. 이후 깊이와 거리 슬라이스까지 한 단계씩 연결하면 결과가 비는 구간을 찾기 쉽다. [cuVSLAM Quickstart][quickstart] · [실제 센서 검증 가이드][validation]

활성화한 터미널에서 아래 명령으로 토픽을 확인한다. 예시는 노드 네임스페이스를 추가하지 않은 cuVSLAM 예제에서 사용할 수 있는 확인 명령이다. `topic hz`의 출력은 해당 구독자가 받은 메시지의 초당 수신 빈도다. [cuVSLAM 발행 토픽][topics] · [ROS 2 topic hz 구현][topic-cli]

```bash
ros2 topic list -t
ros2 topic info -v /visual_slam/tracking/odometry
ros2 topic hz /visual_slam/tracking/odometry
```

NVIDIA의 5.1 **1080p Stereo Disparity Graph** 측정값은 AGX Thor T5000에서 **156 FPS**, AGX Orin에서 **117 FPS**다. 입력을 30 Hz로 고정한 별도 지연 측정에서는 각각 **6.3 ms**, **10 ms**였다. 처리량과 지연은 같은 표 안에서도 입력 조건이 다르다. 카메라 캡처부터 코스트맵 갱신까지의 지연이 필요하면 로봇의 각 단계에 같은 시간 기준으로 측정 지점을 두고, 동일한 rosbag에서 지연 분포와 누락 프레임 수를 함께 비교한다. [NVIDIA 성능 표 및 측정 방법][bench]

같은 rosbag에서 노드 일부와 전체 그래프를 따로 측정하려면 `isaac_ros_benchmark`의 입력 재생과 결과 수집 구성을 쓸 수 있다. [벤치마크 패키지][run-benchmark]

</details>

<details>
<summary>1080p 카메라 두 대에서 GPU 버퍼 공유가 중요한 이유</summary>

1080p RGB8 카메라 두 대가 각각 초당 30장을 보내면 영상 픽셀만 초당 약 **373 MB**다. `1920 × 1080 × 3 × 30 × 2`로 계산한 값이다. 카메라 보정, 깊이 계산, 지도를 각 노드에 맡길 때 영상 전체를 경계마다 복사하면 그만큼 메모리 대역폭을 다시 쓴다. 연속된 GPU 노드끼리 같은 버퍼를 참조하면 이 비용을 줄일 수 있다. [ROS 2 버퍼 개념][buffers]

- **4.x의 NITROS**는 표준 ROS 메시지와 `NitrosImage` 같은 GPU 버퍼 타입 사이에 어댑터를 두고, 연결된 노드끼리 지원 포맷을 협상한다. [NITROS 개념][nitros]
- 5.x의 `rosidl::Buffer`는 ROS 2 Lyrical의 표준 메시지에서 지원되는 배열 필드의 저장소로 CUDA 버퍼를 쓸 수 있게 한다. 토픽 타입은 `sensor_msgs/msg/Image`로 유지할 수 있다. 같은 호스트·GPU·사용자에서 양쪽 노드가 CUDA 버퍼 백엔드와 VMM 공유를 지원하면 프로세스를 나눠도 GPU 페이로드를 공유할 수 있다. 조건이 맞지 않는 연결은 CPU 전송으로 돌아간다. 토픽 목록에서는 메시지 타입만 보이므로, GPU 경로를 확인할 때는 각 노드의 버퍼 설정도 확인한다. [CUDA 버퍼 공유 조건][cuda] · [5.0 전환 안내][migration]

</details>

## 패키지와 용도

<details>
<summary>주요 패키지의 이름과 쓰임새</summary>

| 패키지 이름 | 하는 일 |
| --- | --- |
| [<code>isaac_ros_<wbr>sipl_<wbr>camera</code>][pkg-isaac-ros-sipl-camera] | 지원되는 GMSL2·CoE 카메라에서 영상과 캘리브레이션 정보를 발행한다. |
| [<code>isaac_ros_<wbr>image_<wbr>proc</code>][pkg-isaac-ros-image-proc] | 카메라 영상의 왜곡 보정, 크기 조정, 색상 형식 변환을 담당한다. |
| [<code>isaac_ros_<wbr>depth_<wbr>image_<wbr>proc</code>][pkg-isaac-ros-depth-image-proc] | 깊이 영상과 카메라 모델로 3D 점군을 만든다. |
| [<code>isaac_ros_<wbr>stereo_<wbr>image_<wbr>proc</code>][stereo] | 보정한 좌우 영상의 SGM 시차를 계산하고 깊이·점군으로 변환한다. |
| [`isaac_ros_ess`][pkg-isaac-ros-ess]<br>[<code>isaac_ros_<wbr>foundationstereo</code>][pkg-isaac-ros-foundationstereo] | 좌우 영상에서 ESS·FoundationStereo 모델로 시차 텐서를 추정한다. |
| [<code>isaac_ros_<wbr>dnn_<wbr>stereo_<wbr>decoder</code>][pkg-isaac-ros-dnn-stereo-decoder] | 모델의 시차 텐서와 보정 정보로 ROS 시차 영상 `DisparityImage`를 발행한다. |
| [`isaac_ros_cuvslam`][cuvslam] | 카메라 영상과 필요에 따라 IMU를 받아 오도메트리와 SLAM 자세를 추정한다. |
| [<code>isaac_ros_<wbr>visual_<wbr>global_<wbr>localization</code>][visual-localizer] | 스테레오 영상으로 저장된 시각 지도상의 전역 자세를 찾는다. |
| [<code>isaac_ros_<wbr>occupancy_<wbr>grid_<wbr>localizer</code>][grid-localizer] | 2D LiDAR 관측을 기존 점유 지도에 맞춰 전역 자세를 찾는다. |
| [`isaac_ros_nvblox`][nvblox] | nvblox의 ROS 2 구성요소를 묶는 메타패키지다. |
| [`nvblox_ros`][pkg-nvblox-ros] | 깊이·카메라 자세 등을 받아 3D 지도와 장애물 거리장을 만든다. |
| [`nvblox_nav2`][nvblox-nav2] | nvblox의 2D 거리 슬라이스를 Nav2 로컬 코스트맵에 반영한다. |
| [<code>isaac_ros_<wbr>dnn_<wbr>image_<wbr>encoder</code>][pkg-isaac-ros-dnn-image-encoder] | 크기·정규화·배열 순서를 모델에 맞춘 입력 텐서를 만든다. |
| [<code>isaac_ros_<wbr>tensor_<wbr>rt</code>][pkg-isaac-ros-tensor-rt]<br>[`isaac_ros_triton`][pkg-isaac-ros-triton] | 각각 TensorRT와 Triton으로 추론해 출력 텐서를 발행한다. |
| [`isaac_ros_apriltag`][apriltag] | 카메라에서 AprilTag를 검출하고 ID와 자세를 구한다. |
| [<code>isaac_ros_<wbr>detectnet</code>][pkg-isaac-ros-detectnet]<br>[`isaac_ros_rtdetr`][rtdetr]<br>[`isaac_ros_yolov8`][pkg-isaac-ros-yolov8] | 영상 속 객체의 2D 박스와 클래스 점수를 구한다. |
| [<code>isaac_ros_<wbr>grounding_<wbr>dino</code>][pkg-isaac-ros-grounding-dino] | 입력한 텍스트가 가리키는 객체를 2D 박스로 찾는다. |
| [`isaac_ros_unet`][pkg-isaac-ros-unet]<br>[<code>isaac_ros_<wbr>segformer</code>][pkg-isaac-ros-segformer] | 영상의 픽셀을 클래스별로 분할한다. |
| [<code>isaac_ros_<wbr>segment_<wbr>anything</code>][pkg-isaac-ros-segment-anything]<br>[<code>isaac_ros_<wbr>segment_<wbr>anything2</code>][pkg-isaac-ros-segment-anything2] | 프롬프트를 바탕으로 객체 마스크를 생성한다. |
| [<code>isaac_ros_<wbr>centerpose</code>][pkg-isaac-ros-centerpose]<br>[`isaac_ros_dope`][pkg-isaac-ros-dope]<br>[<code>isaac_ros_<wbr>foundationpose</code>][foundationpose] | 영상 등에서 물체의 3D 위치와 회전을 추정한다. |
| [`isaac_ros_cumotion`][pkg-isaac-ros-cumotion]<br>[<code>isaac_ros_<wbr>cumotion_<wbr>moveit</code>][pkg-isaac-ros-cumotion-moveit] | 로봇팔의 충돌을 고려해 궤적을 계획하고 MoveIt 2와 연동한다. |
| [<code>isaac_ros_<wbr>graspgenx</code>][grasp] | 분할된 물체 점군으로 파지 자세 후보를 구한다. |
| [`isaac_ros_teleop`][pkg-isaac-ros-teleop]<br>[<code>isaac_ros_<wbr>unitree_<wbr>g1_<wbr>recorder</code>][pkg-isaac-ros-unitree-g1-recorder] | 원격조작을 연결하고, G1 예제에서는 시범 데이터를 MCAP으로 저장한다. |
| [<code>isaac_ros_<wbr>mcap_<wbr>lerobot_<wbr>converter</code>][pkg-isaac-ros-mcap-lerobot-converter] | 기록한 MCAP rosbag을 LeRobot 데이터셋으로 변환한다. |
| [`isaac_ros_deploy`][deploy] | 정책 배포 구성요소를 묶는 메타패키지다. |
| [<code>isaac_ros_<wbr>deploy_<wbr>ros2_<wbr>control</code>][deploy-reference] | 학습한 정책을 `ros2_control` 제어 루프에 연결한다. |
| [<code>isaac_ros_<wbr>mission_<wbr>client</code>][pkg-isaac-ros-mission-client] | VDA 5050 관제의 작업 요청과 로봇의 진행 상태를 주고받는다. |
| [<code>isaac_ros_<wbr>vda5050_<wbr>client</code>][pkg-isaac-ros-mission-client] | VDA 5050 작업을 Nav2 주행 액션에 연결한다. |
| [<code>isaac_ros_<wbr>h264_<wbr>encoder</code>][pkg-isaac-ros-h264-encoder]<br>[<code>isaac_ros_<wbr>h264_<wbr>decoder</code>][pkg-isaac-ros-h264-decoder] | ROS 2 영상의 H.264 인코딩과 디코딩을 담당한다. |
| [<code>isaac_ros_<wbr>jetson_<wbr>stats</code>][pkg-isaac-ros-jetson-stats] | Jetson의 전력·온도·CPU/GPU 사용량을 ROS 2에서 확인한다. |
| [<code>isaac_ros_<wbr>benchmark</code>][run-benchmark] | rosbag 재생으로 노드·그래프의 처리량과 지연을 측정한다. |

</details>

<details>
<summary>물체 검출, 영상 분할과 3D 자세 추정</summary>

카메라 영상에서 객체 검출까지는 **영상 전처리 → 모델 추론 → 결과 디코딩** 순서다. `isaac_ros_dnn_image_encoder`는 영상의 크기와 정규화를 모델 입력에 맞춰 텐서를 만든다. `isaac_ros_tensor_rt`는 TensorRT 모델을 실행하고, `isaac_ros_triton`은 Triton으로 모델을 실행한다. 실제 검출 파이프라인에서는 모델 출력 텐서를 디코딩해 박스와 클래스 점수를 만든다. [DNN Inference][dnn] · [TensorRT와 Triton][inference] · [RT-DETR 예제][rtdetr]

| 필요한 출력 | 연결할 기능 |
| --- | --- |
| 표식 ID와 카메라 기준 자세 | AprilTag. 카메라 모델과 태그 크기가 주어지면 검출한 표식의 자세를 계산한다. |
| 2D 객체 박스 | DetectNet·RT-DETR·YOLOv8. Grounding DINO는 텍스트로 지정한 객체를 찾는 데 쓴다. |
| 픽셀 단위 마스크 | U-Net·Segformer로 클래스를 분할하거나 Segment Anything 계열에서 프롬프트를 활용한다. |
| 물체의 3D 위치와 방향 | CenterPose·DOPE·FoundationPose. 예를 들어 FoundationPose는 보정된 RGB 영상, 깊이, 객체 마스크, 카메라 모델과 물체 메시로 자세를 추정한다. |

[AprilTag][apriltag] · [객체 검출][detection] · [영상 분할][segmentation] · [FoundationPose API][foundationpose]

</details>

<details>
<summary>로봇팔로 물체를 잡는 순서</summary>

1. **파지 목표.** 물체의 카메라 기준 자세를 TF로 로봇 기준 좌표계에 옮겨 목표를 만들 수 있다. 분할된 물체 점군이 있다면 GraspGenX에서 그 점군에 맞는 파지 후보를 구할 수 있다. [FoundationPose][foundationpose] · [GraspGenX][grasp]
2. **충돌을 고려한 계획.** `isaac_ros_cumotion_moveit`은 MoveIt 2에서 cuMotion을 호출한다. 로봇의 상태와 목표, 로봇 모델과 충돌 정보를 바탕으로 관절 궤적을 계획한다. [cuMotion][cumotion] · [MoveIt 2와 Isaac Sim][moveit-sim]
3. **궤적 실행.** 계획한 궤적을 실행할 로봇 컨트롤러와 관절 구성을 맞춘다. 공식 Robots 문서는 Franka FR3와 Unitree G1의 제어·모델·기동 구성을 안내한다. [로봇 패키지][robots]

</details>

<details>
<summary>시범 데이터 수집, 정책 실행과 작업 관제</summary>

- **시범 데이터.** Isaac Teleop이나 Unitree G1 Physical AI 예제로 작업을 원격조작하며 상태·동작·센서 기록을 MCAP rosbag으로 남긴다. `isaac_ros_mcap_lerobot_converter`로 LeRobot 형식으로 변환하면 공식 워크플로의 GR00T N 미세조정 입력으로 쓸 수 있다. [Unitree G1 워크플로][physical-workflow] · [데이터 변환][data-tools]
- **정책 실행.** 공식 튜토리얼은 학습한 정책을 LEAPP 번들로 내보낸다. Isaac ROS Deploy는 정책의 입출력을 로봇 쪽 관측과 동작 인터페이스에 연결한다. ROS 2 토픽 기반 노드와 `ros2_control` 기반 런타임이 제공된다. [Isaac ROS Deploy][deploy] · [Deploy 패키지 참조][deploy-reference]
- **작업 관제.** Cloud Control의 이동 로봇 예제에서는 VDA 5050/MQTT 작업 요청을 Nav2나 ROS 액션에 연결하고 진행 상태를 관제에 돌려준다. `isaac_ros_scene_recorder`와 휴머노이드 작업 서버도 같은 저장소에 있다. [Cloud Control][cloud] · [플릿 튜토리얼][fleet]

</details>

## 저장소별 패키지

5.1 공식 인덱스의 **23개 저장소**에서 `v5.1-0` 태그의 `package.xml`을 대조해 **159개 패키지**를 정리했다. 실행 노드와 함께 메시지, 런치, 모델 설치, 테스트 패키지도 포함한다. 공식 문서에 별도로 소개된 항목은 해당 문서로 연결했다. 토픽·파라미터와 설치 절차는 5.1 문서를 기준으로 확인한다. [NVIDIA 전체 인덱스][packages] · [릴리스 소스 예시][manifest-tag]

<details>
<summary>Isaac ROS 5.1의 저장소 23개와 패키지 159개</summary>

- **[AprilTag](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_apriltag/index.html)** — `isaac_ros_apriltag`
- **[Benchmark](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_benchmark/index.html)** — `isaac_ros_apriltag_benchmark`, `isaac_ros_benchmark`, `isaac_ros_centerpose_benchmark`, `isaac_ros_detectnet_benchmark`, `isaac_ros_dnn_image_encoder_benchmark`, `isaac_ros_dope_benchmark`, `isaac_ros_ess_benchmark`, `isaac_ros_foundationpose_benchmark`, `isaac_ros_foundationstereo_benchmark`, `isaac_ros_franka_cumotion_benchmark`, `isaac_ros_franka_ompl_benchmark`, `isaac_ros_grounding_dino_benchmark`, `isaac_ros_h264_decoder_benchmark`, `isaac_ros_h264_encoder_benchmark`, `isaac_ros_image_proc_benchmark`, `isaac_ros_moveit_benchmark`, `isaac_ros_occupancy_grid_localizer_benchmark`, `isaac_ros_rtdetr_benchmark`, `isaac_ros_segformer_benchmark`, `isaac_ros_segment_anything2_benchmark`, `isaac_ros_segment_anything_benchmark`, `isaac_ros_stereo_image_proc_benchmark`, `isaac_ros_tensor_rt_benchmark`, `isaac_ros_triton_benchmark`, `isaac_ros_unet_benchmark`, `isaac_ros_ur5_cumotion_benchmark`, `isaac_ros_ur5_ompl_benchmark`, `ur5_gripper_moveit_config`, `ur5_robotiq_85_description`
- **[Cloud Control](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cloud_control/index.html)** — `isaac_ros_cloud_control_interface`, `isaac_ros_humanoid_task_server`, `isaac_ros_json_info_generator`, `isaac_ros_mega_controller`, `isaac_ros_mega_node_monitor`, `isaac_ros_mission_client`, `isaac_ros_mqtt_bridge`, `isaac_ros_scene_recorder`, `isaac_ros_scene_recorder_interface`, `isaac_ros_vda5050_client`, `isaac_ros_vda5050_client_bringup`, `vda5050_action_handler`, `vda5050_action_handler_plugins`, `vda5050_msgs`
- **[Common](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_common/index.html)** — `isaac_common`, `isaac_common_py`, `isaac_ros_apriltag_interfaces`, `isaac_ros_common`, `isaac_ros_gpu_partitioning`, `isaac_ros_launch_utils`, `isaac_ros_nitros_bridge_interfaces`, `isaac_ros_nova_interfaces`, `isaac_ros_pointcloud_interfaces`, `isaac_ros_r2b_galileo`, `isaac_ros_tensor_list_interfaces`, `isaac_ros_tensor_msgs`, `isaac_ros_test`, `isaac_ros_test_cmake`, `isaac_ros_topic_tools`
- **[Compression](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_compression/index.html)** — `isaac_ros_h264_decoder`, `isaac_ros_h264_encoder`
- **[cuMotion](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cumotion/index.html)** — `isaac_ros_cumotion`, `isaac_ros_cumotion_controllers`, `isaac_ros_cumotion_examples`, `isaac_ros_cumotion_interfaces`, `isaac_ros_cumotion_moveit`, `isaac_ros_cumotion_object_attachment`, `isaac_ros_cumotion_robot_description`, `isaac_ros_cumotion_robot_segmenter`
- **[Data Tools](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_data_tools/index.html)** — `isaac_ros_mcap_lerobot_converter`, `isaac_ros_tensor_inspector`
- **[Deploy](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_deploy/index.html)** — `isaac_deploy_core`, `isaac_ros_deploy`, `isaac_ros_deploy_bringup`, `isaac_ros_deploy_converters`, `isaac_ros_deploy_interfaces`, `isaac_ros_deploy_isaac_sim_extension`, `isaac_ros_deploy_reference_applications`, `isaac_ros_deploy_ros2_control`, `isaac_ros_inverse_dynamics`
- **[DNN Inference](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_inference/index.html)** — `isaac_ros_dnn_image_encoder`, `isaac_ros_tensor_proc`, `isaac_ros_tensor_rt`, `isaac_ros_triton`, `tensorrt_conversions`, `triton_conversions`
- **[DNN Stereo Depth](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_stereo_depth/index.html)** — `isaac_ros_dnn_stereo_decoder`, `isaac_ros_ess`, `isaac_ros_ess_models_install`, `isaac_ros_foundationstereo`, `isaac_ros_foundationstereo_models_install`
- **[Grasping](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_grasping/index.html)** — `isaac_ros_graspgenx`, `isaac_ros_graspgenx_interfaces`, `isaac_ros_graspgenx_models_install`
- **[Image Pipeline](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/index.html)** — `cvcuda_conversions`, `isaac_ros_cvcuda_utils`, `isaac_ros_depth_image_proc`, `isaac_ros_image_pipeline`, `isaac_ros_image_proc`, `isaac_ros_stereo_image_proc`, `isaac_ros_vpi_utils`, `pointcloud_conversions`, `vpi_conversions`
- **[Image Segmentation](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_segmentation/index.html)** — `isaac_ros_peoplesemseg_models_install`, `isaac_ros_segformer`, `isaac_ros_segment_anything`, `isaac_ros_segment_anything2`, `isaac_ros_segment_anything2_interfaces`, `isaac_ros_unet`, `isaac_ros_unet_kernels`
- **[Jetson](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_jetson/index.html)** — `isaac_ros_jetson_stats`, `isaac_ros_jetson_stats_services`
- **[Mapping and Localization](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_mapping_and_localization/index.html)** — `isaac_mapping_ros`, `isaac_ros_occupancy_grid_localizer`, `isaac_ros_pointcloud_utils`, `isaac_ros_visual_global_localization`
  - 5.1 문서의 추가 항목 · [`isaac_ros_visual_mapping`](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_mapping_and_localization/isaac_ros_visual_mapping/index.html)
- **[Nvblox](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/index.html)** — `isaac_ros_nvblox`, `multi_realsense_emitter_synchronizer`, `nvblox_examples_bringup`, `nvblox_image_padding`, `nvblox_message_adapters`, `nvblox_msgs`, `nvblox_nav2`, `nvblox_ros`, `nvblox_ros_common`, `nvblox_ros_python_utils`, `nvblox_rviz_plugin`, `nvblox_test`, `nvblox_test_data`, `realsense_splitter`, `semantic_label_conversion`
- **[Object Detection](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_object_detection/index.html)** — `isaac_ros_detectnet`, `isaac_ros_grounding_dino`, `isaac_ros_grounding_dino_interfaces`, `isaac_ros_grounding_dino_models_install`, `isaac_ros_peoplenet_models_install`, `isaac_ros_rtdetr`, `isaac_ros_rtdetr_models_install`, `isaac_ros_yolov8`
- **[Physical AI](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_physical_ai/index.html)** — `isaac_ros_data_flywheel`, `isaac_ros_unitree_g1_cloud_control_bringup`, `isaac_ros_unitree_g1_gr00t`, `isaac_ros_unitree_g1_recorder`, `isaac_ros_unitree_g1_teleop_bringup`
- **[Pose Estimation](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_pose_estimation/index.html)** — `isaac_ros_centerpose`, `isaac_ros_dope`, `isaac_ros_foundationpose`, `isaac_ros_foundationpose_models_install`, `isaac_ros_pose_proc`
- **[Robots](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_robots/index.html)** — `isaac_ros_robots_tools`, `unitree_g1_bringup`, `unitree_g1_description`, `unitree_hg_ros2_control`
  - 5.1 문서의 추가 항목 · [`franka_fr3_ros2_control`](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_robots/franka_fr3_ros2_control/index.html)
- **[SIPL Camera](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_sipl_camera/index.html)** — `isaac_ros_sipl_camera`
- **[Teleop](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_teleop/index.html)** — `isaac_ros_teleop`, `isaac_teleop_core`, `teleop_ros2_interfaces`
- **[Visual SLAM](https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/index.html)** — `isaac_ros_cuvslam`, `isaac_ros_visual_slam_interfaces`

</details>

관련 글 · [Isaac Sim·Isaac Lab](/blog/isaac-sim-lab/) · [ROS 2 통신과 CLI](/blog/ros2-communication-cli/) · [Jetson CUDA 전력 모드별 벤치마크](/blog/jetson-cuda-power-benchmark/) · [Nav2 구성과 실행 흐름](/blog/nav2-navigation-study/)

[packages]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/index.html
[stereo]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/isaac_ros_stereo_image_proc/index.html
[cuvslam]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html
[frames]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html#coordinate-frames
[quickstart]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html#quickstart
[topics]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_visual_slam/isaac_ros_cuvslam/index.html#ros-topics-published
[validation]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/visual_slam/cuvslam/validating_cuvslam_setup.html
[nvblox]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/index.html
[nvblox-topics]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/isaac_ros_nvblox/api/topics_and_services.html
[nvblox-config]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/isaac_ros_nvblox/api/parameters.html
[nvblox-nav2]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/nvblox_nav2/index.html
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
[sensors]: https://nvidia-isaac-ros.github.io/v/release-5.1/getting_started/sensors/index.html
[system-setup]: https://nvidia-isaac-ros.github.io/v/release-5.1/getting_started/index.html
[image-pipeline]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/index.html
[visual-localizer]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_mapping_and_localization/isaac_ros_visual_global_localization/index.html
[grid-localizer]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_mapping_and_localization/isaac_ros_occupancy_grid_localizer/index.html
[realsense-nvblox]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/scene_reconstruction/nvblox/tutorials/tutorial_realsense.html
[dnn-stereo]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_stereo_depth/index.html
[stereo-decoder]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_stereo_depth/isaac_ros_dnn_stereo_decoder/index.html#api
[dnn]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_inference/index.html
[inference]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/dnn_inference/tensorrt_and_triton_info.html
[rtdetr]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_object_detection/isaac_ros_rtdetr/index.html
[apriltag]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_apriltag/isaac_ros_apriltag/index.html
[detection]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_object_detection/index.html
[segmentation]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_segmentation/index.html
[foundationpose]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_pose_estimation/isaac_ros_foundationpose/index.html
[grasp]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_grasping/isaac_ros_graspgenx/index.html
[cumotion]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cumotion/index.html
[moveit-sim]: https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/manipulation/cumotion_moveit/tutorial_isaac_sim.html
[robots]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_robots/index.html
[physical-workflow]: https://nvidia-isaac-ros.github.io/v/release-5.1/reference_workflows/isaac_for_physical_ai/tutorials/tutorials.html
[data-tools]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_data_tools/index.html
[deploy]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_deploy/index.html
[deploy-reference]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_deploy/reference/package_reference.html
[cloud]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cloud_control/index.html
[fleet]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cloud_control/isaac_ros_mission_client/isaac_ros_mission_client.html
[run-benchmark]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_benchmark/isaac_ros_benchmark/index.html
[manifest-tag]: https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_visual_slam/tree/v5.1-0
[pkg-isaac-ros-sipl-camera]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_sipl_camera/isaac_ros_sipl_camera/index.html
[pkg-isaac-ros-image-proc]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/isaac_ros_image_proc/index.html
[pkg-isaac-ros-depth-image-proc]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_pipeline/isaac_ros_depth_image_proc/index.html
[pkg-isaac-ros-ess]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_stereo_depth/isaac_ros_ess/index.html
[pkg-isaac-ros-foundationstereo]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_stereo_depth/isaac_ros_foundationstereo/index.html
[pkg-isaac-ros-dnn-stereo-decoder]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_stereo_depth/isaac_ros_dnn_stereo_decoder/index.html
[pkg-nvblox-ros]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_nvblox/nvblox_ros/index.html
[pkg-isaac-ros-dnn-image-encoder]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_inference/isaac_ros_dnn_image_encoder/index.html
[pkg-isaac-ros-tensor-rt]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_inference/isaac_ros_tensor_rt/index.html
[pkg-isaac-ros-triton]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_dnn_inference/isaac_ros_triton/index.html
[pkg-isaac-ros-detectnet]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_object_detection/isaac_ros_detectnet/index.html
[pkg-isaac-ros-yolov8]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_object_detection/isaac_ros_yolov8/index.html
[pkg-isaac-ros-grounding-dino]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_object_detection/isaac_ros_grounding_dino/index.html
[pkg-isaac-ros-unet]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_segmentation/isaac_ros_unet/index.html
[pkg-isaac-ros-segformer]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_segmentation/isaac_ros_segformer/index.html
[pkg-isaac-ros-segment-anything]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_segmentation/isaac_ros_segment_anything/index.html
[pkg-isaac-ros-segment-anything2]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_image_segmentation/isaac_ros_segment_anything2/index.html
[pkg-isaac-ros-centerpose]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_pose_estimation/isaac_ros_centerpose/index.html
[pkg-isaac-ros-dope]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_pose_estimation/isaac_ros_dope/index.html
[pkg-isaac-ros-cumotion]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cumotion/isaac_ros_cumotion/index.html
[pkg-isaac-ros-cumotion-moveit]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cumotion/isaac_ros_cumotion_moveit/index.html
[pkg-isaac-ros-teleop]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_teleop/isaac_ros_teleop/index.html
[pkg-isaac-ros-unitree-g1-recorder]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_physical_ai/isaac_ros_unitree_g1_recorder/index.html
[pkg-isaac-ros-mcap-lerobot-converter]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_data_tools/isaac_ros_mcap_lerobot_converter/index.html
[pkg-isaac-ros-mission-client]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_cloud_control/isaac_ros_mission_client/index.html
[pkg-isaac-ros-h264-encoder]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_compression/isaac_ros_h264_encoder/index.html
[pkg-isaac-ros-h264-decoder]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_compression/isaac_ros_h264_decoder/index.html
[pkg-isaac-ros-jetson-stats]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_jetson/isaac_ros_jetson_stats/index.html
