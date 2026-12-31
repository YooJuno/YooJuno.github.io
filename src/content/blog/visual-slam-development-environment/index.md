---
title: "Visual SLAM 실습"
slug: "visual-slam-development-environment"
date: "2025-03-01"
updated: "2026-12-31"
category: "Perception"
tags: [SLAM, OpenCV, ROS2]
summary: "ORB-SLAM3의 EuRoC 궤적 추정, stella_vslam 지도 재사용, ROS 2의 영상·IMU·TF 설정."
---

**ORB-SLAM3**로 EuRoC 스테레오 영상의 카메라 궤적을 구한다. [stella_vslam](/blog/stella-vslam/)에서는 첫 영상으로 만든 지도를 불러와 두 번째 영상의 카메라 위치를 추정한다.

<div id="1-구현별-확인-항목" class="post-heading-anchor" aria-hidden="true"></div>

## 개발 환경

<div class="post-compact-table">

| 구현 | 설정 |
| --- | --- |
| [ORB-SLAM3](https://github.com/UZ-SLAMLab/ORB_SLAM3) | 센서 조합, Vocabulary, OpenCV, Eigen, Pangolin |
| [stella_vslam](https://stella-cv.readthedocs.io/en/latest/installation.html) | 카메라 모델, FBoW, core와 viewer 버전 |
| [RTAB-Map](https://github.com/introlab/rtabmap_ros) | core와 ROS wrapper 버전, 센서 토픽, TF |
| [Isaac ROS Visual SLAM](https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_visual_slam) | GPU, 드라이버, ROS 배포판, 입력 토픽 |

</div>

ORB-SLAM3는 수정한 g2o를 저장소의 `Thirdparty` 디렉터리에 포함한다. 빌드에는 해당 버전을 사용한다.

<div id="2-orb-slam3와-euroc" class="post-heading-anchor" aria-hidden="true"></div>

## ORB-SLAM3와 EuRoC

[ORB-SLAM3 저장소](https://github.com/UZ-SLAMLab/ORB_SLAM3)의 루트에서 `./build.sh`를 실행하면 `Examples/Stereo/stereo_euroc`가 생성된다.

[EuRoC MAV](https://projects.asl.ethz.ch/datasets/euroc-mav/)의 `MH_01_easy` 시퀀스를 사용한다. 아래 명령에서 `/path/to/MH_01_easy`는 `mav0` 폴더의 상위 경로다.

<figure class="post-figure post-figure--diagram">

<div class="post-figure-pair">

![EuRoC Machine Hall 시퀀스를 촬영한 ETH 기계실](./machine-hall.jpg)

![기체에 고정된 스테레오 카메라 CAM0과 CAM1, IMU 및 기준 좌표계](./euroc-rig.png)

</div>

<figcaption>EuRoC Machine Hall과 촬영 장비의 좌표계. CAM0과 CAM1이 스테레오 영상 쌍을 기록한다. <a href="https://projects.asl.ethz.ch/datasets/euroc-mav/">ETH Zürich ASL, EuRoC MAV Dataset</a></figcaption>
</figure>

```bash
./Examples/Stereo/stereo_euroc Vocabulary/ORBvoc.txt \
  Examples/Stereo/EuRoC.yaml /path/to/MH_01_easy \
  Examples/Stereo/EuRoC_TimeStamps/MH01.txt
```

[stereo_euroc.cc](https://github.com/UZ-SLAMLab/ORB_SLAM3/blob/master/Examples/Stereo/stereo_euroc.cc)는 [MH01.txt](https://github.com/UZ-SLAMLab/ORB_SLAM3/blob/master/Examples/Stereo/EuRoC_TimeStamps/MH01.txt)의 각 시각에 해당하는 PNG 두 장을 읽는다.

- **첫 프레임** — `mav0/cam0/data`와 `mav0/cam1/data`에 모두 `1403636579763555584.png`가 있어야 한다.
- **센서 구성** — 이 명령은 좌우 영상만 사용한다. IMU까지 결합하려면 Stereo-Inertial 예제와 해당 설정 파일을 쓴다.
- **출력** — 실행 디렉터리의 `CameraTrajectory.txt`에 프레임 궤적, `KeyFrameTrajectory.txt`에 keyframe 궤적이 저장된다.

궤적 오차(ATE)를 비교할 때는 추정 궤적과 기준 궤적의 타임스탬프를 대응시키고 좌표계를 정렬한다. 스테레오는 실제 축척을 유지한 채 위치와 회전만 맞춘다. 단안 결과는 축척 보정 여부를 함께 기록한다.

<figure class="post-figure post-figure--diagram">

![ORB-SLAM3에서 센서 구성별로 EuRoC 각 시퀀스를 10회 실행한 궤적 오차](./euroc-ate.png)

<figcaption>열은 시퀀스, 행은 반복 실행 번호다. 왼쪽 아래는 Stereo, 오른쪽 아래는 Stereo-Inertial 구성이다. V203에서 IMU를 함께 쓰면 10회 실행 사이의 오차 편차가 작아진다. <a href="https://arxiv.org/pdf/2007.11898#page=11">Campos 외, 2021, 그림 4</a></figcaption>
</figure>

<div id="3-stellavslam-mapping과-localization" class="post-heading-anchor" aria-hidden="true"></div>

## stella_vslam 지도 저장과 재사용

core 라이브러리, examples 실행 파일, 선택한 viewer의 버전을 맞춘다. 실행할 때 Vocabulary, 영상, 카메라 설정 파일의 경로를 지정한다.

[공식 예제](https://stella-cv.readthedocs.io/en/latest/simple_tutorial.html)는 첫 영상에서 `--map-db-out map.msg`로 지도를 저장한다. 두 번째 영상에서는 `--map-db-in map.msg --disable-mapping`으로 지도를 고정하고 카메라 자세만 추정한다.

<div class="post-compact-table">

| 옵션 | 의미 |
| --- | --- |
| `-v` | ORB Vocabulary |
| `-m` | 입력 영상 |
| `-c` | 카메라와 추적 설정 |
| `--map-db-out` | 생성한 맵 저장 |
| `--map-db-in` | 기존 맵 입력 |
| `--disable-mapping` | 맵 갱신을 끄고 위치 추정 |

</div>

360° 영상은 equirectangular 카메라 모델을 선택하고 설정 파일의 해상도를 원본 영상에 맞춘다.

<div id="4-rtab-map과-isaac-ros" class="post-heading-anchor" aria-hidden="true"></div>

## RTAB-Map과 Isaac ROS

RTAB-Map은 먼저 ROS 배포판에서 제공하는 바이너리 패키지로 확인할 수 있다. 소스 빌드가 필요하면 core와 ROS wrapper가 지원하는 버전을 맞추고 워크스페이스에서 `rosdep`으로 의존성을 설치한다.

Isaac ROS는 설치할 릴리스의 ROS 배포판과 JetPack 버전을 먼저 확인한다. 예를 들어 3.1의 Quickstart는 Humble을 기준으로 한다. [Isaac ROS 3.1 Visual SLAM](https://nvidia-isaac-ros.github.io/v/release-3.1/repositories_and_packages/isaac_ros_visual_slam/index.html).

맵을 저장하거나 불러올 때는 실행 중인 노드의 서비스 이름과 타입을 `ros2 service list -t`와 `ros2 interface show`로 확인한다.

<div id="5-실행-전-체크리스트" class="post-heading-anchor" aria-hidden="true"></div>

<div id="5-ros-2에서-입력-확인" class="post-heading-anchor" aria-hidden="true"></div>

## ROS 2 센서 입력

녹화본으로 실행한다면 `ros2 bag info`로 영상과 `camera_info`, IMU 등 필요한 토픽이 들어 있는지 확인한다. 아래 영상 토픽과 프레임 이름은 예시이므로 실행 중인 환경에 맞춰 바꾼다.

```bash
ros2 bag info /path/to/bag
ros2 topic info --verbose /camera/left/image_rect
ros2 run tf2_ros tf2_echo base_link camera_link
```

토픽은 보이는데 프레임이 들어오지 않으면 이름과 타입, 발행자와 구독자의 QoS부터 비교한다. 프레임이 들어오고 궤적이 맞지 않는 경우에는 영상과 IMU의 타임스탬프, 카메라 캘리브레이션, 메시지에 적힌 프레임과 TF를 차례로 확인한다. 재생 시각을 ROS 시계로 쓸 때는 `ros2 bag play /path/to/bag --clock`으로 `/clock`을 발행하고 사용하는 노드에서 `use_sim_time`을 켠다. [rosbag2 재생 가이드](https://github.com/ros2/rosbag2/tree/jazzy/ros2bag), [ROS 2 tf2 도구](https://docs.ros.org/en/jazzy/Tutorials/Intermediate/Tf2/Introduction-To-Tf2.html).

[Visual SLAM](/blog/visual-slam/) · [Galileo rosbag 재생 실험](/blog/isaac-ros/#galileo-rosbag-재생-실험)
