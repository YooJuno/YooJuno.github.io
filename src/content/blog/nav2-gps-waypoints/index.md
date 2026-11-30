---
title: "[Nav2] GPS 주행"
slug: "nav2-gps-waypoints"
date: "2026-11-30"
category: "Planning"
tags:
  - ROS2
  - Nav2
  - GNSS
  - RTK
  - robot_localization
summary: "ROS 2 Jazzy에서 위경도 웨이포인트로 주행하는 방법."
---

- **현재 위치** — GNSS·IMU·휠 오도메트리를 융합해 `map` 기준 위치를 구한다.
- **목표 위치** — 위경도를 같은 `map` 좌표로 변환한다.
- **주행** — Nav2가 costmap으로 경로를 계획하고 장애물을 회피한다. [Nav2 Jazzy GPS 튜토리얼](https://docs.nav2.org/jazzy/tutorials/general_tutorials/navigation2_with_gps/navigation2_with_gps/)

[GPS·GNSS·RTK 원리](/blog/gnss-rtk-basics/) · [Nav2 위치 추정과 경로 계획](/blog/nav2-navigation-study/)

<details class="post-toc" id="목차">
<summary>목차</summary>

1. [위치 추정](#위치-추정)
2. [좌표 정렬](#좌표-정렬)
3. [Gazebo 실행](#gazebo-실행)
4. [웨이포인트](#웨이포인트)
5. [Costmap](#costmap)
6. [현장 점검](#현장-점검)

</details>

## 위치 추정

<figure class="post-figure">

![휠 odometry와 IMU가 두 EKF로 들어가고, GNSS 측정과 목표 위경도가 navsat_transform을 통해 map 좌표가 되는 흐름](./gps-nav2-data-flow.svg)

<figcaption>현재 위치와 목표를 같은 map 좌표계로 맞춘다.</figcaption>
</figure>

| 구성 | 역할 |
| --- | --- |
| 로컬 EKF | 휠·IMU 융합. `odom → base_footprint`의 연속적인 움직임을 제공 |
| 글로벌 EKF | 휠·IMU에 GNSS의 `x, y`를 추가. `map → odom`으로 누적 오차를 보정 |
| `navsat_transform_node` | `/gps/fix`를 `/odometry/gps`로 변환. 목표 위경도 변환용 `/fromLL`도 제공 |
| Waypoint Follower | 변환한 목표를 `NavigateToPose`에 순서대로 전달 |

- TF마다 발행 주체를 하나로 지정한다. 예를 들어 글로벌 EKF가 `map → odom`을 발행하면 AMCL·SLAM의 같은 TF 발행을 끈다. [Jazzy 듀얼 EKF 설정](https://github.com/ros-navigation/navigation2_tutorials/blob/jazzy/nav2_gps_waypoint_follower_demo/config/dual_ekf_navsat_params.yaml) · [REP-105](https://github.com/ros-infrastructure/rep/blob/master/rep-0105.rst)

- **EKF를 두 개 두는 이유** — 휠과 IMU는 짧은 이동을 연속적으로 추적하지만 장거리에서 오차가 쌓인다. GNSS는 그 오차를 줄이는 절대 위치를 제공하며, 수신 환경에 따라 좌표가 순간적으로 이동할 수 있다. 글로벌 EKF가 `map → odom`을 보정하는 동안 로컬 EKF의 `odom → base_footprint`는 연속적으로 유지된다.
- **예시** — 휠로 10 m 이동했다고 추정한 구간에서 GNSS가 누적 오차를 보정하면 `map`에서 본 로봇 위치는 바뀔 수 있다. 로컬 costmap과 제어는 연속적인 `odom` 기준으로 로봇의 근거리 움직임을 계산한다.

<details>
<summary>글로벌 EKF의 GPS 입력 설정</summary>

공식 데모의 `ekf_filter_node_map.ros__parameters`에서 GPS 입력에 해당하는 부분이다. 선택 벡터의 첫 두 값만 켜서 위치 `x, y`를 융합한다.

```yaml
world_frame: map
odom1: odometry/gps
odom1_config: [true, true, false,
               false, false, false,
               false, false, false,
               false, false, false,
               false, false, false]
odom1_differential: false
odom1_relative: false
```

[공식 듀얼 EKF 전체 설정](https://github.com/ros-navigation/navigation2_tutorials/blob/jazzy/nav2_gps_waypoint_follower_demo/config/dual_ekf_navsat_params.yaml)

</details>

## 좌표 정렬

- **투영** — Jazzy의 기본은 UTM 계열. `use_local_cartesian: true`로 지역 ENU 접평면을 사용할 수 있다.
- **Datum** — 자동 정렬은 초기 GNSS·방위·오도메트리를 사용한다. 지도와 제한 구역을 재사용하려면 `wait_for_datum: true`와 `datum: [위도, 경도, yaw]`로 기준을 맞춘다.
- **방위** — ENU의 yaw는 동쪽 `0`, 북쪽 `+π/2`, 반시계 방향 증가. `use_odometry_yaw: true`를 쓰려면 오도메트리에 지구 기준 방위가 있어야 한다.
- **안테나** — URDF에 `base_link → gps_link` 장착 위치를 넣고, `NavSatFix` 시각의 TF를 확인한다. [REP-103](https://github.com/ros-infrastructure/rep/blob/master/rep-0103.rst) · [Jazzy navsat_transform 소스](https://github.com/cra-ros-pkg/robot_localization/blob/jazzy-devel/src/navsat_transform.cpp)

- **좌표축 확인** — 진북에서 시계 방향으로 잰 방위각을 `B`라고 하면 ENU yaw는 `π/2 − B`를 한 바퀴 범위로 정규화한 값이다. 예를 들어 진남을 향할 때 `B = π`, yaw는 `−π/2`다. `map`을 저장된 지도에 맞춰 회전했다면 최종 목표 자세는 그 지도의 축을 기준으로 입력한다.
- **기준점 확인** — 고정 지도를 사용한다면 알려진 위치 두 곳의 위경도를 `/fromLL`에 넣어 지도 위의 실제 위치와 비교한다. 두 점이 비슷한 방향으로 함께 밀리면 원점부터, 두 점을 이은 방향이 다르면 지도 축과 방위부터 확인한다.

<details>
<summary>UTM 구역 지도</summary>

<figure class="post-figure">

![세계 지도에 경도 방향의 UTM 구역 경계를 겹쳐 표시한 그림](./utm-zones.jpg)

<figcaption>UTM 구역. 퍼블릭 도메인. <a href="https://commons.wikimedia.org/wiki/File:Utm-zones.jpg">원본</a></figcaption>
</figure>

</details>

## Gazebo 실행

<figure class="post-figure">

![Gazebo Sonoma Raceway의 출발선 근처에 배치된 TurtleBot3](./gazebo-sonoma.jpg)

<figcaption>Sonoma Raceway의 TurtleBot3. Pedro Gonzalez / Nav2 기여자 · 축소 및 JPEG 변환. <a href="https://docs.nav2.org/jazzy/tutorials/general_tutorials/navigation2_with_gps/navigation2_with_gps/#1-setup-gazebo-world">원본</a> · <a href="/content/licenses/nav2-gps-tutorial-apache-2.0.txt">Apache 2.0</a></figcaption>
</figure>

Ubuntu 24.04, ROS 2 Jazzy, Gazebo Harmonic, `rosdep`, `colcon` 기준. 통합 launch가 Gazebo·두 EKF·Nav2를 시작한다. [Nav2 설치](https://docs.nav2.org/jazzy/getting_started/quickstart/quickstart/) · [GPS 데모 소스](https://github.com/ros-navigation/navigation2_tutorials/tree/jazzy/nav2_gps_waypoint_follower_demo)

```bash
source /opt/ros/jazzy/setup.bash
sudo apt install ros-jazzy-navigation2 ros-jazzy-nav2-bringup \
  ros-jazzy-nav2-minimal-tb3-sim

mkdir -p ~/nav2_gps_ws/src
cd ~/nav2_gps_ws
git clone --branch jazzy --single-branch \
  https://github.com/ros-navigation/navigation2_tutorials.git src/navigation2_tutorials
rosdep install --from-paths src/navigation2_tutorials/nav2_gps_waypoint_follower_demo \
  --ignore-src --rosdistro jazzy -r -y
colcon build --packages-select nav2_gps_waypoint_follower_demo --symlink-install
source install/setup.bash

ros2 launch nav2_gps_waypoint_follower_demo gps_waypoint_follower.launch.py \
  use_rviz:=True use_mapviz:=False
```

별도 터미널에서 ROS와 워크스페이스를 불러온 뒤 확인한다.

```bash
source /opt/ros/jazzy/setup.bash
source ~/nav2_gps_ws/install/setup.bash

ros2 topic echo /gps/fix --once
ros2 topic echo /odometry/gps --once
ros2 action info /follow_gps_waypoints
ros2 run tf2_ros tf2_echo map base_footprint
```

- `/odometry/gps`의 프레임은 `map`. TF를 확인한 뒤 `Ctrl+C`로 `tf2_echo`를 닫는다.
- `/fromLL`은 좌표 정렬이 끝나야 변환에 성공한다. 멀티로봇에서는 Jazzy Waypoint Follower의 절대 이름 `/fromLL`을 remap한다. [Waypoint Follower 소스](https://github.com/ros-navigation/navigation2/blob/jazzy/nav2_waypoint_follower/src/waypoint_follower.cpp)

## 웨이포인트

1. **변환 확인** — 아래 Sonoma Raceway 좌표를 `/fromLL`에 보내 `map_point`의 미터 좌표를 확인한다.

```bash
ros2 service call /fromLL robot_localization/srv/FromLL \
  '{ll_point: {latitude: 38.161587576524845, longitude: -122.4547994038464, altitude: 0.0}}'
```

2. **목표 전송** — `gps_poses`에 위도·경도·고도·자세를 넣는다. `w: 1.0`은 `map`의 `+x`를 향하는 자세다. [Jazzy 액션 정의](https://github.com/ros-navigation/navigation2/blob/jazzy/nav2_msgs/action/FollowGPSWaypoints.action)

```bash
ros2 action send_goal /follow_gps_waypoints nav2_msgs/action/FollowGPSWaypoints \
  '{gps_poses: [
    {position: {latitude: 38.161587576524845, longitude: -122.4547994038464, altitude: 0.0},
     orientation: {w: 1.0}}
  ]}' --feedback
```

3. **여러 점 기록·재생** — 각 지점에서 logger로 위치와 yaw를 기록한 뒤 같은 YAML을 follower에 넘긴다. 파일 인자를 생략한 follower는 데모 경로를 사용한다.

```bash
ros2 run nav2_gps_waypoint_follower_demo gps_waypoint_logger "$HOME/gps_waypoints.yaml"
# 기록을 마친 뒤 실행
ros2 run nav2_gps_waypoint_follower_demo logged_waypoint_follower "$HOME/gps_waypoints.yaml"
```

<details>
<summary>웨이포인트 YAML 예시</summary>

```yaml
waypoints:
  - latitude: 38.161491054181276
    longitude: -122.45464431092836
    yaw: 0.0
  - latitude: 38.161587576524845
    longitude: -122.4547994038464
    yaw: 1.57
```

</details>

- **결과 확인** — Python에서는 `BasicNavigator.followGpsWaypoints()`를 사용한다. 액션 결과의 `missed_waypoints`와 변환 실패의 서버 로그를 확인한다. [Simple Commander](https://api.nav2.org/nav2-jazzy/html/md_nav2_simple_commander_README.html)

- **변환값 읽기** — 예를 들어 `map`에서 로봇이 `(2, 1)`에 있고 `/fromLL` 목표가 `(14, 6)`이면 좌표 차이는 `(12, 5)` m이고 직선 거리는 13 m다. 실제 경로는 costmap의 장애물과 통행 비용에 따라 달라진다.

## Costmap

<figure class="post-figure">

![Gazebo에서 이동하는 로봇과 RViz costmap이 함께 표시되는 Nav2 시뮬레이션](./nav2-costmap.gif)

<figcaption>Gazebo 주행과 RViz costmap. Pedro Gonzalez / Nav2 기여자. <a href="https://docs.nav2.org/jazzy/tutorials/general_tutorials/navigation2_with_gps/navigation2_with_gps/#3-setup-navigation-system">원본</a> · <a href="/content/licenses/nav2-gps-tutorial-apache-2.0.txt">Apache 2.0</a></figcaption>
</figure>

- **데모** — 정적 지도 없이 `map`의 50 × 50 m 글로벌 rolling costmap과 `odom`의 로컬 costmap을 사용한다. LiDAR가 장애물을 관측한다.
- **긴 경로** — 목표가 글로벌 창 밖에 있으면 중간 점을 두거나 전체 주행 영역을 담는 지도와 costmap을 사용한다.
- **실외 제약** — 통로, 연석, 금지 구역은 정렬된 지도·keepout 마스크와 환경 센서로 반영한다. [데모 설정](https://github.com/ros-navigation/navigation2_tutorials/blob/jazzy/nav2_gps_waypoint_follower_demo/config/nav2_no_map_params.yaml) · [Keepout Filter](https://docs.nav2.org/jazzy/configuration_and_development/configuration_guide/core_servers/costmap_2d/costmap_filters/keepout_filter/)

- **창 크기 예시** — 로봇이 50 × 50 m 창의 중앙에 있으면 각 축에서 가장자리까지 약 25 m다. `map`의 `+x` 방향으로 30 m 떨어진 점은 위경도 변환이 성공해도 현재 창 밖이다. 중간점을 보내기 전에 RViz에서 글로벌 costmap의 범위와 장애물 표시를 확인한다.

## 현장 점검

| 증상 | 확인 항목 |
| --- | --- |
| GPS는 오는데 `/odometry/gps`가 비어 있음 | TF, 시각·QoS, 방위 입력, 고도. Jazzy는 입력 고도가 NaN이면 `zero_altitude: true`여도 관측을 건너뜀 |
| 목표가 90° 또는 180° 어긋남 | ENU/NED, yaw 부호·원점, 안테나·IMU 장착 및 지도 축 |
| Fixed여도 위치가 일정하게 밀림 | 기준국 좌표, datum, 지도 기준, 안테나 오프셋 |
| 보정이 끊기면 위치가 튐 | Fixed/Float, 보정 나이, 공분산, 중복 TF. 운용 조건을 넘으면 감속·정지하고 위치를 확인한 뒤 재개 |

- **실기체 순서** — 시각과 TF 정렬 → 정지 산포 확인 → 직진·제자리 회전 비교 → GNSS·RTCM 단절 시험.
- **기록 항목** — `NavSatFix`의 ENU 공분산(m²), 수신기 Fixed/Float, 보정 나이, 로컬·글로벌 오도메트리. [EKF 센서 융합](/blog/ekf-sensor-fusion/)
- **시간과 공분산** — 1 m/s로 직진할 때 200 ms 전에 측정한 좌표는 진행 방향으로 약 20 cm 뒤에 있다. 타임스탬프를 먼저 맞추고, 수신기가 준 표준편차를 분산으로 바꿔 넣을 때는 제곱한다. 예를 들어 0.20 m의 표준편차는 0.04 m²의 분산이다. [ROS NavSatFix 정의](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatFix.msg)
