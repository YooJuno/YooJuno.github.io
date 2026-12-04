---
title: "Visual SLAM 빌드와 실행 환경"
slug: "visual-slam-development-environment"
date: "2025-03-01"
updated: "2026-12-04"
category: "Perception"
tags: [SLAM, OpenCV, ROS2]
summary: "ORB-SLAM3의 EuRoC 예제부터 ROS 2 센서 입력까지 실행에 필요한 설정을 확인한다."
---

Visual SLAM을 처음 띄울 때는 프로젝트에서 제공하는 데이터셋과 카메라 설정으로 시작하는 편이 빠르다. 그 상태에서 궤적이 나오면 카메라나 rosbag을 연결할 때 새로 맞춰야 할 항목을 좁힐 수 있다.

## 1. 구현별 확인 항목

| 구현 | 실행 전에 확인할 항목 | 시작 자료 |
| --- | --- | --- |
| ORB-SLAM3 | 카메라와 IMU 조합, Vocabulary, OpenCV, Eigen, Pangolin | [공식 저장소](https://github.com/UZ-SLAMLab/ORB_SLAM3) |
| stella_vslam | 카메라 모델, FBoW, core와 examples 및 viewer 버전 | [공식 설치 문서](https://stella-cv.readthedocs.io/en/latest/installation.html) |
| RTAB-Map | core와 ROS wrapper 버전, 센서 토픽, 오도메트리, TF | [ROS 2 저장소](https://github.com/introlab/rtabmap_ros) |
| Isaac ROS Visual SLAM | 플랫폼과 드라이버, ROS 배포판, 입력 토픽 | [공식 저장소](https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_visual_slam) |

프로젝트가 수정한 g2o를 함께 제공하는 경우가 있다. 빌드를 재현하려면 체크아웃한 소스의 설치 문서에서 지정한 의존성 버전을 사용한다.

## 2. ORB-SLAM3와 EuRoC

공식 저장소의 의존성을 준비한 뒤 `build.sh`로 라이브러리와 예제를 빌드한다. 여기서 오류가 나면 포함된 외부 라이브러리와 ORB-SLAM3 본체 중 어느 단계에서 실패했는지 빌드 로그를 먼저 본다.

EuRoC의 `MH_01_easy`를 압축 해제한 다음 ORB-SLAM3 저장소 루트에서 실행한다. `/path/to/MH_01_easy`는 `mav0`가 들어 있는 실제 디렉터리로 바꾼다.

```bash
./Examples/Stereo/stereo_euroc Vocabulary/ORBvoc.txt \
  Examples/Stereo/EuRoC.yaml /path/to/MH_01_easy \
  Examples/Stereo/EuRoC_TimeStamps/MH01.txt
```

예제는 `MH01.txt`의 나노초 타임스탬프를 파일 이름으로 써서 `mav0/cam0/data`와 `mav0/cam1/data`에서 같은 시각의 PNG를 읽는다. 첫 프레임부터 읽지 못하면 두 디렉터리에 해당 이름의 PNG가 있는지부터 확인한다. 영상은 읽히는데 추적이 반복해서 끊기면 좌우 카메라 순서, 해상도와 YAML의 카메라 설정을 대조한다. IMU를 함께 쓰는 실행 파일에서는 카메라와 IMU의 시간 및 외부 캘리브레이션도 확인한다. [ORB-SLAM3 EuRoC 예제 소스](https://github.com/UZ-SLAMLab/ORB_SLAM3/blob/master/Examples/Stereo/stereo_euroc.cc).

ATE로 궤적을 비교할 때는 같은 기준 궤적과 타임스탬프 연결, 좌표 정렬 규칙을 쓴다. 절대 스케일을 알 수 없는 단안 궤적은 계산할 때 스케일 보정을 적용했는지도 기록한다.

## 3. stella_vslam Mapping과 Localization

core 라이브러리, examples 실행 파일, 선택한 viewer의 버전을 맞춘다. 실행할 때 Vocabulary, 영상, 카메라 설정 파일의 경로를 지정한다.

공식 영상 예제의 주요 옵션은 다음과 같다.

| 옵션 | 의미 |
| --- | --- |
| `-v` | ORB Vocabulary |
| `-m` | 입력 영상 |
| `-c` | 카메라와 추적 설정 |
| `--map-db-out` | 생성한 맵 저장 |
| `--map-db-in` | 기존 맵 입력 |
| `--disable-mapping` | 맵 갱신을 끄고 위치 추정 |

설정 파일의 카메라 모델은 원본 영상에 맞춰 고른다. 예를 들어 360도 영상을 equirectangular 모델로 처리한다면 해상도도 비디오 파일과 맞춘다. [stella_vslam 공식 실습](https://stella-cv.readthedocs.io/en/latest/simple_tutorial.html).

## 4. RTAB-Map과 Isaac ROS

RTAB-Map은 먼저 ROS 배포판에서 제공하는 바이너리 패키지로 확인할 수 있다. 소스 빌드가 필요하면 core와 ROS wrapper가 지원하는 버전을 맞추고 워크스페이스에서 `rosdep`으로 의존성을 설치한다.

Isaac ROS는 설치할 릴리스의 ROS 배포판과 JetPack 버전을 먼저 확인한다. 예를 들어 3.1의 Quickstart는 Humble을 기준으로 한다. [Isaac ROS 3.1 Visual SLAM](https://nvidia-isaac-ros.github.io/v/release-3.1/repositories_and_packages/isaac_ros_visual_slam/index.html).

맵을 저장하거나 불러올 때는 실행 중인 노드의 서비스 이름과 타입을 `ros2 service list -t`와 `ros2 interface show`로 확인한다.

<div id="5-실행-전-체크리스트" class="post-heading-anchor" aria-hidden="true"></div>

## 5. ROS 2에서 입력 확인

녹화본으로 실행한다면 `ros2 bag info`로 영상과 `camera_info`, IMU 등 필요한 토픽이 들어 있는지 확인한다. 아래 영상 토픽과 프레임 이름은 예시이므로 실행 중인 환경에 맞춰 바꾼다.

```bash
ros2 bag info /path/to/bag
ros2 topic info --verbose /camera/left/image_rect
ros2 run tf2_ros tf2_echo base_link camera_link
```

토픽은 보이는데 프레임이 들어오지 않으면 이름과 타입, 발행자와 구독자의 QoS부터 비교한다. 프레임이 들어오고 궤적이 맞지 않는 경우에는 영상과 IMU의 타임스탬프, 카메라 캘리브레이션, 메시지에 적힌 프레임과 TF를 차례로 확인한다. 재생 시각을 ROS 시계로 쓸 때는 `ros2 bag play /path/to/bag --clock`으로 `/clock`을 발행하고 사용하는 노드에서 `use_sim_time`을 켠다. [rosbag2 재생 가이드](https://github.com/ros2/rosbag2/tree/jazzy/ros2bag), [ROS 2 tf2 도구](https://docs.ros.org/en/jazzy/Tutorials/Intermediate/Tf2/Introduction-To-Tf2.html).

나중에 같은 시험을 반복하려면 bag과 설정 파일, 사용한 코드 버전을 함께 기록한다. 프레임 구성과 결과를 기록한 예는 [Galileo rosbag 재생 실험](/blog/isaac-ros/#galileo-rosbag-재생-실험)에 있다.
