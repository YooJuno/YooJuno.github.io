---
title: "ROS 2 CLI로 토픽·서비스·액션 점검"
slug: "ros2-communication-cli"
date: "2025-04-04"
updated: "2026-12-04"
category: "시스템 통합"
tags: [ROS2, QoS, CLI]
summary: "ROS 2 CLI로 노드와 메시지를 확인하고, QoS가 맞지 않을 때 수신이 어떻게 달라지는지 살펴본다."
---

카메라 토픽이 목록에 뜨는데 영상이 들어오지 않을 때가 있다. ROS 2 Jazzy에서는 CLI로 토픽의 타입, 발행자와 구독자의 설정, 실제 메시지 수신을 차례로 확인할 수 있다.

## 1. 통신 방식

| 요소 | 용도 | 예시 |
| --- | --- | --- |
| Topic | 메시지 발행과 구독 | 카메라 영상, IMU, 속도 명령 |
| Service | 요청과 응답 | 설정 초기화, 상태 조회 |
| Action | 진행 상태와 취소가 필요한 작업 | 목표 위치까지 이동 |
| Parameter | 노드의 설정값 | 처리 주기, 프레임 이름 |

목표 지점까지 이동하는 동작에는 액션이 맞다. 이동 중 남은 거리 같은 피드백을 받고 필요하면 작업을 취소할 수 있다.

## 2. Turtlesim 실습

Jazzy의 `turtlesim` 패키지가 설치된 환경에서 서로 다른 터미널에 실행한다. 각 터미널에서 ROS 환경을 먼저 읽는다.

```bash
ros2 run turtlesim turtlesim_node
```

```bash
ros2 run turtlesim turtle_teleop_key
```

다른 터미널에서 구조와 인터페이스를 조회한다.

```bash
ros2 node list
ros2 node info /turtlesim
ros2 topic list -t
ros2 topic info /turtle1/cmd_vel --verbose
ros2 interface show geometry_msgs/msg/Twist
ros2 topic echo /turtle1/cmd_vel
```

`ros2 topic echo`를 실행하면 구독자가 하나 더 생긴다. 이미지처럼 데이터가 큰 토픽은 확인을 마치면 `Ctrl+C`로 종료한다.

<div id="3-발행호출리맵" class="post-heading-anchor" aria-hidden="true"></div>

## 3. 발행·호출·Remapping

```bash
ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist \
  "{linear: {x: 1.0}, angular: {z: 0.5}}"
ros2 service type /clear
ros2 service call /clear std_srvs/srv/Empty "{}"
```

앞의 속도 명령은 Turtlesim에서 한 번 발행하는 실습이다. 실제 로봇의 속도 명령을 확인할 때는 컨트롤러가 명령을 언제까지 유지하는지도 확인한다. 타입과 YAML 필드가 궁금하면 `ros2 interface show`로 해당 메시지를 조회한다.

다른 이름의 토픽으로 연결하려면 remapping을 사용한다.

```bash
ros2 run turtlesim turtle_teleop_key --ros-args -r turtle1/cmd_vel:=turtle2/cmd_vel
```

`turtle2`는 먼저 생성해 둔다. 리맵이 적용된 최종 토픽 이름은 `ros2 node info`로 확인한다.

## 4. 액션과 파라미터

```bash
ros2 action list -t
ros2 action info /turtle1/rotate_absolute
ros2 action send_goal /turtle1/rotate_absolute turtlesim/action/RotateAbsolute "{theta: 1.57}" --feedback
ros2 param list /turtlesim
ros2 param get /turtlesim background_r
ros2 param set /turtlesim background_r 120
```

실행 중 바꿀 수 있는 파라미터는 노드가 정한다. 재시작 후에도 같은 값이 필요하면 YAML이나 launch 파일에 넣는다.

## 5. QoS 호환성

| 정책 | 확인할 의미 |
| --- | --- |
| Reliability | Reliable / Best effort |
| Durability | Volatile / Transient local |
| History와 Depth | 보관 방식과 큐 크기 |
| Deadline과 Lifespan | 예상 갱신 간격과 메시지 유효 기간 |

Best effort로 발행하는 카메라에 reliable을 요구하는 구독자를 붙이면 영상이 전달되지 않는다. Reliable 발행자는 두 종류의 구독자가 받을 수 있다. 두 조합 모두 durability 등 나머지 정책도 호환돼야 한다. [공식 QoS 호환 표](https://docs.ros.org/en/jazzy/Concepts/Intermediate/About-Quality-of-Service-Settings.html#qos-compatibilities).

이 상황은 카메라 없이 문자열 하나로 확인할 수 있다. 첫 터미널에서 best effort로 초당 두 번 발행한다.

```bash
ros2 topic pub --rate 2 --qos-reliability best_effort \
  /qos_demo std_msgs/msg/String "{data: 'hello'}"
```

두 번째 터미널에서 reliable로 구독한다. 토픽은 발견되지만 `hello`가 출력되지 않는다. 세 번째 터미널에서 `info`를 실행하면 발행자와 구독자의 Reliability 설정이 다르게 표시된다.

```bash
ros2 topic echo --qos-reliability reliable /qos_demo
# 세 번째 터미널
ros2 topic info --verbose /qos_demo
```

두 번째 터미널에서 기존 구독을 종료하고 best effort로 다시 실행하면 메시지가 출력된다.

```bash
ros2 topic echo --qos-reliability best_effort /qos_demo
```

## 6. 데이터가 안 보일 때

1. 발행 노드가 뜨는지 확인한다. 여러 장치라면 `ROS_DOMAIN_ID`, discovery 범위, RMW와 네트워크 설정도 확인한다.
2. 토픽의 최종 이름과 메시지 타입을 맞춘다.
3. `ros2 topic info --verbose`로 양쪽 QoS를 비교한다.
4. 수신이 간헐적으로 멈추면 `ros2 topic hz`로 구독 측에서 본 주기를 확인하고 노드 로그와 대조한다.

`hz`도 별도의 구독자이므로 출력에는 발행 주기 외에 전송과 구독 측 부하가 반영된다. [ROS 2 토픽 튜토리얼](https://docs.ros.org/en/jazzy/Tutorials/Beginner-CLI-Tools/Understanding-ROS2-Topics/Understanding-ROS2-Topics.html).
