---
title: "Isaac Sim & Isaac Lab"
slug: "isaac-sim-lab"
date: "2026-12-02"
createdAt: "2026-12-02T11:49:45+09:00"
category: "시스템 통합"
tags:
  - Isaac Sim
  - Isaac Lab
  - Isaac ROS
  - ROS 2
  - Robot Learning
  - Simulation
summary: "지도에 없던 상자가 창고 통로를 막았다. Nav2가 경로를 다시 고르는 과정과 다리 로봇이 속도 명령을 따라 걷는 과정을 나눠 본다."
updated: "2026-12-20"
---

창고 통로에 상자 하나를 놓았다. 로봇이 이 상자를 돌아서 선반 끝까지 가게 만들려면 어디서부터 시작할까?

이미 ROS 2와 Nav2로 주행하는 로봇이 있다면, 상자를 두기 전과 후에 로봇이 고른 경로부터 비교해 보고 싶다. 이때 **Isaac Sim**에 통로를 만들고 가상의 라이다를 달면 실제 로봇에서 쓰던 주행 코드를 연결해 볼 수 있다.

그런데 로봇에 다리가 넷이고, 이제 막 걷는 법부터 가르쳐야 한다면 얘기가 달라진다. Nav2가 앞으로 1 m/s로 가라는 명령을 보내도 어느 다리를 얼마나 굽혀야 할지는 정해져 있지 않다. 이 동작을 연습할 환경을 만들고 결과를 평가하는 데 **Isaac Lab**을 쓴다.

## 상자가 지도에 찍히기까지

<figure class="post-figure">

![Isaac Sim으로 재현한 창고를 세 방향에서 본 이미지와, 검은색 장애물 영역 및 흰색 통로를 구분한 2D 점유 지도.](./dreamernav-sim-warehouse.webp)

<figcaption>DreamerNav 연구에서 Isaac Sim으로 만든 학습용 창고의 세 시점과 2D 점유 지도. 원본을 축소해 WebP로 변환했다. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12510832/#F7">Stuart Shanks 외, DreamerNav 그림 7</a> · <a href="https://www.frontiersin.org/files/Articles/1655171/xml-images/frobt-12-1655171-g005.webp">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

그림 오른쪽 아래를 보면 선반 사이에 흰 통로가 길게 나 있다. 이 지도에 없던 상자가 통로 한가운데 생겼다고 하자. 로봇이 상자를 피하려면 주행 중에 받은 센서 데이터로 주변 지도를 갱신해야 한다. Nav2에서 이 지도를 로컬 코스트맵이라고 부른다.

[Isaac Sim의 Nova Carter 예제][nav2-example]를 따라가 보면, 가상 라이다로 찍은 점군이 ROS 2 Bridge를 거쳐 나온다. 예제의 `/scan`은 `pointcloud_to_laserscan`이 이 점군을 수평으로 잘라 만든다. 코스트맵에 상자가 보이지 않을 때 어느 단계에서 사라졌는지 확인하는 순서도 여기서 나온다.

1. **점군**을 RViz2에서 연다. 상자 앞면에 점이 맺혀야 한다. 비어 있다면 시뮬레이터에서 센서의 높이와 방향, 상자의 위치부터 본다.
2. **스캔**을 겹쳐 본다. 점군에는 상자가 보이는데 스캔이 벽까지 뻗어 있다면 변환할 때 남긴 높이 범위에 상자가 들어오는지 확인한다.
3. **코스트맵**과 스캔을 같이 띄우고 로봇을 천천히 돌린다. 고정된 상자가 지도에서 로봇을 따라 움직인다면 센서가 찍힌 시각에 올바른 좌표 변환을 쓸 수 있었는지 확인한다. [RTX LiDAR][lidar] · [ROS 2 Bridge][bridge]

세 번째 문제를 볼 때는 시뮬레이터가 발행하는 `/clock`과 ROS 2 노드의 `use_sim_time`을 먼저 맞춘다. 메시지의 `frame_id`에서 로봇 몸체인 `base_link`까지 변환이 이어져도, 측정 시각과 변환 시각이 다르면 회전하는 동안 장애물 위치가 어긋날 수 있다.

여기까지 확인하고 출발점과 목표를 고정해 두면, 상자 위치만 바꿔 가며 로봇이 어디서 멈추고 언제 새 경로를 찾는지 비교할 수 있다. 카메라로 주변 지도를 만드는 경우는 [Isaac ROS](/blog/isaac-ros/)에서 이어 간다.

## 앞으로 1 m/s라는 명령을 받으면

경로가 정해졌다고 치자. 로봇은 이제 속도 명령을 실제 움직임으로 바꿔야 한다. 이 부분을 보려면 [Isaac Lab의 G1 보행 과제][g1]가 좋은 예다. 앞의 창고 예제에서 로봇을 사람이 걷듯 두 발로 움직이는 G1으로 바꿔 보자.

<figure class="post-figure">

![Isaac Lab에서 높이가 제각각인 블록 모양 지형 위에 배치된 G1 휴머노이드.](./isaaclab-g1-rough.webp)

<figcaption>거친 지면 위의 G1 속도 추종 과제. Isaac Lab 공식 환경 이미지를 축소했다. <a href="https://isaac-sim.github.io/IsaacLab/v3.0.0/source/isaaclab/environments.html">NVIDIA Isaac Lab, G1 Rough 환경</a> · <a href="https://huggingface.co/datasets/nvidia/isaaclab-docs-assets/resolve/f25e304a192f0f9fe7bde6abcb9359bc2c94acfc/environments/previews/locomotion/g1_rough.jpg">원본</a> · <a href="/content/images/blog/media-licenses/isaac-lab.txt">BSD-3-Clause</a></figcaption>
</figure>

G1의 발은 매번 높이가 다른 곳에 닿는다. 같은 자세를 반복하면 한쪽 발이 돌출부에 걸릴 수 있다. 매 순간 몸체가 어떻게 움직이는지, 관절이 얼마나 굽었는지, 어느 방향으로 가야 하는지를 받아 다음 관절 목표를 정하는 함수가 필요하다. 강화학습에서는 이 함수를 **정책**이라고 부른다.

정책이 관절 목표 위치를 내면 액추에이터 모델이 관절에 힘을 가하고 물리 엔진이 다음 자세를 계산한다. 이제 몸체가 실제로 얼마나 전진했고 옆으로 얼마나 밀렸는지 알 수 있다. G1 과제는 명령한 전후·좌우 속도와 회전 속도를 얼마나 잘 따라갔는지 보상에 반영한다. [관측과 행동 설정][velocity] · [액추에이터 모델][actuators] · [G1 보상 설정][rewards]

이 과정을 서로 다른 지형에서 동시에 반복한다. 어떤 로봇이 넘어지면 그 환경만 초기화해서 다시 걷게 한다. 학습한 정책을 비교할 때는 같은 지형에 같은 속도 명령을 주고, 속도 오차와 넘어지기 전까지 걸은 시간을 따로 보면 된다. 평균 속도는 잘 맞아도 턱에서 자주 넘어지는 정책을 구별할 수 있다.

### 물리 계산 네 번에 행동 한 번

물리 엔진이 5 ms마다 자세를 계산한다고 하자. 한 번 정한 관절 목표를 네 번의 물리 계산 동안 그대로 유지하면 정책은 20 ms에 한 번씩 실행된다. 물리는 200 Hz, 정책은 50 Hz다. 이때 정책을 200 Hz로 실행하면 학습 때보다 네 배 자주 목표를 바꾸게 된다.

<figure class="post-figure">

![동일한 계단에서 ANYmal-D를 실행한 두 화면. 왼쪽은 PhysX, 오른쪽은 Newton MJWarp로 표시돼 있다.](./isaaclab-anymal-backend-transfer.webp)

<figcaption>PhysX에서 학습한 ANYmal-D 정책으로 계단을 오르는 모습을 왼쪽 PhysX와 오른쪽 Newton MJWarp에서 비교한 데모. 영상에서 발췌했다. <a href="https://isaac-sim.github.io/IsaacLab/v3.0.0/source/how-to/transfer_policies_between_physx_and_newton.html#transfer-demonstrations">NVIDIA Isaac Lab, 백엔드 간 정책 전이</a> · <a href="/content/images/blog/media-licenses/isaac-lab.txt">BSD-3-Clause</a></figcaption>
</figure>

그림의 두 로봇은 같은 정책으로 같은 계단을 오른다. 왼쪽은 PhysX, 오른쪽은 Newton MJWarp에서 실행한 결과다. 발이 딛는 위치가 달라졌을 때 물리 엔진의 차이를 보려면 우선 정책 주기, 관절 순서, 행동을 관절 각도로 바꾸는 배율이 양쪽에서 같아야 한다. [정책 전이 예제][policy-transfer]

<div id="정책-평가와-실기기-전환" class="post-heading-anchor" aria-hidden="true"></div>

## 다시 창고로

<figure class="post-figure">

![실제 실내 공간에서 노란색 네 발 로봇 Spot이 판지 상자 주변을 이동한 위치를 한 사진 위에 겹쳐 표시했다.](./dreamernav-spot-real.webp)

<figcaption>실제 실내에서 판지 상자를 피해 움직인 Spot의 위치를 겹쳐 보여주는 DreamerNav 테스트. 원본을 축소했다. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12510832/#F2">Stuart Shanks 외, DreamerNav 그림 2</a> · <a href="https://www.frontiersin.org/files/Articles/1655171/xml-images/frobt-12-1655171-g012.webp">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

처음의 가상 창고와 이 사진은 모두 DreamerNav 연구에서 가져왔다. 사진에 겹쳐 놓은 Spot의 위치를 따라가면 로봇이 상자를 어느 쪽으로 돌아갔는지 보인다. 앞서 살펴본 Nova Carter와 G1은 각각 주행과 보행을 설명하기 위한 별개의 예제다.

로봇이 상자 앞에서 멈췄다면 그 순간의 코스트맵, 주행기가 보낸 속도 명령, 몸체가 실제로 낸 속도를 같은 시간축에 놓고 본다. 코스트맵에서 통로가 막혀 속도 명령 자체가 0이 됐는지, 앞으로 가라는 명령을 받았는데 발이 미끄러졌는지에 따라 다음에 열어 볼 코드가 달라진다.

## 실행 환경 메모

설치가 제대로 됐는지는 막대의 균형을 잡는 작은 Cartpole 과제로 확인할 수 있다. Linux에서 Git과 `uv`를 준비하고 Isaac Lab 3.0.0 예제를 실행한다. Newton의 MuJoCo-Warp 경로로 학습하고 Newton GL로 시각화한다. [Isaac Lab 3.0.0 Quickstart][lab-release]

```bash
git clone --branch v3.0.0 --depth 1 https://github.com/isaac-sim/IsaacLab.git
cd IsaacLab
uv run isaaclab train \
  --rl_library rsl_rl \
  --task Isaac-Cartpole \
  --viz newton_gl physics=newton_mjwarp
```

### 백엔드와 버전

Isaac Lab 3.0은 물리 백엔드, 렌더러, 시각화 방식을 선택할 수 있다. Newton의 지원 솔버를 사용해 물리를 실행하는 구성, OVPhysX와 OVRTX를 독립 라이브러리로 쓰는 구성, Isaac Sim의 PhysX·RTX·ROS 2 Bridge·Kit을 함께 쓰는 구성이 공식 문서에 있다. 카메라와 접촉 센서, 변형체처럼 과제에 필요한 기능에 따라 가능한 조합이 달라진다. [백엔드와 프리셋][backends]

| 환경 | 공식 문서의 조합 |
| --- | --- |
| Isaac Lab 3.0.0 | 전체 Isaac Sim 구성은 **Sim 6.2**를 사용한다. Python 3.12와 PyTorch 2.11 기반이다. |
| Isaac Lab 2.3.x | 공식 2.3.2 표에는 Sim 4.5·5.0·5.1이 있고, 설치 문서는 5.1을 권장한다. |
| Isaac ROS 5.1의 Sim 예제 | 공식 시작 문서는 **Sim 6.0**에서 ROS 2 Bridge를 설정한다. 시뮬레이터는 x86에서, ROS 노드는 x86이나 대상 Jetson에서 실행하는 구성이 있다. |

[Lab 3.0.0 릴리스][lab-release] · [Lab 2.3.2 호환표][lab-2] · [Isaac ROS 5.1 실행 환경][ros-setup]

2.x 코드를 3.0으로 옮길 때는 쿼터니언 순서를 확인한다. 2.x의 `(w, x, y, z)`가 3.0에서 `(x, y, z, w)`로 바뀌었다. 로봇과 센서 데이터는 `ProxyArray`를 사용하므로 후속 코드에서 `.torch` 또는 `.warp`로 접근한다. [3.0 마이그레이션][migration]

관련 글 · [Isaac ROS](/blog/isaac-ros/) · [Nav2 구성과 실행 흐름](/blog/nav2-navigation-study/)

[lab-release]: https://github.com/isaac-sim/IsaacLab/releases/tag/v3.0.0
[lidar]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/tutorial_series/tutorial_ros2_rtx_lidar.html
[bridge]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/index.html
[nav2-example]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/robot_control/tutorial_ros2_navigation.html
[ros-setup]: https://nvidia-isaac-ros.github.io/v/release-5.1/getting_started/index.html
[actuators]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/concepts/actuators.html
[g1]: https://github.com/isaac-sim/IsaacLab/blob/v3.0.0/source/isaaclab_tasks/isaaclab_tasks/core/velocity/config/g1/__init__.py#L15-L43
[velocity]: https://github.com/isaac-sim/IsaacLab/blob/v3.0.0/source/isaaclab_tasks/isaaclab_tasks/core/velocity/velocity_env_cfg.py#L150-L181
[rewards]: https://github.com/isaac-sim/IsaacLab/blob/v3.0.0/source/isaaclab_tasks/isaaclab_tasks/core/velocity/config/g1/rough_env_cfg.py#L24-L56
[backends]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/concepts/backends_and_presets.html
[lab-2]: https://github.com/isaac-sim/IsaacLab/blob/v2.3.2/README.md#isaac-sim-version-dependency
[migration]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/isaaclab/migrating.html
[policy-transfer]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/how-to/transfer_policies_between_physx_and_newton.html
